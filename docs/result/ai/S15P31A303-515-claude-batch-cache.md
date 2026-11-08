# S15P31A303-515 — 서버 배치 추출을 Claude API Message Batches와 프롬프트 캐시로 전환

## 1. 머리말

- 티켓: [S15P31A303-515](https://ssafy.atlassian.net/browse/S15P31A303-515)
- 브랜치: `feat/S15P31A303-515-claude-batch-cache`
- 계획서: [S15P31A303-515-claude-batch-cache.md](../../plan/ai/S15P31A303-515-claude-batch-cache.md)
- 한 줄 요약: `LLM_PROVIDER=anthropic`이고 키가 있으면 공고마다 Message Batch 회차로 LLM 기록을 채운 뒤 평소처럼 처리한다. 지시문에는 1시간 프롬프트 캐시를 붙인다. 11/08 실제 시험 2건은 콘솔 청구 $0.41(추정 $0.43)로, 같은 토큰을 GMS 정가로 센 값(약 $1.44)보다 약 70% 적었다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/llm_batch.py`(새 파일) | `CollectingLLM`(모으기), `BatchFiller`(회차·배치·결과 기록), `DirectLLM`(직접 호출 + 지시문 캐시), `CreditExhaustedError`, `build_batch_params` |
| `ai/src/oinkoink_ai/worker/pipeline.py` | `PipelineDeps.batch`·`fallback_llm`. `run_notice`가 배치 회차 뒤 평소처럼 처리하고, 크레딧이 떨어지면 GMS로 넘긴다. 모으기용 `_ReadOnlyStore`, 처리 기록 `batch` |
| `ai/src/oinkoink_ai/worker/llm_cache.py` | 기록 읽기·쓰기·키를 함수로 꺼냄(`build_cache_key`·`read_cached`·`write_cached`·`build_record`·`find_bundle_id`). 키는 지시문 글만 본다. 사용량에 캐시 토큰·배치 여부 |
| `ai/src/oinkoink_ai/worker/__main__.py` | `build_extract_llm`(설정으로 GMS / 직접 호출·배치·GMS 대체를 고름), `serve`·`run-local`에 연결, `run-local --provider` |
| `ai/src/oinkoink_ai/extract/rules.py` | `estimate_credits`(캐시 쓰기 2배·읽기 0.1배·배치 0.5배), Haiku 단가 1.0·5.0, `LLMCallRecord` 캐시 토큰 칸 |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `LLM_PROVIDER`, `ANTHROPIC_API_KEY`(로그 가림), `ANTHROPIC_TIMEOUT_SECONDS`, `ANTHROPIC_BATCH_POLL_SECONDS`(30), `ANTHROPIC_BATCH_WAIT_MINUTES`(30), `ANTHROPIC_BATCH_MAX_ROUNDS`(5) |
| `ai/src/oinkoink_ai/core/llm.py` | `create_anthropic_client`(직접 호출이 아니거나 키가 없으면 None, SDK 재시도 끔) |
| `ai/src/oinkoink_ai/worker/README.md`, `ai/src/oinkoink_ai/extract/README.md`, `infra/deploy/README.md` | 사용법·실패 처리·서버 환경변수 |
| 테스트 | `tests/worker/test_llm_batch.py`(새 파일), `test_pipeline.py`·`test_llm_cache.py`·`tests/core/test_llm.py`·`tests/extract/test_rules.py` |

GMS 경로·DB·BE는 바꾸지 않았다. 키가 없으면 지금과 같다.

## 3. 코드

### 회차(`BatchFiller.fill`)

파이프라인은 묶음마다 `messages.parse`를 차례로 부른다. 그 흐름은 그대로 두고 지금 LLM 기록(`CachedLLM`, S3 `llm/`)을 배치로 미리 채운다.

1. 모으기: 파이프라인을 저장 없이 돌린다. `CollectingLLM`은 기록이 있으면 돌려주고, 없으면 요청을 모은 뒤 「출력 없음」(`stop_reason = batch_pending`)을 돌려준다. 쓰기는 `_ReadOnlyStore`가 버린다.
   - 같은 묶음의 두 번째 요청(재추출)은 모으지 않는다. 첫 요청 결과를 봐야 한다.
   - 서류 묶음(`DOC-`)은 같은 회차에 다른 묶음 요청이 모였으면 모으지 않는다. 그 공고의 규칙 결과(배점 항목)를 봐야 한다(398).
2. 모은 요청을 배치 하나로 보낸다. 30초마다 상태를 보고 끝나면 결과를 검증해 `CachedLLM`과 같은 키·모양으로 기록한다.
3. 새 요청이 없으면 멈춘다. 그다음 `run_notice`가 평소처럼 돌면 모두 기록을 읽는다. 결과·처리 기록·`--replay`·평가 도구가 지금과 같다.

멈추는 다른 경우:
- 회차 크레딧 합계가 공고당 상한을 넘으면 DEFERRED(기록은 남아 다음 배치가 이어서 한다).
- 한 회차에서 하나도 기록하지 못했거나 대기 상한(30분)으로 취소했으면 멈춘다. 취소하면 끝난 결과만 기록한다. 기록하지 못한 요청은 마지막 실행에서 `DirectLLM`이 바로 부른다(할인 없음, 지시문 캐시 적용).
- 실패한 요청(`errored`·`expired`·`canceled`·출력 없음·형식 불통과)은 다음 회차에 다시 모으지 않는다(`skip`). 같은 요청을 다시 기다리지 않는다.
- 회차 상한 5회.

### 요청 모양(`build_batch_params`)

- `params` = `model`, `max_tokens`, `messages`, 지시문 블록(`cache_control: {"type": "ephemeral", "ttl": "1h"}`), `output_config = {"effort", "format": {"type": "json_schema", "schema"}}`.
- 스키마는 SDK `messages.parse`와 같은 방법(`pydantic.TypeAdapter(형식).json_schema()` → `anthropic.transform_schema`)으로 만든다. 결과 글을 `형식.model_validate`로 검증한다.
- `custom_id`는 기록 키(sha256)라 결과 순서와 상관없이 짝짓는다.
- 기록 키는 지시문 글만 본다(`system_text`). 캐시 표시가 붙어도 키가 같아 지금 S3 기록을 그대로 쓴다.

### 크레딧(`estimate_credits`)

- (입력 + 캐시 쓰기 × 2 + 캐시 읽기 × 0.1) × 입력 단가 + 출력 × 출력 단가, 배치면 × 0.5. 1크레딧 = $0.0001.
- GMS 호출은 캐시 표시를 붙이지 않아 캐시 토큰이 0이다(지금 추정과 같다).
- Haiku 5.5 단가를 1천 토큰당 1.0·5.0으로 고쳤다(정가 $0.10·$0.50/1M).
- 배치 결과는 기록으로 들어가 마지막 실행에서는 사용량 0이다. 그래서 회차 사용량을 따로 더해 `est_credits`와 처리 기록 `batch`(회차별 배치 id·요청·기록·실패·초·토큰·캐시 토큰·크레딧)에 남긴다.

### 실패·대체

- 잔액 부족(400 「credit balance」)은 `CreditExhaustedError`다. `run_notice`는 경고를 남기고 `deps.llm`을 GMS(`fallback_llm`)로 바꾸고 배치를 끈다. 그날 남은 공고도 GMS로 처리한다. GMS가 없으면(run-local, GMS 키 없음) DEFERRED.
- 배치 만들기·조회의 401·403·그 밖의 400은 다시 해도 같은 오류(`retryable=False`), 429·5xx·연결 오류는 다음 배치에서 다시 한다(DEFERRED).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run pytest` | 1734 passed, 47 skipped. rebase 뒤 1754 passed, 48 skipped |
| `cd ai && uv run ruff check .` / `uv run ruff format --check .` | 통과 / 228 files already formatted |
| `cd ai && TEST_DATABASE_URL=… uv run pytest -m db`(로컬 Docker `postgres:18.6`, 끝나고 지움) | 47 passed. rebase 뒤 48 passed |
| `tests/worker/test_llm_batch.py`(가짜 Batches) | 모으기 규칙, 요청 모양, 회차 순서(1회차 B01·B02 → 2회차 서류 → 새 요청 없음), 캐시·배치 크레딧, 실패 요청 다시 안 보냄, 대기 상한 취소, 크레딧 상한, 잔액 부족, API 오류 종류, 설정별 클라이언트 고르기 |
| `tests/worker/test_pipeline.py` | 제주 공고를 배치 회차로 돌린 결과가 동기 호출 결과와 같다(`notice_version` 밖 전부). 공고 크레딧은 배치 몫. 잔액 부족이면 GMS로 넘기고 그날 GMS를 유지, GMS가 없으면 DEFERRED |

### 실제 배치(11/08, 개인 조직 월 $100 크레딧)

`run-local --provider anthropic`으로 11/06 GMS 처리 공고 2건을 돌렸다. 파싱 결과는 11/06 저장분 사본을 써서 Upstage는 부르지 않았다. 모델은 지금 설정(`claude-sonnet-5-5`, effort `medium`)이다.

| 공고 | 회차(요청 수) | 배치 시간 | 전체 | 캐시 쓰기 / 읽기 토큰 | 추정 |
| --- | --- | --- | --- | --- | --- |
| 든든전세 | 3(12·1·1) | 398·92·123초 | 616초 | 47,694 / 108,378 | 2,166크레딧($0.22) |
| 전북 일반매입 | 3(15·2·3) | 336·305·367초 | 1,022초 | 2,198 / 275,401 | 2,103크레딧($0.21) |

- 모든 요청이 성공했고 대기 상한에 걸린 회차는 없었다.
- **콘솔 청구: 이번 달 지출 $0.41**(같은 날 다른 사용 없음, 모델 목록 조회는 무료). 추정 $0.43보다 약 5% 낮다.
- 같은 토큰을 GMS가 청구하는 방식(캐시 토큰도 일반 입력 단가, 할인 없음)으로 세면 든든 약 5,330, 전북 약 9,120크레딧(합 약 $1.44)이다. 약 70% 적다. 11/06 처리 기록의 GMS 추정(든든 1,207, 전북 2,917)은 캐시 토큰을 세지 않아 낮게 잡혀 있었다.
- 배치 안에서도 지시문 캐시가 잘 맞았다(전북 1회차 입력 약 25.5만 토큰 중 22.2만이 캐시 읽기).

11/06 GMS 출력(지금 코드로 재생)과 비교:

| | 든든전세 | 전북 일반매입 |
| --- | --- | --- |
| 처리 상태 | COMPLETE → PARTIALLY_UNRESOLVED | COMPLETE → COMPLETE |
| 규칙 | 6 → 6. 순위 규칙 4개의 단계가 APPLY → SELECT, 1개(다자녀 기타 1순위) UNSUPPORTED | 8 → 8, 키 모두 같고 모두 통과 |
| 그 밖 객체 수 | 값참조표 3 → 4, 세대범위 3 → 2, 나머지 같음 | 서류 22 → 23, 값참조표 1 → 2, 나머지 같음 |

11/06 출력은 그때 지시문(409 전), 오늘은 지금 지시문(`409-v2`)으로 뽑았다. 그래서 차이가 호출 방식 때문인지 지시문 변화·LLM 흔들림 때문인지 이 두 건으로는 가를 수 없다. 같은 출력이면 결과가 완전히 같다는 것은 가짜 Batches 테스트로 확인했다.

- 생략·실행 불가 항목과 이유: 서버 적용(환경변수·컨테이너)과 서버 배치 첫 실행은 하지 않았다(아래 남은 것).
- 최신 기준 브랜치 반영 여부: `origin/develop` df33626(525 머지)으로 rebase했다. 524·525와 겹친 `worker/__main__.py` import 한 줄과 `tests/extract/test_rules.py` 끝 테스트를 양쪽 다 살렸다. rebase 뒤 `pytest`(1754 passed, 48 skipped), `pytest -m db`(48 passed), ruff를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge
- 서버 적용: `ai-worker.env`에 `LLM_PROVIDER=anthropic`, `ANTHROPIC_API_KEY`(서버용 키를 따로 만드는 것을 추천)를 넣고 ai-worker를 다시 만든다. 다음 05:00 배치의 처리 기록 `batch`와 콘솔 청구를 같이 본다.
- 공고 1건에 10~20분이 걸린다(회차 3번, 배치마다 1.5~6.5분). 하루 처리 수를 크게 늘리면 05:00 배치가 길어진다. 여러 공고의 요청을 한 배치로 묶는 일은 따로 본다.
- 크레딧은 개인 Max 플랜 월 $100이다. 플랜이 끊기거나 크레딧을 다 쓰면 GMS로 넘어가 처리량이 지금 수준으로 돌아간다.
- 배치 결과 기록은 사용량을 기록 파일에만 남기고, 마지막 실행의 호출 기록(`LLMCallRecord`)에는 0으로 남는다. 공고별 실제 사용량은 처리 기록 `batch`에서 본다.
- 어드바이저 도구·Opus 전환·처리 상한 조정은 이 실측을 바탕으로 따로 정한다.
