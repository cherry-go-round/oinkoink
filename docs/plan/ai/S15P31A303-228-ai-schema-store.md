# S15P31A303-228 — ai 스키마 DDL 작성·조항·규칙·근거 저장 구현

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-228
- 브랜치: `feat/S15P31A303-228-ai-schema-store` (develop `e8932ec`, 55 Flyway 설정·177 머지 뒤)
- 완료 기준:
  - [ ] ai 스키마 DDL 작성 → BE Flyway로 반영
  - [ ] 문서·조항·규칙·값참조표·근거 연결(규칙 ↔ 조항) 저장
  - [ ] 공고 버전 단위로 저장하고 이전 버전은 지우지 않는다
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

파이프라인 결과(`ExtractionResult`)를 DB에 넣는 코드가 아직 없다. 판정 엔진 DB 로더(276, 지영)와 backend 조회 계층(233, 지영)이 이 테이블을 기다린다.

**DDL 기준은 석호님 ERD v0.1(10/29)의 `schema.sql`이다(10/29 재현 결정, A안).** 이 파일은 23개 테이블 최종안이고, PostgreSQL 18.6에서 검증을 마쳤다. 공고·규칙 쪽 테이블 16개와 차수 공개 함수가 이미 들어 있고, 회원 쪽 테이블(준비 항목·판정 기록)이 이 테이블을 FK로 참조한다. 그래서 228은 테이블을 새로 짜지 않는다. 하는 일은 두 가지다.
1. ERD에 스키마 ver1.5·파이프라인에 필요한 것만 더해 **첫 Flyway 마이그레이션 하나로 통합**한다(10/30 재현 결정. V1·V2로 나누지 않는다).
2. `ExtractionResult` ↔ ERD 테이블 **적재 코드**를 만든다.

10/30 통합 전에 대조한 문서: 용어사전(10/29), 도메인모델(10/30), 통합 요구사항 명세서(10/28). ERD 테이블 이름은 이미 용어사전 영문 표제를 따른다. 대조 결과는 아래 "문서 대조"에 둔다.

## ERD v0.1 구조 요약 (228이 따르는 것)

- 스키마 `housing` 하나다. 내부 PK는 BIGINT IDENTITY이고, 우리 id(`NV-…`, `R-…`, `C-…`)는 `source_*_id` 칸에 보존한다. 관계형 FK는 내부 BIGINT로 잇는다. 조건식·payload 안의 참조(`LT-…`, `HS-…`)는 문자열 그대로 둔다.
- **차수 단위 적재**:
  1. `notice_revision`(공고 버전 × rule_revision) 행을 넣는다.
  2. 그 차수의 추출 행을 넣는다.
  3. `housing.activate_notice_revision(버전, 차수)`로 공개한다.

  공개된 차수의 행은 트리거가 추가·수정·삭제를 막는다. 실패(FAILED) 차수는 공개할 수 없다.
- **객체 ↔ 테이블**:

  | 스키마 객체 | ERD 테이블 | 비고 |
  | --- | --- | --- |
  | notice_version | `notice` + `notice_version` | 아래 "빠진 것" 참고 |
  | (차수) | `notice_revision` | processing_status, supporting_objects_json, published_at |
  | document | `notice_document` | |
  | clause | `source_evidence` | locator_json + source_text. 처음 생긴 차수만 둔다 |
  | apply_track | `housing_application_category` | |
  | recruit_unit (+ house) | `recruitment_unit` | house는 `houses_json` 배열 |
  | supply_allocation | `supply_allocation` | |
  | rule | `assessment_rule` | condition_json + payload_json |
  | doc_requirement | `document_requirement` | |
  | schedule_item | `notice_schedule` | |
  | rent_condition | `rental_terms` | |
  | notice_action | `procedure_guidance` | |
  | duplicate_restriction | `multiple_housing_applications_restriction` | `same_type_product_keys` → `same_type_supply_keys_json` |
  | recruit_group · selection_method · household_scope · lookup_table · conversion_rule · dependency_index | `notice_revision.supporting_objects_json` | 이 여섯 루트만 허용(CHECK) |
  | 근거 연결 | `evidence_link` | owner_kind · source_owner_id · clause_id · role |
  | (매핑표) | `supply_type_mapping` | judgment_enabled |

