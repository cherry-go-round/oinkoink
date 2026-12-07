# AI 서버 운영 절차

> AWS EC2 개발 서버는 운영을 종료했다. 아래 AI 워커 운영 명령과 접속 절차는 당시 환경의 기록이다.

개발 서버(`k15a303.p.ssafy.io`)에서 AI 파트가 하는 일을 모았다. 흐름은 [파이프라인 한 장 요약](pipeline.md)에 있다. 배포·컨테이너 구성은 `infra/deploy/README.md`와 `infra/deploy/ai-compose.yaml`(ai-api·ai-worker)을 따른다.

## 지켜야 할 것

- **DB는 읽기만 하는 것이 기본이다.** 조회 스크립트는 연결 뒤 `conn.read_only = True`로 연다. 적재·판정 개방·S3 쓰기는 대상과 영향을 먼저 보여 주고 확인받은 뒤 한다.
- **크레딧이 드는 호출(GMS·Claude API·Upstage)은 대상과 예상 크레딧을 먼저 확인받는다.** 기본 동작으로 부르는 명령: `serve`(배치), `run-local`(로컬), `relocate-evidence`(Upstage). `reextract`는 `--apply`일 때만 GMS를 부른다.
- `fill-*`·`refresh-nearby`는 인자 없이도 DB에 쓴다(지도·카카오 API는 크레딧이 아니라 호출 한도). `convert-pdf`·`relocate-evidence`·`reextract`·`reextract-backfill`은 `--apply`일 때만 쓴다.
- 키·비밀번호는 서버 env 파일(`/opt/oinkoink/env/ai-worker.env`)에만 있다. 명령 출력·문서·채팅에 붙이지 않는다.
- ai-worker는 1개만 띄운다. `serve`를 하나 더 띄우면 돌고 있는 배치를 끊긴 것으로 보고 닫는다(391).

## 서버에서 명령 돌리기

```bash
# 떠 있는 ai-worker 안에서(DB·S3·외부 키가 있다)
sudo docker exec oinkoink-ai-worker python -m oinkoink_ai.worker <명령> [인자]
# 표준 입력으로 스크립트·파일을 넣을 때
sudo docker exec -i -e PYTHONIOENCODING=utf-8 oinkoink-ai-worker python -I - < script.py
```

조회 스크립트는 `oinkoink_ai.store.db.open_connection(Settings())`로 연결하고, 공개 차수는 `store.notice_store.get_extraction_result(conn, 공고 버전 id)`로 읽는다.

## 일일 배치

| 항목 | 값 | 바꾸는 곳 |
| --- | --- | --- |
| 켜기·시각 | BE `NOTICE_BATCH_SCHEDULER_ENABLED`(기본 false), `NOTICE_BATCH_SCHEDULER_CRON`(기본 `0 0 5 * * *`, KST) | BE env |
| 수집 기간 | `BATCH_COLLECT_DAYS` 기본 14일 | `ai-worker.env` |
| 기관당 처리 공고 | `BATCH_MAX_NOTICES` 기본 5 | `ai-worker.env` |
| 배치 크레딧 상한 | `BATCH_CREDIT_LIMIT` 기본 100,000(추정 크레딧). 기관마다 몫을 나눈다 | `ai-worker.env` |
| GH 같은 글 다시 보기 | `BATCH_RECHECK_LIMIT` 기본 20 | `ai-worker.env` |
| LLM 호출 | `LLM_PROVIDER=anthropic` + `ANTHROPIC_API_KEY`면 Claude API Message Batches, 아니면 GMS | `ai-worker.env` |

- 손으로 한 번 돌리기: `POST /internal/batches {kind, slot_key}`(ai-api, 내부망). 같은 `slot_key`는 다시 돌지 않는다.
- 배치 결과: `housing.batch_job`의 최신 행(`slot_key = DAILY:<날짜>`)의 상태와 요약 칸. 칸 뜻은 `worker/README.md` 「배치 흐름」 6단계.
- 전체 변수와 기본값: `ai/.env.example`.

## 배치 뒤 품질 지표 (544)

