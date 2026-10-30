# S15P31A303-276 — 판정 엔진 DB 로더 구현

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-276
- 브랜치: `feat/S15P31A303-276-judgment-db-loader`
- 계획서: [S15P31A303-276-judgment-db-loader.md](../../plan/ai/S15P31A303-276-judgment-db-loader.md)
- 한 줄 요약: 판정 API가 샘플 JSON 대신 housing DB에 저장된 공고 규칙으로 판정한다. 로더는 요청받은 공고 버전의 공개된 현재 차수와 매핑표 `judgment_enabled`를 읽어 `NoticeBundle`을 만든다. `ai_api` 계정에 공고 테이블 17개와 `supply_type_mapping` SELECT 권한을 줬다. 엔진은 고치지 않았다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/store/bundle_store.py` (새) | `find_notice_bundle(conn, notice_version_id) -> NoticeBundle \| None`. 읽기만 한다 |
| `ai/src/oinkoink_ai/api/bundles.py` | 번들 출처를 `BundleSource`(요청 하나 동안 쓸 찾기 함수를 여는 컨텍스트 매니저)로 바꿨다. 기본은 DB(`open_db_bundle_finder`), `JUDGMENT_SAMPLE_DIR`를 정하면 샘플. 의존성 이름 `get_bundle_finder` → `get_bundle_source` |
| `ai/src/oinkoink_ai/api/judgments.py` | 계산 스레드 안에서 출처를 열고 닫는다(`_open_finder`). 열지 못하면 요청의 공고마다 ERROR |
| `backend/.../db/migration/V202610301254__grant_ai_api_notice_select.sql` (새) | `ai_api`에 공고 테이블 17개 + `supply_type_mapping` SELECT |
| `backend/.../support/DbRolePermissionTest.java` | `ai_api` 기대 권한을 새 표대로 |
| `backend/.../db/migration/README.md` | 「계정과 권한」 표의 `ai_api` 칸 |
| `ai/tests/conftest.py` | DB 픽스처 `database_url`·`conn`을 `tests/store/test_notice_store_db.py`에서 옮겼다(store·api가 함께 쓴다) |
| `ai/tests/store/test_bundle_store_db.py` (새, `-m db`) | 로더 단위 |
| `ai/tests/api/test_judgments_db.py` (새, `-m db`) | 완료 기준 ①·②, 묶음 100건 시간 |
| `ai/tests/api/test_judgments.py` | 새 의존성 이름. "샘플 폴더 없음 → NOT_READY"를 "DB 연결 실패 → 공고마다 ERROR"로 바꿨다 |
| `ai/.env.example`, `ai/src/oinkoink_ai/api/README.md`, `ai/src/oinkoink_ai/store/README.md` | 기본 출처가 DB라는 점, 새 파일·테스트 |

## 3. 코드

**로더(`find_notice_bundle`)**

- 첫 조회 하나로 `notice_version` + `notice` + `supply_type_mapping` + 현재 차수의 `notice_revision`을 읽는다. 없는 버전이면 `None` → 판정 API는 NOT_READY(-273과 같다).
- `judgment_enabled`: 매핑표 값. 공고에 매핑이 아직 없으면(`supply_type_mapping_id` NULL) `false`. ERD 기본값과 같고, 매핑 컬럼 설명("NULL은 판정 개방 여부를 확인해야 한다")에 맞췄다.
- `has_published_revision`: `notice_version.rule_revision`(현재 공개 차수 포인터)이 가리키는 차수에 `published_at`이 있는지. 포인터는 `activate_notice_revision`만 바꾸고 공개할 때 `published_at`도 채워서 사실상 같은 값이지만, 티켓이 적은 기준(ERD `published_at`)을 그대로 읽는다.
- 요청받은 버전만 본다(계획서 Q1 A). 새 버전 처리 중이어도 이전 버전으로 바꿔 판정하지 않는다. 바꾸면 응답의 `notice_version_id`·`rule_revision`이 Java가 DB에서 읽은 값과 달라져 재사용 키·판정 기록이 어긋난다.
- 차수는 현재 공개 차수만 읽는다(D32·M18).
- 판정 미지원이거나 미공개면 규칙을 읽지 않는다. 0단계 걸러내기가 플래그만으로 먼저 답하기 때문이다. 이때 `NoticeHead.rule_revision`은 쓰이지 않아 0을 넣었다(공개 차수가 없으면 차수 값이 없다).
- 경로 id는 공개 차수의 `housing_application_category`에서 넣은 순서(내부 id)로 읽는다. 모르는 스키마 버전 공고도 경로마다 NEEDS_REVIEW를 내야 해서(D17) 규칙보다 먼저 읽는다.
- 아는 스키마 버전이면 -228의 `get_extraction_result(conn, id, rule_revision)`로 추출 결과 전체를 되읽는다. 되읽기가 원본과 같다는 것은 -228 테스트가 이미 본다.

**연결 수명(계획서 Q3)**

- 요청 하나에 연결 1개. 상세 1건이든 묶음 100건이든 같은 연결·같은 트랜잭션으로 읽어서, 묶음 안 공고들이 같은 시점의 DB를 본다.
- 연결은 라우트의 계산 스레드 안에서 열고 닫는다. 시간 상한으로 504를 먼저 보내도 아직 읽는 연결을 다른 쪽이 닫지 않는다(FastAPI `yield` 의존성은 응답 뒤 정리돼 이 순서를 보장하지 못해서 쓰지 않았다).
- 연결을 열지 못하면(비밀번호 없음·접속 실패) 요청 전체를 500으로 내지 않고, -249대로 공고마다 ERROR를 낸다. 로그에는 예외 클래스 이름만 남긴다.

**권한**

- `ai_api`는 회원 테이블을 계속 못 읽는다. 판정에 쓰는 사람 정보는 Java가 요청에 담아 보낸다.
- 공고 테이블은 역할 마이그레이션 주석대로 17개 전부를 줬다(계획서 Q2). 로더가 실제로 읽지 않는 것은 `collect_attempt` 하나다.
- 머지된 `V202610301100__create_db_roles.sql`은 고치지 않고 새 파일로 더했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .` (`ai/`) | 통과 |
| `uv run ruff format --check .` | 통과(109 files) |
| `uv run python -m compileall -q src` | 통과 |
| `uv run pytest` (`TEST_DATABASE_URL` 없음, CI와 같음) | 385 passed, 26 skipped(`-m db`) |
| `TEST_DATABASE_URL=… uv run pytest` (로컬 Docker `postgres:18.6`, `oinkoink_test`) | 411 passed |
| 완료 기준 ① `test_judgments_db.py::test_db_bundle_judges_like_sample` | DB에 저장한 제주 청년매입(NV-M08-1)으로 예시 01·02 상세 요청이 JUDGED |
| 완료 기준 ② 같은 테스트 | 같은 요청을 샘플 출처와 DB 출처로 보낸 응답 JSON이 같다 |
| 묶음 100건 `test_batch_of_100_from_db_is_within_time_limit` | 100건 모두 JUDGED, 1.10초(서버 로그 elapsed_ms=1102). 시간 상한 3초 안 |
| `./gradlew test checkstyleMain checkstyleTest` (`backend/`) | BUILD SUCCESSFUL, 99 tests 실패 0(`DbRolePermissionTest` 5개, `FlywayMigrationTest` 포함) |

