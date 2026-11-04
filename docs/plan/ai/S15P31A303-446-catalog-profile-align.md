# S15P31A303-446 — 컬럼 카탈로그를 -281 프로필 표에 맞추고 BE 칼럼 명단을 카탈로그 파일로 바꾸기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-446
- 브랜치: `feat/S15P31A303-446-catalog-profile-align`(develop `4c978d9`, -413 머지 뒤)
- 크기: 큼(BE member 모듈 구조 변경 + 공통 계약 파일)
- 완료 기준:
  - [ ] 2-4 7개가 -281 표와 같은 저장 위치·타입으로 카탈로그에 있고, 표별 개수 테스트(extra 36·저장 안 함 68)가 통과한다
  - [ ] BE 복사본이 원본과 같다(테스트)
  - [ ] Java `ProfileCatalog`가 카탈로그 파일을 읽고, 교체 전후 명단 114개가 같다. 기존 온보딩·프로필·마이그레이션 테스트가 통과한다
  - [ ] -392·-309 본문의 2-4 처리가 맞춰진다
  - [ ] 리뷰(BE 변경은 가은님 포함)와 develop Merge

## 왜 필요한가

- -281(develop `3278a1a`)이 B1 프로필 표를 만들면서 BE 칼럼 명단을 Java `ProfileCatalog`에 손으로 114개 적었다.
  - 주석에 「-413 파일이 생기면 그 파일로 바꾼다」고 적혀 있다.
- -413은 같은 명단을 카탈로그 JSON(200개)으로 만들었다. 같은 정보가 두 곳에 있으니 한쪽만 고치면 어긋난다.
  - 예: 카탈로그에 칼럼을 더했는데 Java에 안 넣으면, 엔진은 그 값을 기다리는데 BE는 저장하지 못한다.
- 대조 결과 114개 이름·타입·넘어가기 여부는 같다. 2-4 7개만 다르다.
  - -281은 확정으로 보고 `member_profile_extra`에 저장한다.
  - 카탈로그는 「검토 후보, 저장 안 함」이다.
- 11/04 결정(지영): 대조 테스트만 두는 대신, Java 명단이 카탈로그 파일을 읽어 만들어지게 지금 바꾼다.
  - DB 표·칼럼은 바뀌지 않는다.
  - BE는 서버가 켜질 때 파일을 한 번 읽어 메모리에 둔다.

## 결정할 것 — 선택지와 추천

### D1. BE에서 카탈로그 파일을 읽는 구조

지금 `ProfileCatalog`는 정적(static) 명단이다. `ProfileCatalog.findField(...)`처럼 곳곳에서 바로 부른다.
- main: `OnboardingProfile` 10곳, `ProfileQueryService` 3곳, `MemberProfileRepository` 4곳, `ProfileAnswerInputs` 1곳
- 테스트: 2개 파일 7곳

| 방법 | 장점 | 단점 |
| --- | --- | --- |
| A. 정적 API를 두고, 정적 초기화에서 파일을 바로 읽는다 | 부르는 곳을 안 고친다 | domain 계층이 파일·JSON을 직접 다룬다. 백엔드 AGENTS 「JSON 변환·파일 접근은 infrastructure」에 어긋나고, 테스트에서 다른 명단을 넣을 수 없다 |
| **B. 인스턴스로 바꾸고, infrastructure가 서버 시작 때 읽어 Spring 빈으로 만든다 (추천)** | 계층 규칙에 맞는다(`DevProfileStore`가 `ClassPathResource` + `JsonMapper`로 읽는 방식과 같다). 테스트에서 작은 명단을 넣을 수 있다. 파일이 깨지면 서버 시작에서 바로 실패한다 | 정적 호출을 주입받은 객체 호출로 바꿔야 한다(위 25곳) |
| C. 정적 보관함에 서버 시작 때 넣는다 | 부르는 곳이 거의 그대로다 | 전역으로 바뀌는 값이 생긴다. 테스트끼리 영향을 주고 초기화 순서 문제가 생긴다 |

### D2. 2-4 7개의 분류

