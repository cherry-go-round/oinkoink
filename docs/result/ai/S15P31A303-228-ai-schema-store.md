# S15P31A303-228 — housing 스키마 첫 마이그레이션과 공고·규칙·근거 저장

## 1. 머리말

- 티켓: [S15P31A303-228](https://ssafy.atlassian.net/browse/S15P31A303-228)
- 브랜치: `feat/S15P31A303-228-ai-schema-store` (develop `e8932ec`, 55 Flyway 설정 머지 뒤)
- 계획서: [S15P31A303-228-ai-schema-store.md](../../plan/ai/S15P31A303-228-ai-schema-store.md)
- 한 줄 요약:
  - 석호님 ERD v0.1에 AI 적재·수집·배치 칸을 더한 **첫 Flyway 마이그레이션**을 만들었다. 23개 테이블 + 3개다.
  - 추출 결과(`ExtractionResult`)를 그 테이블에 저장하고 되읽는 `store/` 코드를 만들었다.
  - 샘플 4개를 실제 PostgreSQL 18.6에 저장했다가 되읽으면 원본과 같다.

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `backend/src/main/resources/db/migration/V202610301025__create_housing_schema.sql` (새 파일) | ERD v0.1 `schema.sql` + AI 추가분(`-- [AI]` 주석). 파일명은 55 규칙 `V<yyyyMMddHHmm>__<설명>.sql` |
| `ai/src/oinkoink_ai/store/db.py` (새 파일) | `open_connection`, `build_conninfo`(`POSTGRES_*`, `search_path=housing`) |
| `ai/src/oinkoink_ai/store/rows.py` (새 파일) | 객체 ↔ 테이블 칸 대응표(`OBJECT_SPECS` 등), `build_result_rows`, `build_extraction_result` |
| `ai/src/oinkoink_ai/store/notice_store.py` (새 파일) | `save_notice_revision`, `get_extraction_result` |
| `ai/src/oinkoink_ai/store/jobs.py` (새 파일) | `create_batch_job`, `start_next_batch_job`, `finish_batch_job` |
| `ai/src/oinkoink_ai/store/collect_store.py` (새 파일) | `append_collect_attempt` |
| `ai/src/oinkoink_ai/store/README.md`, `__init__.py` | 테이블 대응표, 저장 규칙, 테스트 방법 |
| `ai/tests/store/test_rows.py` (새 파일) | DB 없는 변환 테스트 20개 |
| `ai/tests/store/test_notice_store_db.py` (새 파일) | 실제 DB 테스트 15개(`-m db`, `TEST_DATABASE_URL` 없으면 건너뜀) |
| `ai/pyproject.toml`, `ai/uv.lock` | `psycopg[binary]>=3.3.6`(3.3.6, tzdata 함께), pytest 마커 `db` |

## 3. 코드

### 마이그레이션 (ERD v0.1에 더한 것)

ERD 원문은 다음 두 가지만 바꿨다. 나머지 테이블·제약·트리거·함수는 그대로다.
- Flyway 실행 형태: 머리말을 고치고 `BEGIN;`·`COMMIT;`을 뺐다. Flyway가 파일 하나를 트랜잭션 하나로 실행하는데, 안에 COMMIT이 있으면 중간에 끊긴다.
- 아래 추가분.

| # | 추가 | 이유 |
| --- | --- | --- |
| G0 | `notice.service_notice_id`(UNIQUE) | 계약의 공고 id(`N-…`)를 둘 곳이 없었다. 정정 요약과 되읽기가 쓴다 |
| G1 | `notice_version.collect_status`·`post_status`·`post_snapshot_hash`·`payload_json` | ERD `notice_version`은 칸이 10개뿐이다. 취소공고 숨김(요구사항 CHG-03)이 `post_status`를 조회한다 |
| G1b | `notice_revision.processing_failure_detail`(코드 4종) + "FAILED면 필수" | 실패 단계는 차수 단위 값이다 |
| G2 | `source_evidence.text_hash`·`clause_kind`·`payload_json` | 정정 비교와 조항 종류에 필요하다 |
| G3 | `notice_document.payload_json` | 원문 파일명·쪽 수·파싱 결과 키 등을 둔다 |
| G4 | `change_summary` 테이블 + 확정 뒤 수정·삭제 금지 트리거 | 정정 요약(P20). 미계산·실패 상태만 재계산으로 갱신할 수 있다 |
| G5 | `batch_job` 테이블 | 10/29 B안(Spring → ai-api → ai-worker) |
| G6 | `notice_schedule.end_date_value`·`end_time_value` | 기간 일정의 끝. 근거는 용어사전 "접수기간 = 시작·종료 기간"과 요구사항의 접수 상태 정렬·마감 후 30일 노출. 준비사항 뷰의 절차 기한도 기간이면 끝 날짜를 쓰게 고쳤다(전에는 시작일을 기한으로 보여 줬다) |
| G7 | `schema_version` COMMENT 1.2 → 1.5 | 값만 바뀐다 |
| G8 | `collect_attempt` 테이블 | 수집시도 기록(279가 쓴다) |

새 칸마다 ERD와 같은 형식으로 COMMENT를 달았다. payload에 넣으면 안 되는 칸은 ERD처럼 `payload_remainder` CHECK로 막는다.

### 적재 코드

- **변환을 순수 함수로 분리(`rows.py`):** 객체마다 "같은 이름 컬럼 / 이름이 바뀌는 컬럼 / 참조 / 나머지 payload"를 `TableSpec` 표 하나로 적었다. 저장과 되읽기가 같은 표를 쓴다. 그래서 칸을 바꿀 때 한 곳만 고치면 된다(276이 되읽기를 그대로 쓸 수 있다).
- **이름 대응 예:**
  - `rule.condition` → `condition_json`
  - `doc_requirement.doc_stage`·`condition` → `stage`·`required_if_json`
  - `rent_condition.house_id` → `source_house_id`
  - `same_type_product_keys` → `same_type_supply_keys_json`
  - 계약에서 None인 목록은 DB에 빈 배열로 넣고, 되읽을 때 다시 None으로 바꾼다.
- **근거:** 표 객체의 `evidence_clause_ids`는 `evidence_link` 행으로 넣는다.
  - 역할은 `EvidenceRole.REFERENCE`다. 추출 객체가 역할 없이 근거 id만 내기 때문이다.
  - 순서는 넣은 순서(evidence_link_id)로 되읽는다.
  - 주택(`houses_json`)과 보조 객체 5종(`supporting_objects_json`)은 근거까지 객체째 JSON에 둔다.
- **일정 시각:** 기관 일정은 한국 시간이라 벽시계 날짜·시각 컬럼으로 나눠 넣는다. 되읽을 때 `+09:00`을 붙인다. 샘플이 `+09:00` 형식이다.
- **저장 순서와 트랜잭션(`save_notice_revision`):**
  - 순서: 공고 → 버전 → 차수 → 문서 → 조항 → 표 객체 → 근거 → 공개 → 정정 요약 → 현재 판본 포인터
  - 전체가 트랜잭션 하나라 중간에 실패하면 아무 행도 남지 않는다. 바깥 트랜잭션 안에서 부르면 savepoint가 된다.
  - 차수는 `notice_version.rule_revision`이고, 모든 객체의 차수가 같아야 한다. 조항은 예외로, "처음 생긴 차수"라 더 작을 수 있다.
  - 이미 있는 조항은 다시 넣지 않는다. 다만 같은 id인데 원문 해시가 다르면 거절한다.
  - FAILED 차수는 저장만 하고 공개하지 않는다.
  - 공급 유형 매핑 행은 운영 설정이라 만들지 않는다. 같은 `product_key` 행이 있으면 공고에 연결만 한다.
- **문서 처리 상태:** ERD에서 `notice_document.processing_status`는 필수인데 계약에는 이 칸이 없다. 파싱 결과 키가 있으면 `PARSED`, 없으면 `COLLECTED`로 정했다.
- **배치 작업(`jobs.py`):**
  - 같은 `slot_key`가 다시 오면 새 행을 넣지 않고 기존 행을 돌려준다.
  - 가져가기는 `FOR UPDATE SKIP LOCKED`다.
  - 끝내기는 RUNNING 상태인 배치에만 된다.
- **네이밍:** 함수 네이밍 문서를 따랐다.
  - `load` 대신 `get_extraction_result`를 썼다. 없으면 예외다.
  - 수집시도 함수 이름은 문서에 나온 예시 `append_collect_attempt`다.

### 문서 대조 (계획서 D1~D7)

용어사전·도메인모델·통합 요구사항 명세서와 대조했다. DDL을 바꾸지 않고 확인을 부탁할 것은 아래와 같다.
- **D1:** 회원 쪽 "제출했어요·할 일 완료 체크"가 문서끼리 어긋난다. ERD·요구사항에는 있고, 용어사전·도메인모델 그림에는 없다. 기획·BE가 정할 일이다.
- **D2:** `notice_version.source_notice_id`는 계약 id가 아니라 게시글 키다.
- **D4:** 문서 처리 상태는 228이 값을 정했다(위).
- **D5:** 지역·주소 검색은 JSON 조회로 한다.
- **D6:** 계정을 나누면 `activate_notice_revision`에 EXECUTE 권한을 줘야 한다.
- **D7:** BE 엔티티에 `housing` 스키마를 지정해야 한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `psql -v ON_ERROR_STOP=1 -1 -f V202610301025__create_housing_schema.sql` (postgres:18.6 컨테이너) | 통과. housing 테이블 26개 |
| 기능 시나리오 SQL(1회용, 커밋 안 함): 수집 → 차수 공개 → 재추출 → 실패 차수 → 정정 → 정정 요약 → 배치 → 수집시도 → 준비사항 뷰 → 회원 삭제, 거절돼야 하는 문장 포함 | 27개 확인 모두 통과(처리 실패 칸을 코드값으로 고친 뒤 다시 실행) |
| `./gradlew test` (backend, JDK 21로 Gradle 실행, toolchain 25) | 39개 통과. `FlywayMigrationTest`: Testcontainers에 `v202610301025` 적용. CI `be-test`와 같은 경로 |
| `uv run pytest` | 385개 통과, 15개 건너뜀(DB 테스트, `TEST_DATABASE_URL` 없음) |
| `TEST_DATABASE_URL=…/oinkoink_test uv run pytest -m db` (postgres:18.6, 포트 15432) | 15개 통과. 샘플 4개 저장·되읽기가 원본과 같음, 재추출, 같은 차수 중복 거절, 실패 시 롤백, 공개 행 수정 거절, 같은 조항 다른 원문 거절, FAILED 차수 미공개, 정정 버전·정정 요약·현재 판본, 없는 이전 버전 거절, 배치 작업, 수집시도 |
| `uv run ruff check .` / `uv run ruff format --check .` / `uv run python -m compileall -q src` | 통과 |
| `uv run python -m oinkoink_ai.schema.export` | JSON Schema 바뀐 것 없음 |
| CI와 같은 환경: 작업 트리 `ai/`를 `python:3.12-slim`에 넣고 `uv==0.13.5`, `uv sync --frozen`, pytest·ruff·format·compileall | 모두 통과(385 통과·15 건너뜀) |

- **생략·실행 불가 항목과 이유:**
  - DB 테스트는 CI에서 돌지 않는다(계획 열린 질문 2 A안). 로컬 실행 기록만 남긴다.
  - GMS·Upstage는 호출하지 않았고, 실제 S3에도 쓰지 않았다.
  - 실제 ai_worker·ai_api 계정 권한 검사는 계정이 아직 없어서 하지 못했다(158).
- **최신 기준 브랜치 반영 여부:** `git fetch` 뒤 `origin/develop`(`e8932ec`)보다 뒤처진 커밋이 0개다. develop에 다른 마이그레이션 파일은 없다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - [ ] "DDL → BE Flyway로 반영"과 "리뷰와 대상 브랜치 Merge": MR 전이다. DB 변경이라 BE(석호·지영) 승인 뒤 머지한다.
  - 나머지(문서·조항·규칙·값참조표·근거 저장, 버전 단위 보존)는 DB 테스트로 확인했다.
- 남은 작업·위험:
  - **MR 전 버전 확인:** MR 전에 develop에 이 파일보다 늦은 마이그레이션이 먼저 머지되면, rebase 뒤 파일 버전을 그 시각으로 올려야 한다(55 규칙).
  - **지영님 확인:** `get_extraction_result`를 276 판정 엔진 로더가 감싸 쓰는 구조인지.
  - **석호님 확인:**
    - G6 준비사항 뷰 기한 수정
    - D1 문서 충돌
    - 엔티티 스키마 지정(D7)
  - **가은님(158):** 계정별 권한. 트리거가 `notice_revision`을 `FOR SHARE`로 읽어서, ai_worker에는 `notice_revision` UPDATE 권한도 필요하다. 계정이 생기면 그 계정으로 DB 테스트를 한 번 돌린다.
  - **아직 없는 것:**
    - 의존 역인덱스(`dependency_index`) 만들기. 276에서 필요하면 더한다.
    - 정정 요약 계산 코드
    - worker 실행 흐름(229)
  - 문서가 버전 단위라, 이후 차수에서 더한 문서도 이전 차수를 되읽을 때 함께 나온다.
- 전달 상태: 사용자 승인 후 커밋했다(마이그레이션·store 코드·테스트·문서 4개, develop `e8932ec` 위). 승인 후 push해 develop 대상 MR을 만든다. DB 마이그레이션이라 BE(석호·지영) 승인 뒤 사람이 머지한다.
