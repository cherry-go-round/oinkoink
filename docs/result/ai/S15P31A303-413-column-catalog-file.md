# S15P31A303-413 — 컬럼 카탈로그를 버전 붙은 데이터 파일로 옮기기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-413
- 브랜치: `feat/S15P31A303-413-column-catalog-file`
- 계획서: [S15P31A303-413-column-catalog-file.md](../../plan/ai/S15P31A303-413-column-catalog-file.md)
- 한 줄 요약:
  - 노션 「컬럼 카탈로그 상세 정리본」 확정본 200개를 `ai/src/oinkoink_ai/catalog/column_catalog.json` 하나로 옮겼다.
  - 이 파일을 읽고 검사하는 모듈, BE 복사본, `columns.py` 대응표를 만들었다.

## 2. 구조

| 경로 | 무엇 |
| --- | --- |
| `ai/src/oinkoink_ai/catalog/column_catalog.json` | 원본. `catalog_version` 1.0.0, 칼럼 200개 |
| `ai/src/oinkoink_ai/catalog/models.py` | 칸 모양(Pydantic). 모르는 칸 거절 |
| `ai/src/oinkoink_ai/catalog/checks.py` | `list_catalog_problems`: 칼럼 사이 참조·일관성 검사 |
| `ai/src/oinkoink_ai/catalog/__init__.py` | `get_column_catalog()`: 읽기 + 검사 + 캐시. 문제 있으면 `InvalidCatalogError` |
| `ai/src/oinkoink_ai/catalog/export.py` | BE 복사본 만들기(`uv run python -m oinkoink_ai.catalog.export`) |
| `ai/src/oinkoink_ai/catalog/README.md` | 속성 설명, 노출 조건·저장 위치·정보 대상·제안값 규칙, 고치는 순서·버전 규칙, `columns.py` → 카탈로그 대응표 |
| `backend/src/main/resources/catalog/column-catalog.json` | BE 복사본(맨 앞 `generated_from`). BE 코드는 바꾸지 않았다 |
| `ai/tests/catalog/test_column_catalog.py` | 개수·B1 저장 위치·대표 값·검사·복사본 테스트 16개 |
| `ai/README.md` | 폴더 구조에 `catalog/` 두 줄 |

계획서 결정(사용자 확인, 추천안대로):

| | 결정 |
| --- | --- |
| D1 | JSON |
| D2 | ai 패키지 원본 + BE `resources` 복사본, 테스트로 같은지 확인 |
| D3 | 노출 조건은 구조 JSON(`EQ`·`CONTAINS_ANY`·`NOT_AFTER_TODAY`, `all`·`any`) |
| D4 | 확정본에 없는 값은 제안값 + `unconfirmed` |

## 3. 코드

### 파일을 만든 방법

- 첨부된 노션 확정본 md를 일회용 변환 스크립트(작업 폴더, 커밋 안 함)로 읽어 200개를 옮겼다.
- 온보딩 32개는 표의 타입·질문 번호·노출 조건·넘어가기를 그대로 옮겼다. 노출 조건 문구 11종은 식으로 바꿨다(예: 「1-4 = 네 또는 3-1 = 네」 → `any`).
- 특수 답 4개를 넣었다.
  - 「소득 없음」 = 0
  - 7-1 「해당 없음」 = 빈 목록 NOT_APPLICABLE
  - 7-2 「없음」 = 빈 목록 ANSWERED
  - 예비부부 → `marriage_date` NOT_APPLICABLE
- 입력일 칼럼 4개를 넣었다.
- 저장 위치는 B1 인계서 그대로다. 표별 개수가 인계서 5절과 같다.
  - basic 29 · extra 29 · checklist 49 · 자녀·세대원 8 · 공고 전용 10 · 저장 안 함 75
- 순서는 확정본 순서다. 5-1 계산식 표 8개는 목록 28개 뒤에 있다.

### 왜 이렇게 했나

- **원본을 패키지 안에 둔 이유:** AI 이미지에는 `ai/src`만 들어간다. 빌드한 wheel에 `catalog/column_catalog.json`이 들어간 것을 확인했다.
- **BE 복사본을 둔 이유:** BE 이미지는 `backend/`만 빌드해서 `../ai`를 못 읽는다.
  - 기존 `schema/export.py`처럼 내보내기 명령과 「커밋된 파일 = 다시 만든 글자」 테스트로 두 파일이 어긋나지 않게 했다.
  - 복사본 맨 앞의 `generated_from`이 원본 위치를 알린다.
