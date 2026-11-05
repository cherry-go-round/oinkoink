# S15P31A303-446 — 컬럼 카탈로그를 -281 프로필 표에 맞추고 BE 칼럼 명단을 카탈로그 파일로 바꾸기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-446
- 브랜치: `feat/S15P31A303-446-catalog-profile-align`(develop `4c978d9`에서 만들고 push 전 `e61bdf1`로 rebase)
- 계획서: [S15P31A303-446-catalog-profile-align.md](../../plan/ai/S15P31A303-446-catalog-profile-align.md)
- 한 줄 요약:
  - 카탈로그의 2-4 7개를 -281 표와 같은 저장 위치·타입으로 바꿨다(`catalog_version` 1.0.1).
  - BE `ProfileCatalog`의 손으로 적은 114줄을 지웠다. 이제 서버가 켜질 때 카탈로그 파일에서 명단을 만들어 주입한다.
  - 교체 전후 명단 114개는 칸 전부 같다. DB 표·칼럼·API는 바뀌지 않았다.

## 2. 구조

계획서 결정(사용자 확인, 추천안대로):

| | 결정 |
| --- | --- |
| D1 | `ProfileCatalog`를 불변 객체로 바꾼다. infrastructure가 서버 시작 때 파일을 읽어 Spring 빈으로 등록하고, 쓰는 곳은 주입받는다 |
| D2 | 2-4 7개를 `ON_DEMAND`(필요할 때 받는 정보)로 옮긴다 |

### ai(카탈로그)

