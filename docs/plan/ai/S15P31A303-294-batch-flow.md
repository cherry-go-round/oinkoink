# S15P31A303-294 — 수집 결과 DB 저장·파이프라인 연결 (배치 흐름)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-294
- 브랜치: `feat/S15P31A303-294-batch-flow`
- 완료 기준:
  - [ ] 수집 결과를 `notice`·`notice_version`·`notice_document`·`collect_attempt` 행으로 저장한다. 이미 수집한 게시글(기관 게시글 id·해시 같음)은 다시 만들지 않는다
  - [ ] 받지 않은 카탈로그도 `notice_document` 행으로 남긴다(`s3_key` NULL, `source_url`·기관 라벨). 2차에 URL로 받을 수 있게
  - [ ] 공급유형 매핑(`supply_type_mapping`)으로 `product_key`를 정하고, 못 하면 UNCLASSIFIED
  - [ ] 양식·표시용 첨부는 파이프라인 입력에서 빼고, 공고 버전마다 `run_notice`를 실행해 `processing_status`를 기록한다
  - [ ] 배치 내부 API(`POST /internal/batches`) 비동기 접수, 같은 배치가 돌고 있으면 접수하지 않는다(실패 정책 5절)
  - [ ] 녹화 응답 + 로컬 DB로 테스트(기관 사이트·GMS·Upstage 호출 없음)
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

수집기(279)는 S3 저장과 결과 반환까지만 하고, 파이프라인(`run_notice`, 229)은 `run-local` 목록 파일로만 돈다. ai-worker `serve`는 배치를 가져가도 "처리할 공고 없음"으로 바로 끝낸다(`worker/__main__.py` `_run_next_job`). 이 티켓에서 Java 스케줄러 → `POST /internal/batches` → worker가 LH 수집 → 분류 → 공고별 처리·저장을 한 번에 돌게 한다. 지금 개발 서버 DB의 공고는 손으로 넣은 것뿐이다.

## 지금 코드에서 확인한 것