| 방법 | 판단 |
| --- | --- |
| **A. `ON_DEMAND`(필요할 때 받는 정보, 절 2-4)로 바꾼다 (추천)** | -281이 확정으로 보고 표를 만들었다. 저장만 하고 묻지 않는 칼럼은 쓸모가 없다. 노션 확정본은 아직 「후보」라서 README·결과 문서에 적고 작성자에게 확인한다 |
| B. `REVIEW_CANDIDATE`로 두고 저장 위치만 준다 | 노션과 같지만, 저장은 되는데 질문·엔진은 쓰지 않는 칼럼이 된다 |

### D3. MR

-413(MR !178)이 11/05 머지됐다(`4c978d9`). 이 티켓은 develop 기준 새 MR 하나로 낸다(결정 불필요).

## 할 일 — 파일 단위

### ai (카탈로그)

- `ai/src/oinkoink_ai/catalog/models.py`: `ValueType.DECIMAL`(`rent_to_income_ratio` numeric(9,4))을 더한다.
- `ai/src/oinkoink_ai/catalog/checks.py`: `ON_DEMAND` 절에 `2-4`를 더한다(D2=A).
- `ai/src/oinkoink_ai/catalog/column_catalog.json`: 2-4 7개를 아래처럼 바꾸고 `catalog_version`을 1.0.0 → 1.0.1로 올린다(속성 변경).
  - 분류 `ON_DEMAND`
  - 저장 위치 `member_profile_extra.<key>`
  - 대상: 이름 규칙
  - `unconfirmed: [value]`
  - 노트: 「노션은 후보, -281이 확정으로 저장」

  | key | 타입(-281 마이그레이션) |
  | --- | --- |
  | `rent_to_income_ratio` | DECIMAL |
  | `dependent_siblings` | INT(인원) |
  | `household_income_recognized_amount` | LONG(원) |
  | `income_work_period` | INT |
  | `parents_family_status` | ENUM(선택지는 -447) |
  | `is_private_rental_lessee` | BOOL |
  | `household_real_estate_value` | LONG(원) |
- `ai/src/oinkoink_ai/catalog/README.md`: 2-4 처리와 버전 이력.
- `ai/tests/catalog/test_column_catalog.py`: 표별 개수(extra 36·저장 안 함 68), 2-4 저장 위치·타입.
- `backend/src/main/resources/catalog/column-catalog.json`: `uv run python -m oinkoink_ai.catalog.export`로 다시 만든다.

### BE (member 모듈, D1=B)

- `domain/profile/ProfileCatalog.java`: 정적 유틸에서 **불변 객체**로 바꾼다.
  - 생성자는 `ProfileField` 목록과 관계별 인원 칼럼(`co_registered_counts`의 MAP 키 → 정수 칼럼)을 받는다.
  - 메서드 이름·반환 계약은 그대로 둔다: `findFields()`·`findFields(section)`·`findOnboardingFields(step)`·`findField(key)`·`getField(key)`, 인원 칼럼은 `getCountColumns()`.
  - `ONBOARDING_STEPS`(8)는 화면 단계 수라 상수로 둔다.
  - 손으로 적은 114줄과 `RELATIONS` 등 코드 상수는 지운다. 코드는 파일의 `options`에서 온다.
- `infrastructure/catalog/ColumnCatalogFileReader.java`(새 파일): `classpath:catalog/column-catalog.json`을 `JsonMapper`로 읽어 `ProfileCatalog`를 만든다.
  - 모르는 타입, 저장 칼럼 이름 ≠ key, key 중복, SQL 칼럼 이름으로 못 쓰는 이름(소문자·숫자·밑줄 밖)이 있으면 서버 시작에서 실패한다.
  - 변환 규칙: 아래 표.
- `infrastructure/config/ProfileCatalogConfig.java`(새 파일, 11/05 구현 때 추가): `@Configuration` + `@Bean`으로 위 읽기 결과를 등록한다. 백엔드 AGENTS 「특정 업무의 설정은 `infrastructure/config/`」를 따라 읽기 클래스와 나눴다.
- `domain/profile/OnboardingProfile.java`: `of(catalog, stored, children)`로 명단을 받아 쓴다.
  - 후속 규칙(`FOLLOW_UPS`) 코드는 그대로 둔다(-309에서 노출 조건으로 교체).