| 경로 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/catalog/column_catalog.json` | 2-4 7개: 분류 `ON_DEMAND`, 저장 `member_profile_extra.<key>`, 타입, `unconfirmed: [value]`, 노트. `catalog_version` 1.0.0 → 1.0.1 |
| `ai/src/oinkoink_ai/catalog/models.py` | `ValueType.DECIMAL` 추가. 분류 설명 고침 |
| `ai/src/oinkoink_ai/catalog/checks.py` | `ON_DEMAND`가 받는 절에 `2-4` 추가 |
| `ai/src/oinkoink_ai/catalog/README.md` | 「2-4 검토 후보」 절, 「버전 이력」, 고치는 순서에 BE 명단·마이그레이션 관계 |
| `ai/tests/catalog/test_column_catalog.py` | 버전 1.0.1, 표별 개수(extra 36·저장 안 함 68), 2-4 저장 위치·타입 테스트 추가 |
| `backend/src/main/resources/catalog/column-catalog.json` | export 명령으로 다시 만든 BE 복사본 |

2-4 7개의 타입(-281 마이그레이션과 같음):

| key | 카탈로그 | BE `ProfileValueType` | DB |
| --- | --- | --- | --- |
| `rent_to_income_ratio` | `DECIMAL` | `DECIMAL` | `numeric(9,4)` |
| `dependent_siblings` | `INT`(인원) | `INTEGER` | `integer` |
| `household_income_recognized_amount` | `LONG`(원) | `LONG` | `bigint` |
| `income_work_period` | `INT`(개월) | `INTEGER` | `integer` |
| `parents_family_status` | `ENUM`(선택지는 -447) | `TEXT` | `varchar(128)` |
| `is_private_rental_lessee` | `BOOL` | `BOOLEAN` | `boolean` |
| `household_real_estate_value` | `LONG`(원) | `LONG` | `bigint` |

### BE(member 모듈)

| 경로 | 바뀐 것 |
| --- | --- |
| `domain/profile/ProfileCatalog.java` | 정적 유틸 → 불변 객체. 생성자는 항목 목록과 인원 칼럼을 받고 key가 겹치면 거부한다. 메서드 이름은 그대로, `COUNT_COLUMNS` 상수 → `getCountColumns()`. 손으로 적은 114줄과 코드 상수(`RELATIONS`·`WELFARE_QUALIFICATIONS`·`DISABLED_RELATIONS`)는 지웠다. `ONBOARDING_STEPS`는 화면 단계 수라 상수로 남겼다 |
| `infrastructure/catalog/ColumnCatalogFileReader.java`(새) | classpath `catalog/column-catalog.json`을 읽어 `ProfileCatalog`를 만든다 |
| `infrastructure/catalog/package-info.java`(새) | `@NullMarked` |
| `infrastructure/config/ProfileCatalogConfig.java`(새) | `@Bean ProfileCatalog`. 서버 시작 때 한 번 읽는다 |
| `domain/profile/OnboardingProfile.java` | `of(catalog, stored, children)`. 명단을 들고 다니며 검사·후속 상태·입력일 계산에 쓴다. 후속 규칙 `FOLLOW_UPS`는 그대로 |
| `application/OnboardingService.java`·`ProfileQueryService.java`·`ProfileAnswerInputs.java`, `infrastructure/persistence/MemberProfileRepository.java` | 정적 호출 → 주입받은 명단 |
| `domain/profile/ProfileField.java`·`ProfileSection.java`, `infrastructure/config/package-info.java`, `domain/README.md` | 설명 고침(인원 칼럼 링크, EXTRA에 2-4, 명단을 파일에서 만든다는 설명) |
| 테스트 `OnboardingProfileTest`·`MemberProfileMigrationTest` | 파일에서 만든 명단·주입받은 명단을 쓴다 |
| 테스트 `ColumnCatalogFileReaderTest`(새) | 아래 「검증 결과」 |

계획서와 다른 점(계획서도 고침):

- `@Bean` 등록을 읽기 클래스에 두지 않고 `infrastructure/config/ProfileCatalogConfig`로 나눴다. 백엔드 AGENTS 「특정 업무의 설정은 `infrastructure/config/`」를 따랐다.
- 교체 전후 비교를 「임시 테스트로 두 명단을 떠서 파일 비교」로 했다. 결과는 아래 「검증 결과」에 있다.
- 읽기 검사에 「SQL 칼럼 이름으로 쓸 수 없는 이름(소문자·숫자·밑줄 밖) 거부」를 더했다. 저장소가 key를 SQL에 그대로 넣기 때문이다.

## 3. 코드

### 파일 → 명단 변환

`ColumnCatalogFileReader`는 저장 위치가 본인 표(`member_profile_basic`·`_extra`·`_checklist`)인 칼럼만 쓴다. 자녀·세대원·공고 전용·저장 안 함 칼럼은 건너뛴다.

| `ProfileField` 칸 | 카탈로그에서 |
| --- | --- |
| `section` | `storage.table` |
| `type` | DATE→DATE, BOOL→BOOLEAN, LONG→LONG, INT→INTEGER, DECIMAL→DECIMAL, STRING·ENUM→TEXT, ENUM_LIST→CODES, MAP→COUNTS |
| `step` | 절 `n/8`이면 n, 그 밖은 0 |
| `skippable` | `skip`이 `NOT_ALLOWED`일 때만 false. 2절처럼 없으면 true(교체 전 `later()`와 같음) |
| `codes` | ENUM_LIST의 `options`. 없으면 빈 목록(교체 전처럼 검사하지 않음) |
| `hasAsOf` | `as_of_date` |
| 인원 칼럼 | MAP 칼럼의 `storage.map_columns`(순서 유지) |

서버 시작에서 멈추는 경우(`IllegalStateException`):

- JSON 모양이 깨짐
- 모르는 타입
- 저장 칼럼 이름 ≠ key
- 인원 MAP 칼럼에 `map_columns`가 없거나 MAP 칼럼이 둘 이상
- key 중복
- key·인원 칼럼 이름이 `[a-z][a-z0-9_]*`가 아님

### 왜 이렇게 했나

- **파일 읽기를 infrastructure에 둔 이유:** 백엔드 AGENTS는 JSON 변환·파일 접근을 infrastructure에 두라고 한다. domain의 `ProfileCatalog`는 명단을 들고 찾기만 한다. 판정 모듈의 `DevProfileStore`도 같은 방식(`ClassPathResource` + `JsonMapper`)으로 classpath JSON을 읽는다.
- **정적 → 주입으로 바꾼 이유:** 정적 초기화에서 파일을 읽으면 domain이 파일을 다뤄야 한다. 정적 보관함에 넣는 방법은 초기화 순서와 테스트 사이 간섭 문제가 생긴다.
- **읽는 칸만 둔 이유:** 파일 DTO에는 명단에 쓰는 칸(`key`·`section`·`skip`·`value`·`storage`·`as_of_date`)만 두고 모르는 칸은 무시한다. 노출 조건·질문 문구 같은 칸은 -309에서 필요할 때 더한다.
- **JsonMapper를 모듈 안에서 만든 이유:** 판정 모듈의 `JudgmentJsonMapper`는 판정 API 계약 전용이고, 다른 모듈 infrastructure에 기대면 안 된다. 같은 설정(snake_case, 모르는 칸 무시)으로 이 클래스 안에 둔다.
- **`OnboardingProfile`이 명단을 들고 다니는 이유:** 단계 검사·허용 코드·인원 칼럼·입력일 계산에 명단이 필요하다. `of`로 받고 `applyStep`이 만드는 새 객체에도 넘긴다. 그래서 `normalize`·`normalizeValue`·`normalizeCounts`·`checkCounts`를 인스턴스 메서드로 바꿨다.

### 가독성 검토

검사 결과와 별도로 선언·생성·사용 흐름을 함께 읽었다.

- **나아진 점:**
  - 명단이 어디서 오는지 한 곳(`ProfileCatalogConfig` → `ColumnCatalogFileReader`)에서 보인다.
  - 손으로 적던 `onboarding()`·`amount()`·`later()` 위치 인자 묶음(`Object...` 키·타입 쌍)이 없어졌다. 칸의 뜻은 읽기 클래스 Javadoc의 변환 표 하나에 모였다.
  - 쓰는 곳은 메서드 이름이 그대로다(`findFields`·`findOnboardingFields`·`findField`·`getField`). 바뀐 것은 `ProfileCatalog.` → `catalog.`과 생성자 인자뿐이다.
- **늘어난 비용:**
  - 서비스 둘·저장소의 생성자 인자가 하나씩 늘었다.
  - `OnboardingProfile`이 필드 하나(`catalog`)를 더 들고 다닌다.
  - 새 파일 3개(읽기 클래스·설정·`package-info`)가 생겼다.
- **남은 한계:**
  - 온보딩 단계 수 8과 단계 이름(`ProfileQueryService.CATEGORIES`)은 여전히 코드에 있다. 카탈로그 절 `n/8`과 맞는지는 `ColumnCatalogFileReaderTest`의 단계별 개수로만 확인한다.
  - 후속 규칙 `FOLLOW_UPS`는 카탈로그 `shown_when`과 따로 적혀 있다(교체는 -309).
  - 도메인 테스트 `OnboardingProfileTest`가 실제 명단을 쓰려고 infrastructure의 `ColumnCatalogFileReader`를 부른다. 서버와 같은 명단으로 검사하려는 선택이고, main 코드의 계층 규칙은 지킨다.
  - 전체 목록 `findFields()`의 순서가 카탈로그 파일 순서를 따르게 됐다. 2-2 체크리스트가 2-1과 2-3 사이에 온다. 표별 순서는 그대로이고, 전체 목록을 쓰는 곳은 `MemberProfileMigrationTest` 한 곳(순서 무관)이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .`(ai) | 성공 |