그 배치가 저장한 공고의 품질 지표를 본다. DB는 읽기 전용, S3 처리 기록(`runs/{공고 버전}/{차수}/report.json`)만 읽는다. 크레딧 0.

```bash
sudo docker exec oinkoink-ai-worker python -m oinkoink_ai.evaluation.notice_quality --batch-job <batch_job_id>
```

- `--batch-job`을 빼면 공개 차수 전체를 싣는다. `--json`은 JSON, `--out <파일>`은 파일로 쓴다.
- 기준선은 늘 공개 차수 전체의 중앙값이다. 「사람이 볼 공고」에 오른 공고만 원문과 대조한다.
- 지표와 표시 기준은 `evaluation/notice_quality.py` 맨 위 상수와 [544 결과 문서](../../docs/result/ai/S15P31A303-544-new-notice-quality.md).

## 지난 공고 채우기 명령

배치가 새 공고에서 하는 일을, 그 기능이 생기기 전에 저장한 공고에 한다. 자세한 인자는 `worker/README.md`.

| 명령 | 하는 일 | 외부 호출 | 쓰기 |
| --- | --- | --- | --- |
| `convert-pdf [--apply]` | HWP·HWPX 첨부 → 보기용 PDF(523). 기본은 대상 수만 센다. 결과를 다시 적재해 `payload_json`을 덮었으면 다시 돌린다 | 없음(soffice) | `--apply`: S3 `converted/`, 문서 행 |
| `relocate-evidence NV… [--apply]` | 523 전 원본 HWP로 파싱한 근거 조항을 보기용 PDF 위치로 옮긴 다음 차수(615) | Upstage | `--apply`: 새 차수 공개 |
| `fill-complexes [--agency LH\|GH\|SH] …` | 단지 위치·주변 시설(505·507) | 주소·지도·카카오 | 단지 행 |
| `fill-house-complexes [--ids …]` | 기관 단지가 없는 매입임대에 주택목록 건물 위치(506) | 주소·지도·카카오 | 단지 행 |
| `refresh-nearby` | 주변 시설이 옛 종류인 단지 행만 다시(520) | 카카오 로컬 | 단지 행 |
| `fill-floor-plans [--agency …] [--ids …] [--refresh]` | 주택형별 평면도(623·628) | 기관 사이트 | S3 `raw/`, 문서 행 |

## 추출 결과 다시 적재하기

지시나 파싱을 고쳐 공개된 공고의 결과를 바꿀 때 쓴다. 공개한 차수는 고칠 수 없어 늘 **새 차수**로 넣는다.

### 일부 묶음만 다시 부르기 (500) — 먼저 이것을 본다

문제 모양(`validate/shapes.py`)에 맞는 묶음만 GMS로 다시 부르고 나머지는 그 차수의 처리 기록(`runs/{공고 버전}/{차수}/llm/`)을 재생한다.

```bash
# 1. 계획: 대상 공고·묶음·처리 기록 유무·예상 크레딧(읽기만)
sudo docker exec oinkoink-ai-worker python -m oinkoink_ai.worker reextract-plan > plan.json
# 2. 점검: GMS 없이 전부 재생해 공개 차수와 같은지(0크레딧)
sudo docker exec -i oinkoink-ai-worker python -m oinkoink_ai.worker reextract --plan - < plan.json
# 3. 실행: 계획한 묶음만 GMS로 부르고 새 차수를 저장·공개(예상 크레딧을 확인받은 뒤)
sudo docker exec -i oinkoink-ai-worker python -m oinkoink_ai.worker reextract --plan - --apply < plan.json
```

