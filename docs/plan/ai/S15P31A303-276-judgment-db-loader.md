# S15P31A303-276 — 판정 엔진 DB 로더 구현

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-276
- 브랜치: `feat/S15P31A303-276-judgment-db-loader` (`origin/develop` 30e5611, -280 머지 뒤에서 땄다)
- 완료 기준:
  - [ ] DB에 저장된 제주 청년매입 1건으로 판정 API가 JUDGED 응답
  - [ ] 로더 결과가 같은 공고 샘플 JSON과 같은 판정을 낸다(테스트)
  - [ ] 리뷰와 develop Merge (사람이 한다)

## 왜 필요한가

판정 API(-273)는 지금 샘플 JSON(`JUDGMENT_SAMPLE_DIR`)으로 `NoticeBundle`을 만든다. Java(-236·-280)는 DB의 `rule_revision`·`schema_version`·`judgment_enabled`로 재사용 키를 만들어서, 두 값이 어긋나면 재사용을 못 하거나 기록 저장이 FK로 실패한다. 판정 API가 -228이 저장한 DB 행을 읽게 하면 둘이 같은 값을 본다.

선행 -228(저장·되읽기 `get_extraction_result`)은 머지돼 있다. 로더는 그 되읽기를 그대로 쓰고, 그 앞에 버전과 상관없이 읽는 머리 정보·판정 개방·공개 여부 조회만 더한다. 엔진은 고치지 않는다.

## 할 일 — 파일 단위

**DB 권한 (backend, DB 담당 승인 필요)**

- `backend/src/main/resources/db/migration/V<작성 시각>__grant_ai_api_notice_select.sql` (새 파일): `ai_api`에 공고 테이블 17개 전부(역할 마이그레이션 주석대로, Q2)와 `supply_type_mapping` SELECT를 준다. 머지된 `V202610301100__create_db_roles.sql`은 고치지 않는다.
- `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java`: `ai_api` 기대 권한을 새 표대로 바꾼다.
- `backend/src/main/resources/db/migration/README.md`: 「계정과 권한」 표의 `ai_api` 칸을 갱신한다.

**로더 (`ai/src/oinkoink_ai/store/`)**

- `bundle_store.py` (새 파일): `find_notice_bundle(conn, notice_version_id) -> NoticeBundle | None`. 읽기만 한다.
  1. `notice_version` + `notice` + `supply_type_mapping`을 한 번에 읽는다. 없으면 `None`(판정 API는 NOT_READY).
  2. `judgment_enabled`: 매핑 행의 값. `notice.supply_type_mapping_id`가 NULL이면 `false`(ERD 기본값과 같다).
  3. `has_published_revision`: `notice_version.rule_revision`(현재 공개 차수 포인터)이 있고 그 차수의 `published_at`이 있으면 `true`. 지난 차수는 읽지 않는다(-270 D32·M18).
  4. 공개 차수가 있으면 `NoticeHead`를 만든다(경로 id는 `housing_application_category`에서 그 차수의 행을 넣은 순서로).
  5. `schema_version == SCHEMA_VERSION`이면 `get_extraction_result(conn, id, rule_revision)`로 `extraction`을 채운다. 모르는 버전이면 비워 두고 0단계 걸러내기(D17)가 답한다.
  - 판정 미지원·미공개면 규칙을 읽지 않는다(걸러내기가 먼저 답하므로 불필요한 조회를 하지 않는다).
- `README.md`: 파일 표에 `bundle_store.py`를 더하고 「두지 않는 것」의 "DB 로더(276)" 문구를 고친다.

**API (`ai/src/oinkoink_ai/api/`)**

- `bundles.py`: 번들 출처를 "요청 하나 동안 쓰는 찾기 함수"를 여는 컨텍스트 매니저로 바꾼다(Q3).
  - `JUDGMENT_SAMPLE_DIR`가 있으면 지금처럼 샘플 저장소, 없으면 DB(`open_connection`으로 요청당 연결 1개).
  - 모듈 머리말의 "-276 전까지" 문구를 정리한다.
- `judgments.py`: `compute` 안(계산 스레드)에서 출처를 열고 닫는다. 시간 상한으로 504를 먼저 보내도 연결은 계산 스레드가 끝날 때 닫힌다. 그 밖의 라우트 동작·로그는 그대로다.

**설정·문서**

- `ai/.env.example`, `ai/src/oinkoink_ai/api/README.md`: 판정 API가 기본으로 DB를 읽고, 샘플 폴더는 로컬 확인·테스트용이라는 점. `POSTGRES_USER`는 ai-api에서 `ai_api` 계정.

**테스트 (`ai/tests/`)**