- **payload_json 규칙**: 테이블마다 일반 컬럼으로 뺀 칸은 payload_json에 다시 넣지 못한다(`payload_remainder` CHECK). 적재 코드는 "컬럼 칸 / 나머지 칸"을 테이블마다 정확히 나눠야 한다.

## ERD v0.1에 더한 것 (통합 DDL의 `-- [AI]` 부분)

| # | 빠진 것 | 근거 | 더한 것 |
| --- | --- | --- | --- |
| G0 | 추출 계약의 공고 식별값(`N-…`)을 둘 곳 | 정정 요약·판정 엔진 로더가 문자열 공고 id를 쓴다. ERD `notice`에는 기관 원천 id와 내부 BIGINT만 있다 | `notice.service_notice_id`(UNIQUE, 필수) |
| G1 | 공고 버전 칸 대부분: collect_status, post_status, post_snapshot_hash, post_url, grouping_basis, revision_reason, is_revision, title, supply_frame, legal_type, product_key, house_fixing, schedule_pattern, doc_table_status, waitlist_inherited_from 등 | 스키마 4.3 notice_version. `notice_version`에는 칸 10개만 있고 payload_json도 없다 | `notice_version`에 일반 컬럼 `collect_status`·`post_status`·`post_snapshot_hash`, 나머지는 `payload_json`. 취소공고 숨김(요구사항 CHG-03)이 `post_status`를 조회한다 |
| G1b | 처리 실패 상세(processing_failure_detail) | FAILED면 필수(4.3). 차수 단위 값인데 `notice_revision`에 칸이 없다 | `notice_revision.processing_failure_detail`(코드값 4종 CHECK) + "FAILED면 필수" CHECK |
| G2 | 조항 칸: section_path, clause_kind, topic, text_hash, parent_clause_id | 4.3 clause. text_hash는 정정 비교(4.8)에 필요. 위치 칸은 ERD `locator_json`에 들어간다 | `source_evidence`에 `text_hash`·`clause_kind` 컬럼, 나머지는 `payload_json` |
| G3 | 문서 칸: source_label, source_category_label, page_count, parse_result_s3_key, collected_at, added_by_retry | 4.3 document | `notice_document.payload_json` |
| G4 | 정정 요약(change_summary, P20) | 스키마 1.5 3.2 P20. Java가 읽는다 | 새 테이블 `change_summary`(버전·차수 쌍 1행). 확정(COMPUTED·NO_DIFF)하면 수정·삭제를 트리거가 막고, 미계산·실패만 다시 계산해 갱신한다 |
| G5 | 배치 작업 테이블 | 10/29 B안: Spring → ai-api가 행 기록 → ai-worker가 가져감 | 새 테이블 `batch_job`. 228은 DDL과 넣기·가져가기 함수만, 사용은 229 |
| G6 | 일정 기간의 끝 | `notice_schedule`은 `date_value`·`time_value` 한 점만 있다. 스키마는 starts_at·ends_at. 용어사전 접수기간·서류 제출기간·계약 체결기간은 "시작·종료 기간", 요구사항은 접수 중·예정 정렬과 마감 후 30일 노출 | `end_date_value`·`end_time_value` 컬럼(열린 질문 4 B안). 준비사항 뷰의 절차 기한도 기간이면 끝 날짜를 쓰게 고쳤다 |
| G7 | schema_version 값 | `notice_version.schema_version` 설명이 "현재 1.2" | 칸은 그대로 두고 값은 "1.5"(278). 설명 COMMENT만 고친다 |
| G8 | 수집시도(collect_attempt) | 스키마 4.3 보조 객체. 실패 정책 3.1 "수집: collect_attempt + notice_version.collect_status". LH 수집기(S15P31A303-279)가 쓴다 | 새 테이블 `collect_attempt`: attempted_at, batch_job_id(○), agency, target(LIST·DETAIL·ATTACHMENT), source_notice_id, notice_version_id(○), source_url(○), result(SUCCESS·FAILED·LABEL_MISMATCH), reason, attempt_count |