| `uv run ruff format --check .`(ai) | 성공(182 files already formatted) |
| `uv run python -m compileall -q src`(ai) | 성공 |
| `uv run pytest -q`(ai) | 1054 passed, 38 skipped. 카탈로그 테스트 17개 포함(표별 개수 extra 36·저장 안 함 68, 2-4 저장 위치·타입, BE 복사본 일치) |
| `.\gradlew.bat build`(BE, Docker Desktop 켬) | BUILD SUCCESSFUL. checkstyle·NullAway 컴파일·테스트 493개 중 실패 0·건너뜀 0 |
| ↳ `ColumnCatalogFileReaderTest` | 5개 통과: 114개·표별 29·36·49, 단계별 8·3·5·1·2·4·2·4, 넘어가기(NOT_ALLOWED·PER_FIELD·2절), CODES 허용 코드·입력일 4개·인원 칼럼 4개, 2-4 타입, 깨진 파일 거부 6종 |
| ↳ `MemberProfileMigrationTest` | 6개 통과: 명단의 모든 칼럼이 실제 DB 표에 있고, 표의 모든 상태 칼럼이 명단에 있다 |
| ↳ `OnboardingProfileTest`·`OnboardingIntegrationTest` | 16개·4개 통과(온보딩 저장·후속 상태·완료·프로필 조회 동작 그대로) |
| rebase 뒤(develop `e61bdf1`) ai `ruff check`·`ruff format --check`·`compileall`·`pytest -q` | 모두 성공. 1062 passed, 38 skipped(develop에서 판정 테스트가 늘었다) |
| rebase 뒤 `./gradlew build`(BE, Docker Desktop 켬) | BUILD SUCCESSFUL. 테스트 493개 중 실패 0·건너뜀 0 |
| 교체 전후 명단 비교(임시 테스트, 지움) | 교체 전 손으로 적은 명단과 교체 뒤 파일에서 만든 명단을 `ProfileField` 한 줄씩(key·표·타입·단계·넘어가기·허용 코드·입력일) 떠서 비교. **114개 모두 같음**, 인원 칼럼 4개 같음, 표별(BASIC 29·EXTRA 36·CHECKLIST 49) 순서 같음. 다른 점은 전체 목록에서 EXTRA의 2-3·2-4 12개가 CHECKLIST 뒤로 간 순서뿐 |

