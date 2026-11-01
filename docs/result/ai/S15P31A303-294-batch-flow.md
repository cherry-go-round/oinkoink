# S15P31A303-294 — 수집 결과 DB 저장·파이프라인 연결 (배치 흐름)

## 1. 머리말

- 티켓: [S15P31A303-294](https://ssafy.atlassian.net/browse/S15P31A303-294)
- 브랜치: `feat/S15P31A303-294-batch-flow`
- 계획서: [S15P31A303-294-batch-flow.md](../../plan/ai/S15P31A303-294-batch-flow.md)
- 한 줄 요약: 흐름 전체를 이었다.
  - Java가 `POST /internal/batches`를 부르면 `batch_job` 행이 생긴다.
  - ai-worker가 그 배치를 가져가 LH를 수집하고, 상품을 분류한 뒤, 공고별로 `run_notice`를 돌려 저장하고, 수집시도와 요약을 남긴다.
  - 받지 않은 카탈로그도 `s3_key`가 NULL인 문서 행으로 남는다.
  - 녹화 모양의 가짜 LH와 제주 기록(파싱·GMS), 로컬 Docker PostgreSQL로 끝까지 확인했다. 실제 GMS 처리와 기관 호출은 하지 않았다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/api/batches.py`(새), `main.py` | `POST /internal/batches` 라우터 |
| `ai/src/oinkoink_ai/store/jobs.py` | `create_batch_job_if_idle`(접수 규칙, 트랜잭션 잠금), `find_active_batch_job`, `BatchJobBusyError`, `BatchJobRequest` |
| `ai/src/oinkoink_ai/store/collect_store.py` | `SupplyTypeMapping`, `list_supply_type_mappings`, `list_saved_source_notice_ids` |
| `ai/src/oinkoink_ai/collect/base.py`·`models.py` | `collect_notices(skip=…)`, `CollectResult.skipped_notice_ids` |
| `ai/src/oinkoink_ai/collect/products.py`(새) | `classify_product`: 목록 유형 코드 → 매핑 후보, 여럿이면 제목 |
| `ai/src/oinkoink_ai/worker/batch.py`(새) | `run_batch`, `build_notice_source`, `BatchLimits` |
| `ai/src/oinkoink_ai/worker/__main__.py` | `serve`가 `run_batch_job`을 부름, 예외로 끝난 배치를 FAILED로 닫음, 시작 검사에 `DATA_GO_KR_KEY` |
| `ai/src/oinkoink_ai/worker/pipeline.py` | `NoticeSource.collect_status`·`extra_documents`(파싱하지 않는 문서 행) |
| `ai/src/oinkoink_ai/schema/models.py`, `ai/schema/extraction-result-1.5.schema.json` | `Document.s3_key`·`content_hash` 선택 칸 |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `BATCH_COLLECT_DAYS`·`BATCH_MAX_NOTICES`·`BATCH_CREDIT_LIMIT` |
| README | `api/`·`collect/`·`schema/`·`store/`·`worker/` |
| 테스트 | `tests/api/test_batches.py`(새), `tests/collect/test_products.py`(새), `tests/worker/test_batch.py`(새), `tests/worker/test_main.py` |

## 3. 코드

### 배치 API

- `POST /internal/batches`는 body `{kind, slot_key}`를 받아 `create_batch_job_if_idle`을 부른다.
  - 새 배치면 202와 `created=true`를 준다.
  - 같은 `slot_key`면 기존 배치를 200과 `created=false`로 준다.
  - 다른 배치가 대기·실행 중이면 409를 주고, `detail`에 진행 중 배치 id와 상태를 담는다.
  - DB 연결 실패는 503이다.
- 접수 두 건이 확인과 넣기 사이에 끼어들지 않도록 `pg_advisory_xact_lock`으로 한 줄로 세운다. `LOCK TABLE`은 `ai_api` 권한(`batch_job` SELECT·INSERT)으로 쓸 수 없어 이 방식을 골랐다.

### 배치 흐름 (`run_batch`)

1. **기관 수집기 목록을 돈다.** 지금은 LH만 연결했다. 기관마다 다른 것은 두 가지뿐이다.
   - 상품 분류의 코드 칸: `products._CODE_FIELDS`
   - 식별값: `N-{기관}-{게시글 id}`
2. **목록 단계에서 거른다.** 이미 저장한 게시글과 상품을 못 정한 게시글은 상세·첨부를 받지 않는다. 남은 게시글 중 `BATCH_MAX_NOTICES`건만 상세·첨부를 받는다.
3. **COMPLETE인 공고만 처리한다.** 상세 실패나 첨부 누락이면 저장하지 않으므로, 다음 배치가 다시 받는다.
4. **공고마다 저장한다.** 공고마다 `build_notice_source`로 입력을 만들고, 연결 하나 안에서 `run_notice`를 돌려 `save_notice_revision`으로 저장한다(트랜잭션 1개).
   - 파싱 입력은 받은 분석용 첨부 중 양식이 아닌 것이다.
   - 양식·단지 이미지·카탈로그는 `extra_documents`로 문서 행만 남긴다.
   - 받지 않은 카탈로그는 `DOC-URL-{URL 해시}` id로 남기고, `s3_key`와 해시는 NULL이다.
5. **오류 처리**
   - 공고 하나의 예외는 그 공고만 `failed`로 센다.
   - 다시 보내도 같은 외부 오류는 배치를 FAILED로 끝낸다.
   - 목록 실패도 배치를 FAILED로 끝낸다.
   - 배치 크레딧 상한을 넘으면 남은 공고는 처리하지 않는다.
6. **기록하고 끝낸다.** 수집시도에 `batch_job_id`를 붙이고, 저장한 공고면 `notice_version_id`도 붙여 넣는다. 요약은 `finish_batch_job`에 남긴다.

### 상품 분류 (`classify_product`)

- 매핑 행의 `source_codes_json`에 목록의 `UPP_AIS_TP_CD`·`AIS_TP_CD`가 맞는 행을 찾는다. 하나면 그 행이다.
- 여럿이면 제목과 `supply_type_name`을 정규화해(공백·가운뎃점·괄호 제거) 비교하고, 제목에 상품명이 든 행이 하나일 때 그 행이다. 예를 들어 13·26 코드는 "청년 매입임대"와 "일반 매입임대"가 같은 코드라 제목으로 가른다.
- 그래도 못 고르면 None, 즉 UNCLASSIFIED다.

### 계약: 문서 `s3_key`·`content_hash` 선택 칸

받지 않은 첨부는 이 두 칸이 비어 있다. DB 컬럼은 이미 NULL을 허용했고, 저장 코드(`_save_document`)도 해시가 NULL인 경우를 처리하고 있었다. 계약은 넓히기만 했으므로 기존 1.5 데이터는 그대로 맞다. JSON Schema 파일도 다시 만들었다.

### 계획서와 달라진 점

- **`SCHEMA_VERSION`은 올리지 않았다.** 판정 엔진(`judgment/gate.py`)과 DB 로더(`bundle_store`)는 모르는 버전을 계산하지 않는다. 버전을 올리면 개발 서버의 기존 1.5 공고가 모두 "판정 안 됨"이 된다.
- **UNCLASSIFIED를 목록 단계에서 거르고, 처리 공고 수만큼만 상세·첨부를 받는다.** 처음 계획은 모두 받은 뒤 분류하는 것이었다. 그러면 처리하지 않을 공고의 첨부를 매 배치 다시 받게 된다.
- 시작 검사에 `DATA_GO_KR_KEY`를 더했다. 서버 `ai-worker.env`에 이 값이 없으면 배포가 실패로 되돌아간다. `infra/deploy/README.md`에는 이미 필수 값으로 적혀 있다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest` | 610 passed, 33 skipped(DB 테스트) |
| `ai/`에서 `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| 로컬 Docker PostgreSQL(`postgres:18.6`, `oinkoink_test`)로 `TEST_DATABASE_URL=… uv run pytest -m db` | 이번에 더하거나 고친 DB 테스트 5개(배치 API 2, serve 2, 배치 저장 1) 모두 통과. 25 passed. 5 failed·11 errors는 아래 기존 실패 |
| 같은 DB로 `origin/develop`(`8cc1201`)에서 `uv run pytest -m db` | 같은 5 failed·11 errors(21 passed). 이번 변경과 무관한 기존 실패 |
| `uv run python -m oinkoink_ai.schema.export` | `extraction-result-1.5.schema.json` 다시 생성. `tests/schema/test_export.py` 통과 |

새 테스트가 보는 것:
- **배치 흐름**(`test_batch.py`, 가짜 LH + 제주 파싱·GMS 기록)
  - 분류된 공고만 처리한다. 미분류는 상세를 받지 않고, 상세 실패도 센다.
  - 파싱 입력은 공고문·Q&A이고, 문서 행만 남는 것은 양식·이미지·카탈로그다. 카탈로그는 `s3_key`·해시가 NULL이다.
  - 수집시도에 배치 id와 공고 버전 id가 붙는다.
  - 저장한 게시글은 상세 전에 건너뛴다.
  - 크레딧 상한과 처리 공고 수 상한을 지킨다.
  - 다시 보내도 같은 외부 오류는 배치를 멈추고, 목록 실패는 배치 FAILED다.
  - `build_notice_source`의 입력 거르기와 카탈로그 중복 제거를 본다.
- **실제 DB**(`-m db`)
  - -297 시드 매핑으로 분류하고, 공고·매핑 연결, 카탈로그 행(`COLLECTED`, NULL), 수집시도 연결, 배치 DONE을 확인한다.
  - 두 번째 배치는 저장한 게시글을 건너뛴다.
- **배치 API**(`test_batches.py`): 202 → 같은 slot 200 → 다른 배치 진행 중이면 409, 빈 slot_key 422, DB 장애 503.
- **serve**(`test_main.py`): 대기 배치를 실행하고, 예외로 끝난 배치는 FAILED(예외 이름만)로 닫는다.

- 생략·실행 불가 항목과 이유
  - 실제 기관 수집 + 로컬 DB 실행(계획서의 "선택" 항목)은 하지 않았다. `run_batch_job`은 실제 S3에 쓰고, 실행하면 GMS 처리까지 이어진다(사용자 확인: 실제 GMS 처리는 하지 않음).
  - 개발 서버 배포·실행도 하지 않았다.
- 최신 기준 브랜치 반영 여부: push 전에 `origin/develop`(`6642348`, 170 평가셋 머지) 위로 rebase했다. 그 사이 develop 변경은 `ai/eval/`·평가셋 형식 검사·문서뿐이고, rebase 뒤 `uv run ruff check .`·`uv run ruff format --check .`·`uv run pytest`(680 passed, 33 skipped)를 다시 돌려 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 대상 브랜치 Merge.
- 남은 작업·위험
  - **기존 DB 테스트 실패(develop에도 있음)**: `tests/store/test_bundle_store_db.py`·`tests/api/test_judgments_db.py`가 매핑 행을 직접 넣는데, -297 시드 마이그레이션이 같은 `supply_type_key`를 이미 넣어 `uq_supply_type_mapping__supply_type_key` 위반이 난다. CI에는 DB가 없어 드러나지 않았다. 테스트 픽스처를 시드에 맞춰 고쳐야 한다(이 MR 범위 밖).
  - **배포 전 확인**: 서버 `ai-worker.env`에 `DATA_GO_KR_KEY`가 있어야 한다. 배치 상한 기본값(5건·10만 크레딧)은 운영 예산에 맞춰 정해야 한다. 첫 실행은 2주 치 공고 중 5건만 처리하고, 나머지는 다음 배치로 넘어간다.
  - backend 스케줄러가 `POST /internal/batches`를 부르는 코드는 backend 쪽 일이다. 409·200 응답을 어떻게 다룰지(다음 시각에 다시 부름) 공유가 필요하다.
  - 정정 감지 전이라 LH 정정공고는 새 공고로 들어온다. 같은 게시글 id가 다시 오면 건너뛰므로, 게시글 id가 같은 채 내용만 바뀐 정정은 놓친다.
  - 판정 엔진 로더(지영)와 backend가 문서 행을 읽을 때 `s3_key`가 NULL일 수 있다. 지금 판정 엔진은 문서의 `s3_key`를 읽지 않는다.
  - DEFERRED 공고(크레딧 상한·일시 오류)는 저장하지 않으므로 다음 배치가 다시 처리한다. 이미 쓴 크레딧은 다시 든다.
  - 공고는 한 번에 하나씩 처리한다. 병렬 처리는 S15P31A303-305.
- 전달 상태: 커밋·push·MR 전. 커밋은 확인받은 뒤에 한다.