G1의 `collect_status`(COMPLETE·ATTACHMENT_MISSING·DETAIL_FAILED)와 G8은 279(수집기)가 쓴다. 228은 테이블·칸과 저장 함수(`save_collect_attempt`)만 만들고, 수집 흐름은 279에서 붙인다.

ERD 원문에서 바꾼 것은 Flyway 실행 형태(머리말, `BEGIN;`·`COMMIT;` 제거)와 위 추가분뿐이다. 나머지 테이블·제약·트리거·함수는 그대로다.

## 문서 대조 (10/30)

용어사전·도메인모델·요구사항과 통합 DDL을 대조했다. AI 기능에 걸리는 것은 위 G0·G1b·G6으로 반영했다. 아래는 DDL을 바꾸지 않고 확인을 부탁할 것이다.

| # | 내용 | 근거 | 영향 |
| --- | --- | --- | --- |
| D1 | **회원 쪽 문서끼리 어긋남**: ERD는 `document_submission_fact`(제출했어요)와 절차 준비사항 완료 체크(`is_completed`)를 둔다. 요구사항(10/28)·도메인모델.md(10/27)도 같다. 그런데 용어사전(10/29)은 "앱에서 제출 완료 여부를 기록·추적하지 않는다", "다음 행동은 완료 체크를 두지 않는다"이고, 도메인모델 애그리거트 그림(10/30)도 "다음 행동 · VO (완료 체크 없음)"이다 | 용어사전 서류 제출·다음 행동, 도메인모델 그림, 요구사항 5.2·5.5 | AI 기능과 무관하다. 기획(은진)·BE(석호)가 어느 쪽이 맞는지 정하면 BE가 별도 마이그레이션으로 바꾼다. 228은 ERD 그대로 둔다 |
| D2 | `notice_version.source_notice_id`는 이름은 `source_*_id`인데 뜻은 "기관 게시글 식별값"이다. 다른 테이블의 `source_*_id`는 추출 계약 id다 | ERD 주석 | 228은 계약의 `source_post_key`를 여기에 넣는다. 외부 계약 공고 id는 G0 `service_notice_id`에 둔다 |
| D3 | `evidence_link.role` 값(CONDITION·THRESHOLD·EXCEPTION·REFERENCE)은 스키마 보조 객체 코드(`EvidenceRole`)와 같다. 다만 추출 객체는 역할 없이 `evidence_clause_ids`만 낸다 | ERD 주석, `schema/codes.py` | 228은 모든 근거 연결을 `REFERENCE`로 넣는다. 역할을 나눠 뽑는 것은 추출 지시 개정 때 |
| D4 | `notice_document.processing_status`가 필수인데 계약 document에는 처리 상태 칸이 없다. 허용 코드는 "문서 처리 계약에서 검증"이라고만 되어 있다 | ERD 주석 | 228 적재 코드가 값을 정해 쓴다(예: 수집·파싱 결과). 결과 문서에 적는다 |
| D5 | 지역 필터·단지명·주소 검색(요구사항 4.1)은 모집단위 payload(sido·sigungu)와 `houses_json`을 JSON으로 조회해야 한다 | 요구사항 4.1 | 1차 데이터 양에서는 문제없다. 느려지면 BE가 인덱스·컬럼을 별도로 더한다 |
| D6 | `activate_notice_revision`은 SECURITY DEFINER이고 `REVOKE ALL ON ALL FUNCTIONS … FROM PUBLIC`이다. 지금은 계정 하나(`oinkoink`, 소유자)라 문제없다. ai-worker·ai-api 계정을 나누면 적재 계정에 `EXECUTE`를 줘야 한다 | ERD 끝부분, 가은님 문서 5절 | 158(가은) 권한 작업 때 함께 |
| D7 | Hibernate 엔티티는 `housing` 스키마를 지정해야 한다(`@Table(schema = "housing")` 또는 `hibernate.default_schema`). Flyway 기록 테이블은 `public`에 남는다 | 55 설정(`spring.flyway.schemas` 미지정) | BE 엔티티 티켓에서. `spring.flyway.schemas: housing`으로 바꾸면 Flyway가 스키마를 먼저 만들어 이 파일의 `CREATE SCHEMA`가 실패하니 바꾸지 않는다 |