- 생략·실행 불가 항목과 이유:
  - 개발 서버에서 실제 판정 API를 부르는 확인은 하지 않았다. 개발 서버 DB에 제주 공고가 적재됐는지는 -229 진행에 달려 있고, 서버 배포는 이 티켓 범위 밖이다. 완료 기준 ①은 테스트 DB에 같은 공고를 저장해 확인했다.
  - 묶음 100건 측정은 같은 공고를 100번 읽은 값이다. 공고마다 규칙 수가 다르면 달라질 수 있다.
  - 라우트 DB 테스트는 테스트 트랜잭션 연결을 출처로 바꿔 끼워 본다(되돌려야 해서). 설정의 `POSTGRES_*`로 직접 연결을 여는 `open_db_bundle_finder`는 별도 테스트로 연결·`search_path`만 확인했다.
- 최신 기준 브랜치 반영 여부: 검사 뒤 `git fetch origin` 기준으로 `origin/develop`에 새 커밋이 없다(30e5611).

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」(사람이 한다). 마이그레이션이 DB 권한을 바꾸므로 DB 담당(-158) 승인 후 머지한다.
- 남은 작업·위험:
  - 개발 서버의 ai-api는 `POSTGRES_USER=ai_api`로 붙어야 한다(`infra/db/README.md`는 이미 그렇게 적혀 있다). 이 마이그레이션이 배포되기 전에는 권한이 없어 공고마다 ERROR가 난다.
  - "새 버전 처리 중이면 이전 공개 버전을 보여 줄지"는 Java가 보낼 버전 id를 고르는 쪽에서 정해야 한다. AI↔BE 연동 '아직 정할 것'에 "로더는 요청받은 버전만 판정, 공개 차수가 없으면 NOT_READY"로 적어야 한다(이 저장소 밖 문서라 반영하지 않았다).
  - 01 목록에서 "지원 가능만 보기"를 하면 후보 공고 전부를 먼저 판정해야 해서 묶음 100건을 넘을 수 있다. 접수 기간처럼 판정 없이 거를 수 있는 조건은 Java가 먼저 거르는 쪽이 낫다(-170에 넘길 이야기).
  - -280에서 넘어온 일(FE -197과 응답 칸 맞추기, `X-User-Id`·`DevProfileStore`·`JudgmentTargetReader` 교체, -170·-247의 `findNoticeJudgmentSummaries` 연결)은 다른 티켓이다.
- 전달 상태: 미커밋·미push·MR 없음.