- **검사를 모델과 `checks.py`로 나눈 이유:** 칸 모양(타입·코드값)은 모델이 막는다. 칼럼 사이 관계는 `checks.py`가 본다.
  - 노출 조건·계산 재료가 가리키는 칼럼이 있는지
  - 선택지에 있는 코드인지
  - 분류·절이 맞는지
  - B1 저장 칼럼 이름 = `key`(예외 3종)
  - 기존 `schema/`(모양)·`validate/`(관계)를 나눈 방식과 같다.
- **자동 판정 여부를 칸으로 두지 않은 이유:** 분류에서 정해진다(`CatalogColumn.auto_judgment`). 같은 값을 두 번 적지 않으려고 계산 속성으로 뒀다.
- **`unconfirmed`를 둔 이유:** 「AI는 새 칼럼·계산식·질문을 임의로 확정하지 않는다」(카탈로그 원칙)를 지키면서 BE 프로필 표 DDL(-281)이 기다리지 않게 하려고 제안값과 확정값을 구분했다.
  - 값 형식 제안 93개: 2절 83 + 공고 전용 10
  - 후속 노출 조건 제안 25개
- **함수 이름:** AI 네이밍 규칙을 따랐다.
  - 읽기·캐시는 `get_column_catalog`(문제 있으면 예외)
  - 검사는 `list_catalog_problems`(없으면 빈 목록)
  - 단건 조회는 `ColumnCatalog.get_column`(없으면 `KeyError`)

### `columns.py` → 카탈로그 대응표

README 「임시 목록 → 카탈로그」에 45개(본인 27·세대원 17·파생 1)를 정리했다. 요약:

| 관계 | 개수 | 예 |
| --- | --- | --- |
| 같음 | 6 | `birth_date`, `has_children`, `subscription_payment_count`, `household_size` |
| 이름 바뀜 | 8 | `monthly_income` → `applicant_monthly_income`, `owns_house_self` → `owns_house`, `is_householder` → `is_household_head` |
| 모양·뜻 바뀜 | 6 | `family_type`·`is_married` → `is_married_or_engaged`·`is_engaged`, `study_work_status` → `is_university_student`·`is_job_seeker`, `residence_start_date`(연속거주로 좁아짐) |
| 묻지 않고 계산 | 6 | `dual_income` → `has_dual_income`, 수급·차상위·한부모 → `welfare_qualifications`에서 계산 |
| 세대원 칸이 본인·배우자·부모 칼럼이나 목록으로 바뀜 | 14 | 세대원 `monthly_income`·`owns_house`·`is_disabled` 등 |
| 카탈로그에 없음 | 5 | `income_base_sido`·`income_base_sigungu`, 세대원 `lived_with_before_split`·`alive`·`parents_divorced`(뒤 둘은 2-4 후보 `parents_family_status`) |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .` | All checks passed |
| `uv run ruff format --check .` | 182 files already formatted |
| `uv run python -m compileall -q src` | 오류 없음 |
| `uv run pytest` (ai 전체) | 1053 passed, 38 skipped(로컬 PostgreSQL이 필요한 기존 `db` 표시 테스트 등). 새 테스트 16개 포함 |
| 노션 확정본 md의 컬럼명과 JSON `key` 양방향 대조(작업 폴더 스크립트) | JSON 200개·중복 없음, 노션에만 있음 0, JSON에만 있음 0 |
| `uv build --wheel`(작업 폴더로) 후 wheel 목록 확인 | `oinkoink_ai/catalog/column_catalog.json` 포함 |
| `get_column_catalog()` 개수 확인 | 분류: 온보딩 32·필요 시 83+후보 7·공고 전용 10·결격 9·계산 36·근무지 2·절차 13·기업 8. 저장 표: 29·29·49·8·10·없음 75 |

- 생략 항목: BE 로컬 검사(`./gradlew test` 등)를 돌리지 않았다. BE 코드는 바꾸지 않았고 `resources`에 JSON 파일 하나만 더했다. MR에서 CI `be-*` job이 돈다.
- 최신 기준 브랜치 반영:
  - 브랜치는 `e90df32`(그 당시 `origin/develop`)에서 땄다.
  - 그 뒤 `origin/develop`이 `ccebf1d`로 나아갔다(FE 온보딩 -329 커밋 4개). 겹치는 파일은 없다.
  - 커밋 승인 뒤 `git rebase origin/develop`을 하고 영향받는 검사를 다시 한다(미커밋 상태에서 stash하지 않음).

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「노션과 어긋나는 곳·빠진 속성 목록 공유」: 아래 목록을 만들었다. 카탈로그 작성자에게 전달하는 것은 지영님 몫이라 아직이다.
  - 「리뷰와 develop Merge」: 아직이다.

### 카탈로그 작성자에게 물을 것

| # | 내용 | 영향 티켓 |
| --- | --- | --- |
| 1 | 노션 상위 문서 「임대 공고 컬럼 카탈로그」 3장이 아직 188개판(26·91·10·9·52)이다 | — |
| 2 | 2절 90개·3절 10개의 타입·선택지가 없다. 이름 규칙으로 제안했다(`unconfirmed: value`). 특히 코드 칼럼(`*_type`·`*_grade`·`*_rank`·`*_status` 등)의 선택지, `*_period`의 단위(개월·일), `district_residence_periods`가 기간 하나인지 여러 개인지, `parents_recipient_status` 선택지가 `welfare_qualifications`와 같은지 | -281(코드 칼럼 CHECK는 -446), -309 |
| 3 | 2절 후속 노출 조건이 없다. 뜻이 분명한 25개만 제안했다(`unconfirmed: shown_when`). 나머지는 조건 없음(예: `vulnerable_housing_type`이 어느 답 뒤에 나오는지) | -309 |
| 4 | 2절·3절 질문 문구가 없다(`question` 비어 있음) | -309 |
| 5 | 결격 9개의 직접 확인 안내 고정 문구가 없다(`guide_text` 비어 있음) | -392 |
| 6 | 칼럼별 조건 영향(자격·우선공급·순위·가점·감점)이 없다. 칸을 아직 만들지 않았다 | -392, -414 |
| 7 | 5장 59개(계산 36·근무지 2·절차 13·기업 8)의 한국어 이름이 없다 | — |
| 8 | 계산 칼럼 30개(5-1 중 28·5-2 2개)의 재료·식이 없다. 특히 부모 소득·자산·자동차(`parents_monthly_income`·`parents_total_assets`·`parents_car_value`)와 세대 자산 합계의 배우자·세대원 몫을 계산할 재료 칼럼이 카탈로그에 없다 | -416 |
| 9 | `household_members` 하위 칸 이름이 없다. B1 인계서는 `birth_date`·`is_resident_together`를 가칭으로 썼다 | -281, -309 |
| 10 | 칼럼별 정보 대상(본인·배우자·부모·자녀·세대원)이 없다. 이름 규칙으로 채웠다(README 「정보 대상」) | -414 |
| 11 | 1-4-2 노출 조건이 「『그 외 사람』 말고 다른 관계를 하나 이상」이라, 배우자·자녀만 고르면 인원 질문이 나오는데 물을 관계(키 4개)가 없다. 문구 그대로 넣었다 | -281(`OnboardingProfile`), FE 온보딩 |

### 남은 작업·위험

- **-281과의 차이 → 후속 S15P31A303-446.** 이 파일은 B1 인계서와 노션 확정본을 기준으로 만들었다. -281 계획서·ADR 0009는 이 브랜치를 딴 뒤 develop에 머지됐다(`3278a1a`). 대조 결과는 이렇다.
  - 같은 것: 저장 칼럼 114개의 이름·타입, 온보딩 넘어가기 여부. 5-2(1-4 넘어가기 + 미혼 → UNKNOWN)도 노출 조건과 「앞 질문을 넘어가면 UNKNOWN」 규칙으로 같은 결과다.
  - 다른 것 1: -281은 2-4 후보 7개를 확정으로 보고 `member_profile_extra`에 저장한다(extra 36). 이 파일은 아직 「검토 후보, 저장 안 함」이다(extra 29).
  - 다른 것 2: BE에는 Java `ProfileCatalog`(114개)가 따로 있다.
  - 둘 다 -446에서 맞춘다.
- -415 역할 나눔(11/04 합의): 카탈로그 파일과 `columns.py` 대응표는 -413, 추출 지시 교체는 -415(재현님). 그래서 `extract/columns.py`는 그대로 두었다.
- 아직 이 파일을 읽는 코드는 없다. 엔진(-414·-392·-416)과 BE(-402·-309, `ProfileCatalog` 교체는 -446)가 각 티켓에서 읽기 시작한다.
- BE 복사본만 고치면 ai 테스트가 돌 때까지 어긋남을 모른다. CI는 바뀐 파트만 돈다. README와 `generated_from`으로 알렸다.
- 참고: FE 온보딩(-329, develop)은 화면 안에서 camelCase 이름(`birthDate`·`householdCounts` 등)을 쓴다. 관계 코드 7종과 인원을 묻는 관계 4종은 카탈로그와 같다. 저장 API(-281) 계약에서 카탈로그 이름으로 맞추면 된다.

### 전달 상태

미커밋·미push·MR 없음. 커밋·push·MR은 각각 확인을 받은 뒤 진행한다.