## 할 일 — 파일 단위

- **DDL**: `backend/src/main/resources/db/migration/V202610301025__create_housing_schema.sql` 하나.
  - 이름은 55 규칙 `V<yyyyMMddHHmm>__<설명>.sql`(한국 시간, 분 단위)이다. MR 전에 develop에 더 늦은 버전이 먼저 머지되면 rebase 뒤 버전을 지금 시각으로 올린다.
  - ERD v0.1 `schema.sql` + G0~G8. 1회용 변환 스크립트(scratchpad, 커밋 안 함)로 ERD 원문에 추가분을 끼워 넣어 만들었다. ERD 부분은 원문 그대로다.
- `ai/pyproject.toml`·`uv.lock`: `psycopg[binary]>=3.3.6` 추가(새 의존성), pytest 마커 `db` 등록.
- `ai/src/oinkoink_ai/store/db.py`: `open_connection`(`core/config.py`의 `POSTGRES_*`, `search_path=housing`).
- `ai/src/oinkoink_ai/store/rows.py`: `ExtractionResult` ↔ 테이블별 행(`build_result_rows`, `build_extraction_result`). DB 없이 도는 순수 함수다.
  - 컬럼 칸과 payload 칸 나누기, supporting_objects_json 만들기, evidence_link 행 만들기
  - 이름 대응: `same_type_product_keys` → `same_type_supply_keys`, `condition` → `condition_json` 등
- `ai/src/oinkoink_ai/store/notice_store.py`:
  - `save_notice_revision(conn, result, *, publish=True)`(차수는 `notice_version.rule_revision`): 공고·버전 찾기 또는 만들기 → `notice_revision` → 문서 → 조항(이미 있는 조항은 다시 넣지 않음) → 경로·모집단위 → 나머지 객체 → 근거 연결 → `activate_notice_revision`. 이 순서를 트랜잭션 1개로 한다. 실패하면 전체를 되돌리고, 이전 차수·버전은 그대로 둔다.
  - 객체 사이 참조는 차수 안에서 `source id → 내부 id` 표로 바꾼다.
  - `get_extraction_result(conn, notice_version_id, rule_revision=None)`: 되읽기(열린 질문 6).
- `ai/src/oinkoink_ai/store/jobs.py`(G5): `create_batch_job`(ai-api용, 같은 slot이면 기존 행), `start_next_batch_job`(`FOR UPDATE SKIP LOCKED`), `finish_batch_job`.
- `ai/src/oinkoink_ai/store/collect_store.py`(G8): `append_collect_attempt`(네이밍 문서의 예시 이름). 279가 부른다.
- `ai/tests/store/test_rows.py`: 샘플 4개(222/278)로 행 만들기. payload에 컬럼 칸이 섞이지 않는지(ERD CHECK와 같은 규칙), 보조 객체 6종만 들어가는지 본다.
- `ai/tests/store/test_notice_store_db.py`: 실제 PostgreSQL 18에 통합 마이그레이션을 올리고 확인한다(열린 질문 2).
  - 제주 샘플 저장 → 공개
  - 같은 버전 새 차수 저장 → 이전 차수 행이 남음
  - 중간 실패 → 아무 행도 안 남음
  - 공개된 차수 수정 시도 → 트리거 거절
- `ai/src/oinkoink_ai/store/README.md`: 테이블 대응표, 적재 순서, 하지 않는 것.
- `docs/result/ai/S15P31A303-228-ai-schema-store.md`: 결과 문서. ERD에 반영할 변경분 목록(석호님 공유용)을 표로 둔다.

## 검증 — 단계 → 확인 방법