- `store/jobs.py`: `create_batch_job`(같은 `slot_key`면 기존 행)·`start_next_batch_job`(`SKIP LOCKED`)·`finish_batch_job`이 이미 있다. DB 권한도 `ai_api` = `batch_job` INSERT, `ai_worker` = 공고 테이블 INSERT·`batch_job` UPDATE로 이미 열려 있다.
- `store/collect_store.py`: `append_collect_attempt`가 있다. 수집기는 `CollectAttempt`를 모아 돌려준다(`batch_job_id`·`notice_version_id` 칸 있음).
- 공고·버전·문서 행은 `run_notice` 끝의 `save_notice_revision`이 차수와 함께 한 트랜잭션으로 넣는다. 처리 전에 공고·버전만 따로 넣는 길은 없다.
- 문서 계약 `schema.models.Document`는 `s3_key`·`content_hash`가 필수다. DB 컬럼은 NULL을 허용한다.
- 매핑 시드(-297): LH 매입임대·전세임대·공공임대는 여러 상품이 같은 유형 코드라 "수집 쪽이 제목 등으로 가른다(294)"고 적혀 있다.
- 수집기는 목록의 모든 공고에 상세·첨부를 받는다. 이미 저장한 공고를 건너뛰는 자리가 없다.

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 기관 구조 | 배치는 기관 수집기 목록(`AgencyCollector`)을 돈다. 이번에는 LH만 연결한다. 기관마다 다른 것(상품 분류, 식별값)은 기관 이름으로 고르는 작은 함수로 두어 SH·GH(295·296)가 더한다. SH·GH에서 이미 수집한 공고를 가르는 기준이 달라지면 수집기 쪽에 그 판단을 맡기는 정도로 고친다 | 배치 흐름의 대부분(API·배치 행·건너뛰기·공고별 처리·기록)은 기관과 무관하다(11/01 사용자 확인: 294 먼저) |
| 배치 API | `POST /internal/batches` body `{kind, slot_key}` → `create_batch_job` → 202 + `{batch_job_id, status, requested_at, created}`. 같은 `slot_key`면 새로 넣지 않고 기존 행을 돌려준다(`created=false`). 다른 배치가 QUEUED·RUNNING이면 409로 접수하지 않는다 | 비동기 접수, 트리거 두 번에도 한 번만, "같은 배치가 돌고 있으면 접수하지 않음" |
| 수집 범위 | 배치마다 LH 목록을 `오늘 - BATCH_COLLECT_DAYS`(기본 14일) ~ 오늘, 유형 `06`·`13`으로 받는다. 설정값으로 둔다 | 279 `collect-lh`와 같은 범위. 기간은 운영하며 바꾼다 |
| 이미 수집한 공고 | 목록 단계에서 `(기관, 게시글 id)`의 공고 버전이 DB에 이미 있으면 상세·첨부를 받지 않고 건너뛴다(`collect_notices`에 건너뛰기 함수 인자). "해시 같음"은 LH 목록에 게시 페이지 지문이 없어, 정정 감지 티켓에서 다룬다 | 같은 공고를 매일 다시 받고 다시 과금하지 않게. 정정은 하지 않을 것 |
| 식별값 | `notice_id = N-LH-{PAN_ID}`, `notice_version_id = NV-LH-{PAN_ID}-1`, `source_post_key = LH:{PAN_ID}` | 230 수동 적재(`NV-M08-1` 등)와 겹치지 않고 기관 게시글 id로 다시 만들 수 있다 |
| 상품 분류 | 매핑 행의 `source_codes_json`에 목록의 `UPP_AIS_TP_CD`·`AIS_TP_CD`가 맞는 행을 고른다. 하나면 그 행. 여럿이면 제목을 정규화(공백·가운뎃점·괄호 제거)해 `supply_type_name`을 정규화한 값이 든 행이 하나일 때 그 행. 그래도 못 고르면 UNCLASSIFIED(`product_key = LH\|UNMAPPED\|UNCLASSIFIED`, `legal_type = UNMAPPED`, `supply_frame = UNCLASSIFIED`) | -297 시드 주석. 판정은 매핑 행이 있어야 열리므로 UNCLASSIFIED는 판정되지 않는다 |
| 처리할 공고 | 분류된 공고만 `run_notice`를 돈다. UNCLASSIFIED는 **목록 단계에서 걸러 상세·첨부도 받지 않는다(구현 중 바꿈)**. 상세 실패·첨부 누락 공고는 처리하지 않고 수집시도와 배치 요약에만 남긴다 | 크레딧(공고당 1만~3만5천). UNCLASSIFIED를 처리해도 판정에 못 쓴다. 아래 열린 질문 1 |
| 배치 크레딧 상한 | 배치당 처리 공고 수 `BATCH_MAX_NOTICES`(기본 5)와 배치 크레딧 상한 `BATCH_CREDIT_LIMIT`(기본 100,000)을 둔다. 처리 공고 수만큼만 상세·첨부를 받고(구현 중 바꿈), 크레딧 상한을 넘으면 남은 공고는 처리하지 않는다(요약에 남김) | 첫 실행에서 2주 치 공고가 한꺼번에 과금되는 것을 막는다. 열린 질문 2 |
| 파이프라인 입력 | `ANALYZE`이고 받은 첨부만 `SourceFile`로 넘긴다. 양식(`FORM`)·단지 이미지(`DISPLAY`)·카탈로그(`LINK_ONLY`)·못 받은 첨부는 파싱하지 않는다. 바이트는 저장소 `raw/`에서 읽는다 | 완료 기준. 원본은 수집 때 이미 S3에 있다 |
| 표시용·카탈로그 문서 행 | `NoticeSource`에 `extra_documents`(파싱하지 않는 문서)를 더하고, `run_notice`가 결과의 `document`에 그대로 넣어 같은 트랜잭션으로 저장한다. 계약 `Document.s3_key`·`content_hash`를 선택 칸으로 바꾸고(카탈로그는 NULL, `file_format`은 확장자로 추정), DB `processing_status`는 `COLLECTED`. **`SCHEMA_VERSION`은 1.5 그대로 둔다(구현 중 바꿈)** | 완료 기준 2. DB는 이미 NULL 허용이다. 넓히기만 한 변경이라 기존 1.5 데이터는 그대로 맞다. 버전을 올리면 판정 엔진·DB 로더가 모르는 버전으로 보고 개발 서버의 기존 1.5 공고를 모두 계산하지 않는다 |
| 처리 순서·동시성 | 이번에는 공고를 한 번에 하나씩 처리한다. 스레드 2~4개는 S15P31A303-305에서 한다 | 첫 배치 흐름은 단순하게. 하루 처리 공고 수가 적다 |
| 배치 결과 | `finish_batch_job` 요약: 목록 수, 건너뜀(이미 있음), 상세 실패, UNCLASSIFIED, 처리(SAVED·FAILED 차수·DEFERRED), 상한으로 미룸, 추정 크레딧. 배치 자체 실패(목록 실패·DB 오류)만 FAILED | `jobs.finish_batch_job` 주석("공고 일부 실패는 배치 실패가 아님") |
| 수집시도 기록 | 배치 끝에 모은 `CollectAttempt`를 `batch_job_id`와 함께 넣는다. 저장된 공고 버전이 있으면 `notice_version_id`도 채운다 | 279가 모은 시도를 버리지 않게 |

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/api/batches.py`(새): `POST /internal/batches` 라우터. `main.py`에 등록.
- `ai/src/oinkoink_ai/store/jobs.py`: 대기·실행 중 배치 확인(`find_active_batch_job`).
- `ai/src/oinkoink_ai/store/collect_store.py` 또는 `notice_store.py`: 이미 저장한 게시글 찾기(`list_saved_source_notice_ids`), 매핑 행 읽기(`list_supply_type_mappings`).
- `ai/src/oinkoink_ai/collect/base.py`: `collect_notices`에 건너뛰기 인자(`skip`).
- `ai/src/oinkoink_ai/worker/batch.py`(새): `run_batch(job, deps)` — 수집 → 분류(`classify_product`) → `NoticeSource` 만들기(`build_notice_source`) → `run_notice` → 수집시도·요약 → `finish_batch_job`.
- `ai/src/oinkoink_ai/worker/__main__.py`: `_run_next_job`이 `run_batch`를 부른다.
- `ai/src/oinkoink_ai/worker/pipeline.py`: `NoticeSource.extra_documents`를 결과 문서에 더함.
- `ai/src/oinkoink_ai/schema/models.py`·`store/rows.py`: `Document.s3_key`·`content_hash` 선택 칸, `SCHEMA_VERSION`, 문서 처리 상태.
- `ai/src/oinkoink_ai/core/config.py`: `BATCH_COLLECT_DAYS`·`BATCH_MAX_NOTICES`·`BATCH_CREDIT_LIMIT`. `.env.example`.
- README: `api/`·`worker/`·`collect/`·`store/`·`schema/`(계약 변경).
- 테스트
  - `tests/api/test_batches.py`: 접수 202, 같은 `slot_key` 기존 행, 진행 중 배치 409(DB 가짜 또는 `-m db`).
  - `tests/worker/test_batch.py`: 녹화 LH 응답(`tests/fixtures/lh`) + 가짜 파싱·LLM·저장으로 건너뛰기, 분류, 파이프라인 입력 거르기, 상한, 요약.
  - `tests/worker/test_classify.py`: 코드 하나·여럿 + 제목·UNCLASSIFIED.
  - `tests/store/test_notice_store_db.py`(`-m db`): 카탈로그 문서 행(`s3_key` NULL) 저장, 배치 → 공고 행·수집시도 연결.
- `docs/result/ai/S15P31A303-294-batch-flow.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 단위 테스트·린트 → `ai/`에서 `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- DB 테스트 → 로컬 Docker PostgreSQL(`tests/store/test_notice_store_db.py` 머리말 방법)로 `TEST_DATABASE_URL=… uv run pytest -m db`. 이번에는 건너뛰지 않고 실제로 돌린다
- 녹화 응답 → 기관 사이트·GMS·Upstage를 부르지 않는다(테스트에 네트워크 없음)
- 실제 실행(선택, 크레딧 0) → `collect-lh`와 같은 범위로 LH만 받고 `BATCH_MAX_NOTICES=0`(처리 없이 수집·분류·저장 대상만 요약)으로 로컬 DB에 한 번 돌려 분류 결과를 본다. 실제 GMS 처리 실행은 하지 않는다

## 하지 않을 것

- 정정 감지·버전 묶기(LH 원본공고 링크, SH·GH 묶기 규칙), 게시 페이지 지문 비교: 별도 티켓. 이 티켓 동안 LH 정정공고는 새 공고로 들어온다
- SH·GH 수집(295·296), 카탈로그 실제 내려받기(2차)
- 스레드 병렬 처리(S15P31A303-305), 월 크레딧 집계, DEFERRED 공고 재시도 큐(다음 배치가 목록에서 다시 만난다)
- backend 스케줄러(Java) 쪽 호출 코드, 개발 서버 배포·실행

## 열린 질문

1. ~~UNCLASSIFIED 공고 처리~~ → 처리하지 않고 요약에만 남긴다(11/01 확인).
2. ~~배치 상한 기본값~~ → 처리 공고 5건·10만 크레딧(11/01 확인, 운영 예산에 맞춰 바꾼다).
3. ~~카탈로그 문서 행~~ → 계약 `Document.s3_key`·`content_hash` 선택 칸, `SCHEMA_VERSION` 올림(11/01 확인).
4. ~~크기~~ → SP 3 그대로 한 번에(11/01 확인). 실제 GMS 처리는 하지 않고 배치·파이프라인 테스트로 확인한다.