- `application/OnboardingService.java`·`ProfileQueryService.java`·`ProfileAnswerInputs.java`, `infrastructure/persistence/MemberProfileRepository.java`: 정적 호출을 주입받은 `ProfileCatalog`로 바꾼다.
- 테스트:
  - `OnboardingProfileTest`·`MemberProfileMigrationTest`: 주입받은 명단을 쓰게 고친다.
  - `ColumnCatalogFileReaderTest`(새 파일):
    - 114개
    - 표별 29·36·49
    - 온보딩 단계·넘어가기
    - CODES 3개의 허용 코드
    - 인원 칼럼 4개
    - 2-4 타입
- `backend/src/main/java/com/oinkoink/domain/README.md`: member 모듈 설명에 「`ProfileCatalog`는 카탈로그 파일에서 만든다」.

JSON → `ProfileField` 변환 규칙(지금 Java 명단과 같은 결과가 나오게 한다):

| `ProfileField` 칸 | 카탈로그에서 |
| --- | --- |
| 대상 칼럼 | `storage.table`이 `member_profile_basic`·`_extra`·`_checklist`인 것만(114개). 자녀·세대원·공고 전용은 뺀다 |
| `key` | `key` |
| `section` | 표 → `BASIC`·`EXTRA`·`CHECKLIST` |
| `type` | DATE→DATE, BOOL→BOOLEAN, LONG→LONG, INT→INTEGER, STRING·ENUM→TEXT, ENUM_LIST→CODES, MAP→COUNTS, DECIMAL→DECIMAL |
| `step` | 절 `n/8` → n, 그 밖 0 |
| `skippable` | `skip`이 ALLOWED·PER_FIELD면 true, NOT_ALLOWED면 false. 2절처럼 `skip`이 없으면 true(지금 `later()`와 같음) |
| `codes` | ENUM_LIST의 `options`, 없으면 빈 목록 |
| `hasAsOf` | `as_of_date` |

### 교체 전후가 같은지 확인하는 방법

1. 교체 전에 **임시 테스트**로 손으로 적은 명단(`ProfileField` 114개 + 인원 칼럼)을 한 줄씩 파일로 떠 둔다.
2. 교체 뒤 같은 임시 테스트로 파일에서 만든 명단을 떠서 두 파일을 비교한다(칸 전부·표별 순서). 결과는 결과 문서에 남기고 임시 테스트는 지운다.
3. 기존 온보딩·프로필·마이그레이션 테스트로 동작이 같은지 확인한다.

### Jira

- -392 분류표: 「검토 후보 7(2-4)」를 「필요할 때 받는 공통」으로 옮긴다.
- -309 질문 종류 표: 2-4 7개를 「추가 질문(공통)」에 넣는다.

## 검증 — 단계 → 확인 방법

- ai: `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest`. 카탈로그 개수와 복사본 일치 테스트를 포함한다.
- BE: `.\gradlew.bat build`(checkstyle·NullAway·전체 테스트)를 1회 실행한다.
  - **Docker Desktop이 켜져 있어야 한다.** 마이그레이션·온보딩 통합 테스트가 Testcontainers를 쓴다.
  - 지금 이 PC는 Docker가 꺼져 있다. 켜 주시면 로컬에서 돌리고, 못 켜면 그 테스트는 CI 결과로 확인하고 결과 문서에 적는다.
- 교체 전후 명단 → 위 1번 임시 테스트 결과(114개 동일).
- 온보딩 저장·조회 → 기존 `OnboardingIntegrationTest`·`OnboardingProfileTest`·`MemberProfileMigrationTest` 통과.
- 서버 시작 실패 → 깨진 JSON(모르는 타입)을 주면 읽기에서 예외가 나는지 단위 테스트로 확인한다.

## 하지 않을 것

- 코드 칼럼 16개 선택지·DB 허용 값 CHECK(S15P31A303-447)
- 온보딩 후속 규칙(`OnboardingProfile.FOLLOW_UPS`)을 카탈로그 노출 조건으로 바꾸기, 추가 정보·체크리스트 저장 API(-309)
- DB 표·칼럼·마이그레이션 변경
- 추출 지시 교체(-415), 엔진 입력 전환(-414)

## 열린 질문

1. D1·D2. 추천은 B(인스턴스 + infrastructure가 시작 때 읽기) / A(2-4를 `ON_DEMAND`로).
2. member 모듈은 가은님 코드라 MR에서 가은님 리뷰를 부탁한다. 시작 전에 미리 알릴지 정해 주세요.
3. BE 통합 테스트를 로컬에서 돌리려면 Docker Desktop을 켜야 한다.