- 생략·실행 불가 항목과 이유: 없음. 개발 서버에 띄워 보는 확인은 하지 않았다(테스트가 Spring 컨텍스트 시작·실제 DB로 같은 경로를 탄다).
- 최신 기준 브랜치 반영 여부: 11/05 push 직전 `git fetch` 기준 develop `e61bdf1`로 rebase했다. 새로 들어온 커밋은 -330(FE 온보딩 5~8단계), -448(판정 엔진 0.4.1), -449(공고 목록 테스트 시간대)다. 이 브랜치와 겹치는 파일이 없고, FE·판정 코드가 2-4 key나 카탈로그 파일을 쓰지 않아 충돌 없이 끝났다. rebase 뒤 검사는 위 표의 「rebase 뒤」 줄이다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 리뷰(BE 변경은 가은님 포함)와 develop Merge.
- 남은 작업·위험:
  - 2-4 7개는 노션 확정본에서 아직 「후보」다. 카탈로그 작성자에게 보낼 질문(-413 결과 문서 5절)에 「2-4를 필요할 때 받는 정보로 확정해도 되는지」를 더해 함께 확인한다.
  - `parents_family_status` 등 코드 칼럼 16개의 선택지·DB 허용 값 CHECK는 S15P31A303-447.
  - 온보딩 후속 규칙을 카탈로그 노출 조건으로 바꾸는 일과 추가 정보·체크리스트 저장은 S15P31A303-309(본문에 적음).
  - 이제 카탈로그에서 본인 표 칼럼을 더하거나 바꾸면 BE 명단도 바로 바뀐다. 같은 MR에서 마이그레이션을 맞추지 않으면 `MemberProfileMigrationTest`가 실패한다(ai `catalog/README.md` 「고치는 순서」 5에 적음).
  - Jira -392·-309 본문의 2-4 처리를 11/05에 맞췄다.
- 전달 상태: 사용자 승인 후 커밋 3개(카탈로그 2-4 feat, BE 명단 주입 refactor, 계획서·결과 문서 docs)를 만들고 develop `e61bdf1` 위로 rebase했다. 사용자 요청으로 push해 develop 대상 MR을 만든다. member 모듈 코드라 가은님 리뷰 뒤 사람이 머지한다.