- `store/test_bundle_store_db.py` (새 파일, `-m db`): 기존 `test_notice_store_db.py`의 DB 준비 방식(마이그레이션 적용·트랜잭션 되돌리기)을 공유한다. 공용 픽스처는 `tests/conftest.py`로 옮긴다(store·api가 함께 쓴다).
  - 없는 버전 → `None`
  - 매핑 없음·`judgment_enabled=false` → `judgment_enabled=false`
  - 저장만 하고 공개하지 않은 차수(FAILED 또는 `publish=False`) → `has_published_revision=false`
  - 재추출로 차수 1을 공개 → 차수 1을 읽는다
- `api/test_judgments_db.py` (새 파일, `-m db`): 제주 청년매입 샘플을 DB에 저장하고(매핑 행 `judgment_enabled=true`를 테스트에서 넣는다) DB 출처로 판정 API를 부른다.
  - 완료 기준 ①: `fixtures/judgment_api/01·02` 요청이 JUDGED
  - 완료 기준 ②: 같은 요청을 샘플 출처와 DB 출처로 각각 보내 응답이 같다(`judged` 전체 비교)
  - 묶음 100건 소요 시간을 재서 결과 문서에 적는다(DB 읽기 포함, 시간 상한 3초 안인지)
- `api/test_judgments.py`: "샘플 폴더가 없으면 NOT_READY" 테스트를 새 동작(DB 출처)에 맞게 고친다. DB 없이 도는 기존 테스트는 샘플 출처를 그대로 쓴다.

## 검증 — 단계 → 확인 방법

- 최신 반영 → `git fetch origin`, `git rebase origin/develop`
- AI 로컬 검사 → `ai/`에서 `uv run ruff check`, `uv run ruff format --check`, `uv run pytest` (실제 명령은 `pyproject.toml`·CI 설정에서 다시 확인한다)
- DB 테스트 → 로컬 Docker PostgreSQL(`test_notice_store_db.py` 머리말 방법)로 `TEST_DATABASE_URL=… uv run pytest -m db`
- 권한 → backend `DbRolePermissionTest` 실행(backend의 실제 테스트 명령은 gradle wrapper에서 확인)
- 완료 기준 ①·② → `api/test_judgments_db.py` 통과로 확인. 개발 서버 DB에 실제 제주 공고가 들어 있는지는 -229 진행에 달려 있어, 서버에서 직접 부르는 확인은 할 수 있으면 하고 못 하면 결과 문서에 이유를 적는다

## 하지 않을 것

- 판정 엔진(`judgment/`)·스키마 모델 변경
- 지난 규칙 차수로 다시 계산(D32·M18). 요청에 차수 칸을 더하지 않는다
- 번들 캐시. 공개 차수는 바뀌지 않아 캐시할 수 있지만, 묶음 100건 측정이 시간 상한 안이면 넣지 않는다(넘으면 계획을 고쳐 다시 확인받는다)
- 연결 풀(`psycopg_pool`) 등 의존성 추가
- 280에서 넘어온 일: FE(-197)와 `tracks[].view`·`unitCountLabel`·`previousBasisLabel` 맞추기, `X-User-Id`·`DevProfileStore`·`JudgmentTargetReader` 교체, 01 목록(-170)·Home(-247)의 `findNoticeJudgmentSummaries` 연결. 모두 다른 티켓이다
- 공급 유형 매핑 행 만들기(운영 설정, -228 규칙과 같다). 테스트에서만 넣는다
- 의존 역인덱스(`dependency_index`). 이번 로더에는 필요 없다

## 열린 질문

- ~~Q1. 판정에 쓸 버전 고르기~~ → **A로 결정(10/30)**: 로더는 요청받은 버전만 본다. 공개 차수가 없으면 NOT_READY. 이전 공개 버전을 보여 줄지는 어떤 버전 id를 보낼지 고르는 Java·화면 쪽 일로 두고, AI↔BE 연동 '아직 정할 것'에 이렇게 적는다. 이유: 로더가 다른 버전으로 바꿔 판정하면 응답의 `notice_version_id`·`rule_revision`이 Java가 DB에서 읽은 값과 달라 재사용 키와 판정 기록 FK가 어긋난다.
- ~~Q2. `ai_api` 권한 범위~~ → **공고 테이블 17개 전부 + `supply_type_mapping` SELECT로 결정(10/30)**. 역할 마이그레이션 주석과 같다. DB 변경이라 DB 담당(-158) 승인 후 머지한다.
- ~~Q3. 연결 수명~~ → **추천안으로 결정(10/30)**: 요청 하나에 연결 1개를 계산 스레드 안에서 열고 닫는다. 상세·묶음 둘 다 같은 방식이다. 묶음 100건도 연결 1개다. 공고마다 연결을 여는 방식은 묶음 시간 상한을 넘을 수 있고, FastAPI `yield` 의존성은 504 뒤에도 도는 계산 스레드보다 먼저 연결을 닫을 수 있어 고르지 않았다.
