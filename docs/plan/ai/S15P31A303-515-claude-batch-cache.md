# S15P31A303-515 — 서버 배치 추출을 Claude API Message Batches와 프롬프트 캐시로 전환

## 티켓·완료 기준

- 티켓: [S15P31A303-515](https://ssafy.atlassian.net/browse/S15P31A303-515)
- 브랜치: `feat/S15P31A303-515-claude-batch-cache`
- 완료 기준:
  - [ ] 설정으로 호출처(GMS / Anthropic 직접)를 고르고, 키가 없으면 GMS로 동작한다
  - [ ] 서버 배치는 직접 호출일 때 1차·2차·3차 Message Batch로 추출한다. 구조화 출력은 JSON 스키마로 넣고 결과를 검증한다. 결과는 지금 처리 기록 형식으로 남겨 --replay·평가 도구가 그대로 돈다
  - [ ] 고정 지시문에 1시간 캐시를 켜고, 크레딧 추정에 Batch 할인과 캐시 쓰기·읽기를 반영한다. Haiku 단가를 실제(1천 토큰당 1.0·5.0)로 고친다. 처리 기록에 캐시 토큰을 남긴다
  - [ ] (11/08 재현 결정으로 고침) 배치가 대기 상한(회차마다 30분) 안에 끝나지 않으면 취소하고, 끝난 결과는 쓰고 남은 요청은 바로 불러 그날 끝낸다. 크레딧이 떨어지면 GMS로 넘긴다. API 오류로 못 부르면 DEFERRED
  - [ ] 공고 2~3건으로 실제 배치를 돌려 Anthropic 콘솔 청구액과 추정을 맞추고, GMS로 처리한 결과와 규칙이 같은 수준인지 본다(약 $1 이하, 실행 전 확인)
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

- 처리량: 11/08 LH는 하루 약 2.6건이 들어오는데 1~2건만 처리한다. 공고 1건이 약 1만~1.5만 크레딧(약 $1~1.5)이라 하루 4만 크레딧에 막힌다.
- GMS는 크레딧이 Claude API 정가와 같고(1크레딧 = $0.0001), 캐시 토큰도 일반 입력 단가로 센다(11/07 콘솔 확인, `shim/2026-11-07/gms-cache-probe.md`). 요청마다 다른 작업공간으로 보내 캐시도 잘 맞지 않는다.
- Claude API를 직접 부르면 Message Batches(입출력 50% 할인)와 프롬프트 캐시(읽기 0.1배)를 쓸 수 있다. 추출 지시문(약 1.8만 토큰)이 묶음마다 같아서 캐시 효과가 크다. 공고당 약 $0.25~0.3으로 본다.

## 지금 구조(바꾸지 않을 것)

- 추출은 묶음마다 `_Caller`가 `llm.messages.parse(model, max_tokens, system, messages, output_config={"effort"}, output_format=Pydantic)`를 부른다. 검증이 실패하면 실패 이유를 붙여 한 번 더 부른다(묶음당 최대 2번).
- 서류 묶음은 그 공고의 규칙 결과(배점 항목)를 입력에 넣어서, 규칙 묶음이 끝난 뒤에 부른다(398).
- 서버 배치는 `CachedLLM`이 같은 요청(모델·지시·입력·출력 형식·effort·max_tokens)의 응답을 S3 `llm/`에 남기고 다시 쓴다. 다시 쓴 응답은 사용량 0으로 센다(360).

## 결정

- **D1. 호출처 설정**
  - `LLM_PROVIDER = gms | anthropic`(기본 `gms`)와 `ANTHROPIC_API_KEY`를 더한다.
  - `anthropic`이고 키가 있을 때만 직접 부른다. 키가 없으면 경고 로그를 남기고 GMS로 동작한다.
  - 직접 호출은 서버 배치(`serve`)와 `run-local --provider anthropic`(실제 시험용)에서만 쓴다. 평가 재추출 등 다른 경로는 GMS 그대로다.
  - 모델은 지금 설정(추출 `claude-sonnet-5-5`, 거르기 `claude-haiku-5-5`)을 그대로 쓴다.
- **D2. Message Batch는 「LLM 캐시 채우기 회차」로 붙인다(파이프라인 흐름은 그대로)**
  - 공고 1건을 처리할 때 아래를 반복한다.
    1. 모으기: 파이프라인을 저장 없이 한 번 돌린다. 캐시에 없는 요청은 부르지 않고 모은 뒤 「출력 없음」으로 돌려준다.
    2. 모은 요청을 Message Batch 하나로 보내고 끝날 때까지 기다린다.
    3. 성공한 결과를 지금 `CachedLLM`과 같은 키·같은 기록 모양으로 S3 `llm/`에 쓴다.
  - 새로 모은 요청이 없으면 마지막으로 파이프라인을 평소처럼 돌린다. 모든 호출이 캐시를 읽으니 결과·처리 기록·저장은 지금과 같다. `--replay`·평가 도구도 그대로 돈다.
  - 모으기에서 앞 결과에 기대는 요청은 보내지 않는다.
    - 같은 묶음의 두 번째 요청(재추출)은 첫 요청 결과를 봐야 해서 그 회차에는 모으지 않는다.
    - 서류 묶음(`DOC-`)은 같은 회차에 다른 묶음 요청이 하나라도 모였으면 모으지 않는다(규칙 결과가 다 나온 뒤에 보낸다).
  - 그래서 회차는 대개 1차(조건·데이터·선정·전환·중복·행동) → 2차(재추출, 서류) → 3차(서류 재추출) 순서가 된다. 최대 5회차로 막는다.
  - 회차 상한을 넘거나 배치에서 실패한 요청이 남으면, 마지막 실행에서 그 요청만 바로 부른다(일반 단가).
- **D3. 배치 요청 모양**
  - `params` = `model`, `max_tokens`, `system`, `messages`, `output_config = {"effort": …, "format": {"type": "json_schema", "schema": …}}`.
  - 스키마는 SDK의 `messages.parse`와 같은 방법(`pydantic.TypeAdapter(형식).json_schema()` → `anthropic.transform_schema`)으로 만든다.
  - 결과 글을 `형식.model_validate_json`으로 검증한다. 형식이 맞지 않으면 기록하지 않는다(지금 `parse`의 「출력 없음」과 같다).
  - `custom_id`는 요청 키(sha256 앞부분)로 정해, 결과 순서와 상관없이 짝짓는다.
- **D4. 프롬프트 캐시**
  - 직접 호출일 때만 `system`을 블록 하나로 보내고 `cache_control: {"type": "ephemeral", "ttl": "1h"}`를 붙인다. 지시문은 묶음 종류마다 같아서 한 배치 안에서 공유된다(배치 안 캐시는 best-effort다).
  - GMS 호출은 바꾸지 않는다(GMS는 캐시 토큰을 일반 단가로 세서 이득이 없다).
  - LLM 캐시 키는 `system` 글만 보도록 맞춰, 캐시 표시가 붙어도 키가 같게 한다. 지금 S3 `llm/` 기록은 그대로 쓸 수 있다.
- **D5. 크레딧 추정**
  - 처리 기록 `LLMCallRecord`에 `cache_creation_input_tokens`·`cache_read_input_tokens`·`batch` 여부를 더한다.
  - 추정식: (입력 + 캐시 쓰기 × 2(1시간) + 캐시 읽기 × 0.1) × 입력 단가 + 출력 × 출력 단가. 배치면 전체에 0.5를 곱한다. GMS 호출은 지금처럼 캐시 토큰을 일반 입력 단가로 더한다(콘솔 청구 방식).
  - Haiku 5.5 단가를 1천 토큰당 1.0·5.0으로 고친다(지금 1.3·6.6).
  - 배치 결과는 캐시로 들어가 마지막 실행에서는 사용량 0으로 보이므로, 회차별 배치 사용량을 따로 더해 공고 크레딧(`est_credits`)과 처리 기록에 남긴다. 공고당 크레딧 상한은 회차가 끝날 때마다 보고, 넘으면 DEFERRED다.
- **D6. 기다림·실패(11/08 재현 결정)**
  - 공고 한 건의 배치는 요청 10~40개라 보통 몇 분 안에 끝난다. 회차마다 30초 간격으로 상태를 보고 최대 30분(설정) 기다린다.
  - 30분 안에 안 끝나면 배치를 취소한다. 끝난 결과는 캐시에 넣고, 남은 요청은 마지막 실행에서 직접 API로 바로 부른다(배치 할인 없이, 1시간 캐시는 적용). 처리되지 않고 취소된 요청은 청구되지 않는다. 다음 날로 넘길 상태를 저장하지 않는다.
  - 결과가 `errored`·`expired`·`canceled`인 요청도 다음 회차에 다시 보내지 않고 마지막 실행에서 바로 부른다(같은 요청을 다시 기다리지 않는다).
  - 크레딧이 떨어지면(카드 없이 쓰는 월 $100 크레딧, 잔액 부족 오류) 경고를 남기고 그 공고부터 그날 배치를 GMS로 처리한다.
  - 배치 만들기·조회가 401·403이면 지금 GMS와 같게 배치를 멈춘다. 그 밖의 일시 오류는 DEFERRED다.
  - 05:00 배치가 늦어지는 시간은 공고마다 최대 「회차 수(보통 3) × 30분」이다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example`: `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `ANTHROPIC_BATCH_POLL_SECONDS`(30), `ANTHROPIC_BATCH_WAIT_MINUTES`(30).
- `ai/src/oinkoink_ai/core/llm.py`: 직접 호출 클라이언트 `create_anthropic_client`(키 없으면 None). GMS 클라이언트는 그대로.
- `ai/src/oinkoink_ai/worker/llm_batch.py`(새 파일):
  - `CollectingLLM`: 캐시에 있으면 돌려주고, 없으면 요청을 모으고 「출력 없음」을 돌려준다(D2 모으기 규칙).
  - `submit_and_wait`·`store_results`: 배치 만들기, 기다리기, 결과 검증, 캐시 쓰기, 회차 사용량 합계(D3·D5·D6).
  - `CachedSystemLLM`(또는 `CachedLLM` 옵션): 직접 호출일 때 `system`에 1시간 캐시를 붙인다(D4).
- `ai/src/oinkoink_ai/worker/llm_cache.py`: 키에서 `system`을 글로 맞추기(D4), 기록에 캐시 토큰 남기기, 기록 읽기·쓰기를 `llm_batch`와 같이 쓰도록 함수로 꺼내기.
- `ai/src/oinkoink_ai/worker/pipeline.py`: `run_notice`가 직접 호출 배치 모드면 회차를 돈 뒤 마지막 실행을 한다. 회차 사용량을 `est_credits`·처리 기록에 더한다.
- `ai/src/oinkoink_ai/extract/rules.py`: `_CREDITS_PER_KTOK` Haiku 고치기, `LLMCallRecord` 캐시 토큰 칸, 추정식(D5).
- `ai/src/oinkoink_ai/worker/__main__.py`: `serve`·`run-local`이 설정에 따라 클라이언트와 배치 모드를 고른다. `run-local --provider anthropic`.
- `ai/src/oinkoink_ai/worker/README.md`, `ai/src/oinkoink_ai/extract/README.md`, `infra/deploy/README.md`(환경변수): 사용법.
- 테스트:
  - `tests/worker/test_llm_batch.py`: 가짜 Batches 클라이언트로 회차(재추출·서류 순서), 결과 검증, 실패 종류별 처리, 대기 상한 → 취소하고 남은 요청 바로 부르기, 잔액 부족 → GMS, 사용량 합계.
  - `tests/worker/test_llm_cache.py`: 캐시 표시가 붙어도 키가 같다. 옛 기록을 읽는다.
  - `tests/extract/test_rules.py`: 크레딧 추정(배치·캐시·Haiku).
  - `tests/core/test_config.py`·`test_llm.py`: 키 없으면 GMS.
  - 가짜 Batches로 제주 공고를 끝까지 돌려(기존 LLM 기록 fixture 재생), 결과가 동기 호출과 같은지 본다.

## 검증 — 단계 → 확인 방법

- 단위 → `cd ai && uv run pytest tests/worker tests/extract tests/core`
- 전체 → `cd ai && uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`, `pytest -m db`
- 실제 배치(크레딧 결제, 실행 전 확인받음) → 재현님이 준비한 `ANTHROPIC_API_KEY`로 로컬 `run-local --provider anthropic`을 개발셋 공고 2~3건에 돌린다(약 $1 이하).
  - 회차 수, 배치마다 걸린 시간, 캐시 쓰기·읽기 토큰, 추정 비용과 Anthropic 콘솔 청구액을 결과 문서에 적는다.
  - 같은 공고의 GMS 처리 결과(11/06·개발셋 기록)와 규칙 수·평가 결과를 비교한다.
- 서버 적용(환경변수 넣기·컨테이너 재시작)은 재현님이 하고, 첫 배치의 `batch_job`·처리 기록을 같이 본다.

## 하지 않을 것

- 출력 줄이기(기본값 칸, 반복 지역 목록, 출생자녀 축 기준표)
- 여러 공고의 요청을 한 배치로 묶기(공고마다 배치. 하루 처리량이 늘면 따로 본다)
- 처리 상한·크레딧 상한 값 바꾸기(실측 뒤 따로 정한다)
- 모델 바꾸기, 판정 API
- GMS 호출에 캐시 표시 붙이기

## 열린 질문

- 없음. API 키는 11/08 재현님이 개인 조직(Max 플랜 월 $100 크레딧, 카드 없음)에 만들어 메인 checkout `ai/.env`에 넣었고, 모델 목록 조회(크레딧 0)로 동작을 확인했다. 대기 상한은 D6(회차마다 30분)으로 정했다.