- 행 만들기 → `uv run pytest tests/store/test_rows.py`. 샘플 4개 모두 통과하고, payload 중복 칸이 0이어야 한다.
- DB 적재 → 로컬 Docker `postgres:18.6`에 통합 마이그레이션을 적용한 뒤 `uv run pytest -m db`.
  - 제주 샘플 1건: 행 수가 객체 수와 같다
  - 공개 뒤 `notice_version.rule_revision = 0`
  - 차수 1 적재 뒤 두 차수 행이 모두 남는다
  - 실패 주입 시 롤백된다
- DDL → 세 가지로 확인한다.
  - `psql -1`(트랜잭션 1개) 적용
  - 기능 시나리오 SQL(수집 → 차수 공개 → 재추출 → 실패 차수 → 정정 → 정정 요약 → 배치 → 수집시도 → 회원 준비사항 뷰)과 거절돼야 하는 문장
  - backend `./gradlew test`(`FlywayMigrationTest`가 Testcontainers에 Flyway로 적용. CI `be-test`와 같다)
- 전체 → `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`
- GMS·Upstage 호출 없음. 실제 S3 쓰기 없음.

## 하지 않을 것

- 배치 실행(worker 진입점, 작업 테이블 처리 흐름, P6b, 지시 개정) → 229
- 판정 엔진 입력(NoticeBundle) 만들기 → 276(지영). 228은 `get_extraction_result`까지만 둔다(열린 질문 6)
- 수집기 코드(목록·상세·첨부 받기, S3 raw/ 저장, 정정 감지) → S15P31A303-279. 228은 그 결과를 넣을 테이블(G1·G8)까지만
- DB 역할·사용자·비밀번호 만들기, GRANT → 인프라(가은, 158). ERD 10절 역할 구분(마이그레이션 / 앱 / 적재 = ai-worker / 조회 = ai-api)만 결과 문서에 적는다
- 회원 쪽 테이블·트리거 수정(문서 대조 D1은 BE·기획이 정한다). 예외: 준비사항 뷰의 절차 기한 계산은 G6 끝 날짜에 맞춰 고쳤다
- 정정 요약을 계산하는 코드(4.8). 테이블만 만든다

## 열린 질문

1. ~~DDL 파일 위치와 Flyway 순서~~ → **결정(10/30)**: 228 MR에 ERD + AI 추가분을 통합한 첫 마이그레이션 하나를 넣는다. 파일명은 55 규칙을 따른다. DB 변경이라 BE(석호·지영) 승인을 받고 머지한다.
2. ~~DB 테스트를 어디서 돌릴지~~ → **A안으로 구현(10/30)**: CI는 DB 없는 테스트만 돈다. DB 테스트는 `@pytest.mark.db`이고 `TEST_DATABASE_URL`이 없으면 건너뛴다. 이름이 `_test`로 끝나는 DB에만 붙는다. CI에 PostgreSQL을 더하는 B안은 필요해지면 별도로 한다.
3. ~~공고 버전·조항·문서의 빠진 칸(G1~G3)~~ → **A안으로 통합 DDL에 반영**: `payload_json` + 조회용 일반 컬럼(`collect_status`, `post_status`, `post_snapshot_hash`, `text_hash`, `clause_kind`).
4. ~~일정 기간(G6)~~ → **B안으로 통합 DDL에 반영**: `end_date_value`·`end_time_value`. 요구사항의 접수 상태 정렬·마감 후 30일 노출과 용어사전의 "시작·종료 기간"이 근거다. `relative_period`는 payload에 둔다.
5. ~~배치 작업 테이블 모양(G5)~~ → **228에서 DDL까지 넣음**: kind, slot_key(UNIQUE), status, requested·started·finished_at, summary_json, error. 상태와 시각 조합은 CHECK로 맞춘다. 트리거 API 모양은 석호님과 229에서 맞춘다.
6. ~~되읽기~~ → **추천안으로 구현(10/30)**: `store/notice_store.py`의 `get_extraction_result(conn, 버전, 차수)`. 네이밍 규칙상 `load` 대신 `get`(없으면 예외)이다. 276은 이걸 감싸 NoticeBundle을 만든다. 저장·되읽기 칸 대응이 `rows.py` 한 곳에 있다. **지영님 확인 필요.**