- 처리 기록이 없는 공고는 계획에 「기록 없음」으로 나오고 실행하지 않는다. 손으로 적재한 차수는 `reextract-backfill <공고 버전> --records <로컬 처리 기록 폴더> [--apply]`로 기록을 채운다. 재생 결과가 공개 차수와 같을 때만 올린다.
- 그 차수 뒤에 코드가 새로 만든 묶음(예: 497 LEASE)은 기록이 없다. 점검은 빈 출력으로 두고 이름을 남기며, 실행은 GMS로 부른다.
- 공고당 크레딧 상한 `--credit-limit`(기본 20000).
- 실행은 처리 기록·보고를 `runs/{공고 버전}/{새 차수}/`에 남겨, 다음에도 그 차수를 다시 쓸 수 있다. 판정 개방 값은 건드리지 않는다.
- 점검·실행 모두 공개 차수와 비교하기 전에 조항 id를 DB 조항 글에 맞춰 다시 매긴다(`remap_clause_ids`, 683). 공개 차수 뒤에 파싱·표 후처리가 바뀌어 같은 id에 다른 글이 와도, 바뀐 조항만 `<원래 id>-n<차수>`로 새로 넣고 새 차수로 저장한다. 로그 「조항 id 그대로·DB id 다시 씀·새 id」 수를 본다.
- 한 공고의 저장이 실패해도 남은 공고를 계속 보고 결과 코드 1로 끝난다. 로그 「저장 실패」 공고만 계획에 남겨 다시 돌린다(GMS 응답은 S3 캐시에 있어 크레딧이 들지 않는다).

### 로컬에서 만든 결과를 적재 스크립트로 넣기 (396·525)

공고 전체를 다시 뽑거나 위 명령이 못 다루는 경우다.

1. 로컬에서 `run-local`(필요하면 `--replay … --live <묶음>`)로 새 추출 결과를 만든다. 공개 차수의 공고 버전·문서 칸은 그대로 얹는다.
2. 적재 스크립트를 서버 ai 이미지로 `docker run --rm --network oinkoink --env-file /opt/oinkoink/env/ai-worker.env -v <폴더>:/load:ro <이미지> python /load/<스크립트> <단계>`로 돌린다.
   - `check`: 저장을 시험하고 되돌린다(쓰기 없음).
   - `load`: 확인받은 뒤 새 차수를 저장·공개한다.
   - `verify`: 공개 차수·차수 목록·파일과 같음·판정 개방 값·다른 공고 차수가 그대로인지 본다.
3. 파싱 후처리가 바뀌어 조항 id가 밀렸으면 `store/clause_remap.py`의 `remap_clause_ids`를 거친다(525). 거치지 않으면 같은 id의 다른 글을 `save_notice_revision`이 막는다. 위 `reextract`는 이미 거친다(683).
4. 다시 적재해 `payload_json`을 덮었으면 `convert-pdf --apply`를 다시 돌린다.

예: [396 결과 문서](../../docs/result/ai/S15P31A303-396-gongju-reload.md), [525 결과 문서](../../docs/result/ai/S15P31A303-525-reload-clause-remap.md), `store/README.md` `clause_remap.py` 칸.

## 판정 열기·닫기

상품 단위로 연다(`housing.supply_type_mapping.judgment_enabled`). 평가셋이 합격 기준을 넘은 상품만 연다.

- 합격 기준·여는 방법·닫는 방법·개방 기록: [`ai/eval/README.md`](../eval/README.md) 「판정 개방」.
- 여는 것은 DB 쓰기라 확인받은 뒤 소유자 계정으로 한다. 연 뒤 판정 API(`/internal/judgments`)로 그 상품 공고가 `JUDGED`인지 보고, 개방 기록 표에 시각을 남긴다.

## 엔진 버전

- Python `judgment/engine.py` `ENGINE_VERSION`과 BE `oinkoink.judgment.engine-version`(env `JUDGMENT_ENGINE_VERSION`)이 다르면 BE가 저장한 판정 기록을 찾지 못한다. 결과가 틀리지는 않지만 공고를 열 때마다 다시 판정하고, 기록만 읽는 추가 질문 조회(A22)는 404로 실패한다(S15P31A303-658). `ENGINE_VERSION`을 올리면 `backend/src/main/resources/application.yml`의 기본값도 같은 MR에서 올린다. 다르면 `tests/judgment/test_engine_version_sync.py`가 실패한다. 서버 env에 `JUDGMENT_ENGINE_VERSION`을 따로 두었다면 테스트가 보지 못하므로 그 값도 직접 맞춘다.
