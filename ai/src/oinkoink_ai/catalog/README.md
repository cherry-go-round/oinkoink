# catalog

컬럼 카탈로그. 사용자 정보 칼럼 200개를 언제 묻고, 어디에 저장하고, 판정에 어떻게 쓰는지 정한 기준 파일이다. 관련 기능: SYS·USR·ELG. 티켓: S15P31A303-413.

- 기준: 노션 「컬럼 카탈로그 상세 정리본」 2026-11-04 확정본(온보딩 8단계 최종안 v2). 노션은 사람이 읽는 원본이고, 코드는 이 폴더의 `column_catalog.json`을 기준으로 삼는다.
- 저장 위치는 B1 결정을 따른다(`backend/docs/profile-storage-b1.md`). DB 칼럼 이름 = 카탈로그 `key`다(예외는 아래 「저장 위치」).

## 여기에 두는 것 / 두지 않는 것

| 둔다 | 두지 않는다 |
| --- | --- |
| 칼럼 목록과 속성(`column_catalog.json`), 모양(`models.py`), 칼럼 사이 검사(`checks.py`), BE 복사본 내보내기(`export.py`) | 추출 지시가 쓰는 임시 목록 `extract/columns.py`(교체는 S15P31A303-415), 엔진 입력 키 전환(-414), 계산식 구현(-416), 결격 처리(-392), DB DDL(-281이 만든 프로필 표. 바꿀 때는 새 마이그레이션) |

## 진입점

```python
from oinkoink_ai.catalog import Category, get_column_catalog

catalog = get_column_catalog()  # 파일을 읽어 검사까지 한다. 문제가 있으면 InvalidCatalogError
column = catalog.get_column("spouse_monthly_income")  # 없으면 KeyError
asked = catalog.list_columns(Category.ON_DEMAND)
column.auto_judgment  # 분류에서 정해짐: INCLUDED / EXCLUDED / REVIEWING
```

## 파일

| 파일 | 내용 |
| --- | --- |
| `column_catalog.json` | 원본. `catalog_version`·`source`·`columns`(200개) |
| `models.py` | 칸 모양. 모르는 칸은 거절한다 |
| `checks.py` | `list_catalog_problems`: key 중복, 분류·절 대응, 노출 조건·계산 재료가 가리키는 칼럼, 선택지, B1 저장 칼럼 이름 |
| `export.py` | BE 복사본(`backend/src/main/resources/catalog/column-catalog.json`) 만들기 |

## 칼럼 속성

| 칸 | 뜻 |
| --- | --- |
| `key` | 카탈로그 컬럼명. 목록 하위 칸도 그대로(`children[].child_birth_date`) |
| `name` | 한국어 이름. 확정본 5장(계산·절차·기업)은 이름이 없어 비어 있다 |
| `category`·`section`·`group` | 분류 9종과 절(`3/8`, `2-2`, `5-1` …), 절 안 묶음(`보훈` …). 2-4는 아래 「2-4 검토 후보」 |
| `subject` | 정보 대상(본인·배우자·부모·자녀·세대원). 아래 「정보 대상」 |
| `value` | 타입(`DATE`·`BOOL`·`LONG`·`INT`·`DECIMAL`·`STRING`·`ENUM`·`ENUM_LIST`·`MAP`·`LIST`), 단위, 선택지 코드, MAP 키 |
| `storage` | B1 저장 위치. 저장하지 않으면 없다 |
| `question`·`skip` | 확정본 질문 번호·문구, 「잘 모르겠어요, 넘어갈게요」 링크(`ALLOWED`·`NOT_ALLOWED`·`PER_FIELD`) |
| `shown_when` | 노출 조건. 없으면 항상 보인다(묻는 칼럼) |
| `special_answers` | 값·상태가 정해진 답과, 그 답이 정하는 다른 칼럼 상태(`sets_states`) |
| `as_of_date` | 소득·자산·자동차 입력일 칼럼(`{key}_as_of`)이 필요한지 |
| `derived_from` | 계산 칼럼의 재료와 확정본 계산식 문구 |
| `guide_text` | 결격 직접 확인 안내 고정 문구(확정본에 없어 비어 있음) |
| `unconfirmed` | 확정본에 없어 제안값으로 채운 속성 이름. 작성자 확인 뒤 지운다 |

수집 시점·저장 범위·자동 판정은 분류와 저장 위치에서 정해지므로 따로 적지 않는다. 칼럼별 조건 영향(자격·우선공급·순위·가점·감점)은 확정본에 없어 아직 칸이 없다.

### 노출 조건

`{"column", "op", "value"}` 비교 하나이거나, 그것을 `all`(모두)·`any`(하나라도)로 묶는다. Java·Python 모두 식 파서 없이 읽는다.

| `op` | 뜻 | 예 |
| --- | --- | --- |
| `EQ` | 값이 같음 | 「3-1 = 네」 → `{"column": "is_married_or_engaged", "op": "EQ", "value": true}` |
| `CONTAINS_ANY` | 목록 칼럼에 코드 하나라도 있음 | 「1-4-1에서 『그 외 사람』 말고 다른 관계를 하나 이상 선택」 |
| `NOT_AFTER_TODAY` | 날짜가 오늘이거나 그 전 | 「출생한 자녀일 때만」 |

조건이 맞지 않으면 그 칼럼은 `NOT_APPLICABLE`, 앞 질문을 넘어가면 `UNKNOWN`이다. 앞 답이 바뀔 때 후속 상태를 다시 계산하는 규칙은 B1 인계서 4.5. 구현은 온보딩이 -281 `OnboardingProfile`, 추가 정보·체크리스트가 S15P31A303-309다.

### 저장 위치

- 본인 표(`member_profile_basic`·`member_profile_extra`·`member_profile_checklist`): `column` = `key`.
- `co_registered_counts`: `column` 없이 `map_columns`(MAP 키 → 정수 칼럼 4개).
- `member_household_person`(자녀 `CHILD`·세대원 `MEMBER`): `children[]`·`household_members`는 사람 행 자체라 `column`이 없다. 자녀 하위 칸은 `children[].` 뒤 이름이 칼럼이고, `child_birth_date`만 `birth_date`다.
- `notice_specific_response`: 답은 `answers_json` 안에 규칙 ID별로 담겨 `column`이 없다.

### 정보 대상

확정본에 칼럼별 정보 대상이 없어 이름 규칙으로 채웠다. 모두 제안값이다.

| 규칙(위에서부터) | 대상 |
| --- | --- |
| 절차·기업 칼럼(5-3·5-4) | 없음 |
| `children[]`로 시작 | `CHILD` |
| `household_`로 시작, `co_registered_*`·`has_co_registered_members`·`registered_disabled_relations`·`dependent_siblings` | `HOUSEHOLD_MEMBER` |
| `spouse_`로 시작 | `SPOUSE` |
| `parents_`·`senior_parent_`로 시작 | `PARENT` |
| 나머지 | `SELF` |

### 제안값

확정본 2절(필요할 때 받는 90개)·3절(공고 전용 10개)에는 타입·선택지·후속 노출 조건이 없다. B1 인계서의 이름 규칙으로 타입을 제안하고 `unconfirmed`에 `value`를 적었다.

| 이름 | 제안 타입 |
| --- | --- |
| `is_*`·`has_*`, `*owns_house` 등 | `BOOL` |
| `*_date` | `DATE` |
| `*_months`·`*_count`·`*_period` | `INT` |
| `*_sido`·`*_sigungu` | `STRING` |
| `*_type`·`*_category`·`*_grade`·`*_rank`·`*_status` 등 | `ENUM`(선택지 없음) |

뜻이 분명한 후속 질문(예: `is_national_merit` → `national_merit_category`) 25개는 노출 조건도 제안하고 `unconfirmed`에 `shown_when`을 적었다.

### 2-4 검토 후보

확정본은 2-4 7개를 「원문·범위 검토 후 확정할 후보」(`REVIEW_CANDIDATE`, 저장 안 함)로 둔다. -281이 이 7개를 확정으로 보고 `member_profile_extra`에 칼럼을 만들었으므로, 1.0.1부터 `ON_DEMAND`(필요할 때 받는 정보)로 옮기고 저장 위치·타입을 -281 마이그레이션에 맞췄다(S15P31A303-446). 절은 `2-4` 그대로다. 노션은 아직 후보라서 `unconfirmed`에 `value`를 적었고 작성자 확인이 남아 있다.

| key | 타입 | DB(-281) |
| --- | --- | --- |
| `rent_to_income_ratio` | `DECIMAL`(0.3 = 30%) | `numeric(9,4)` |
| `dependent_siblings` | `INT`(인원) | `integer` |
| `household_income_recognized_amount` | `LONG`(원) | `bigint` |
| `income_work_period` | `INT`(개월) | `integer` |
| `parents_family_status` | `ENUM`(선택지는 S15P31A303-447) | `varchar(128)` |
| `is_private_rental_lessee` | `BOOL` | `boolean` |
| `household_real_estate_value` | `LONG`(원) | `bigint` |

## 고치는 순서

1. 노션 확정본이 바뀌면 `column_catalog.json`을 고친다.
2. `catalog_version`을 올린다.
   - 칼럼 추가·삭제·이름 변경: 가운데 자리
   - 속성만 변경: 끝자리
3. `uv run python -m oinkoink_ai.catalog.export`로 BE 복사본을 다시 만들고 같이 커밋한다. `tests/catalog/test_column_catalog.py`가 둘이 다르면 실패한다. BE는 이 복사본으로 프로필 칼럼 명단(`ProfileCatalog`)을 만든다.
4. 엔진이 카탈로그를 읽게 된 뒤(-414·-392)에는, 판정에 영향을 주는 변경이면 `judgment/engine.py`의 `ENGINE_VERSION`도 올린다. BE 판정 기록 재사용 키에 엔진 버전이 들어가므로 기존 기록 재사용이 풀린다.
5. 본인 표(`member_profile_*`)의 칼럼을 더하거나 이름·타입·표를 바꾸면 B1 DB 칼럼(-281 프로필 표)도 같은 MR에서 새 마이그레이션으로 맞춘다. BE는 서버가 켜질 때 복사본으로 명단을 만들므로, DB에 없는 칼럼이 명단에 있으면 BE `MemberProfileMigrationTest`가 실패한다.

## 버전 이력

| 버전 | 바뀐 것 | 티켓 |
| --- | --- | --- |
| 1.0.0 | 확정본 200개를 데이터 파일로 옮김 | S15P31A303-413 |
| 1.0.1 | 2-4 7개를 `ON_DEMAND`·`member_profile_extra`로 옮기고 `DECIMAL` 타입을 더함(속성 변경) | S15P31A303-446 |

## 임시 목록(`extract/columns.py`) → 카탈로그

추출 지시가 지금 쓰는 임시 목록(본인 27·세대원 17·파생 1)과 카탈로그의 대응이다. 추출 쪽 교체(-415)와 엔진 입력 키 전환(-414)이 이 표를 쓴다.

### 본인 27

| 임시 | 카탈로그 | 관계 |
| --- | --- | --- |
| `birth_date` | `birth_date` | 같음 |
| `residence_sido` | `residence_sido` | 같음 |
| `residence_sigungu` | `residence_sigungu` | 같음 |
| `residence_start_date` | `residence_start_date`(2-1) | 뜻이 좁아짐: 시·군 연속거주 시작일. 현재 주소 전입일은 온보딩 `residence_move_in_date` |
| `income_base_sido` | — | 카탈로그에 없음 |
| `income_base_sigungu` | — | 카탈로그에 없음 |
| `family_type` | `is_married_or_engaged`·`is_engaged` | 모양 바뀜. `SINGLE_PARENT`는 `welfare_qualifications`의 `SINGLE_PARENT`·계산 `is_single_parent` |
| `is_married` | `is_married_or_engaged` + `is_engaged` false | 모양 바뀜 |
| `marriage_date` | `marriage_date` | 뜻 바뀜: 예비부부는 예정일을 받지 않고 `NOT_APPLICABLE` |
| `dual_income` | `has_dual_income`(계산) | 묻지 않고 계산 |
| `study_work_status` | `is_university_student`·`is_job_seeker` | 모양 바뀜. `GRADUATE`·`EMPLOYED`·`NONE` 값은 없음 |
| `school_sido` | `university_location_sido`(2-1) | 이름 바뀜 |
| `school_sigungu` | `university_location_sigungu`(2-1) | 이름 바뀜 |
| `graduation_or_dropout_date` | `graduation_date` | 이름 바뀜 |
| `has_children` | `has_children` | 같음 |
| `is_householder` | `is_household_head` | 이름 바뀜 |
| `owns_house_self` | `owns_house` | 이름 바뀜 |
| `monthly_income` | `applicant_monthly_income` | 이름 바뀜 |
| `total_asset` | `applicant_total_assets` | 이름 바뀜 |
| `car_value` | `applicant_car_value` | 이름 바뀜 |
| `is_basic_livelihood` | `is_basic_livelihood_recipient`·`recipient_benefit_types`(계산) | 온보딩 `welfare_qualifications`에서 계산 |
| `is_housing_benefit` | `recipient_benefit_types`의 `HOUSING`(계산) | 〃 |
| `is_education_benefit` | `recipient_benefit_types`의 `EDUCATION`(계산) | 〃 |
| `is_near_poverty` | `is_near_poor`(계산) | 〃 |
| `single_parent_certified` | `is_single_parent_support_target`(계산) | 〃 |
| `is_disabled` | `registered_disabled_relations`에 `SELF` | 모양 바뀜. 세대 전체는 계산 `household_has_registered_disabled` |
| `subscription_payment_count` | `subscription_payment_count` | 같음 |

### 세대원 17

카탈로그는 세대원을 사람마다 묻지 않고, 배우자·부모 항목은 본인 칼럼이다. 사람 행이 있는 것은 자녀(`children[]`)와 공고에서 묻는 `household_members`뿐이다(엔진 `members[]` 연결은 -414).

| 임시 | 카탈로그 | 관계 |
| --- | --- | --- |
| `relation` | `co_registered_relations` 코드 · `member_household_person.relation` | 코드 바뀜. `STEP_PARENT`·`HOUSEHOLD_MEMBER`·`SELF` 없음 |
| `birth_date` | `children[].child_birth_date` · `household_members` 생년월일 | 사람 종류별로 나뉨 |
| `alive` | — | 없음(2-4 `parents_family_status`) |
| `same_registry` | `children[].is_resident_together` · `household_members` 동일등본 여부 | 사람 종류별로 나뉨 |
| `parents_divorced` | — | 없음(2-4 `parents_family_status`) |
| `lived_with_before_split` | — | 카탈로그에 없음 |
| `monthly_income` | `spouse_monthly_income` · `parents_monthly_income`(계산) | 배우자는 온보딩, 부모는 계산인데 재료가 없음 |
| `total_asset` | `parents_total_assets`(계산) | 재료 없음. 배우자 자산 칼럼 없음 |
| `car_value` | `parents_car_value`(계산) | 재료 없음 |
| `owns_house` | `spouse_owns_house`(2-1) · `household_member_owns_house`(온보딩, 세대 전체 한 값) | 사람별 값이 아님 |
| `is_householder` | `senior_parent_is_household_head`(계산) | 세대원별 칼럼 없음 |
| `is_basic_livelihood` | `parents_recipient_status`(2-1) | 부모만 |
| `is_housing_benefit` | `parents_recipient_benefit_types`(2-1) | 부모만 |
| `is_education_benefit` | `parents_recipient_benefit_types`(2-1) | 부모만 |
| `is_near_poverty` | `parents_recipient_status`(2-1) | 부모만 |
| `single_parent_certified` | `parents_recipient_status`(2-1) | 부모만 |
| `is_disabled` | `registered_disabled_relations`(관계별) · `spouse_disability_type`(2-1) | 관계 목록으로 바뀜 |

### 파생 1

| 임시 | 카탈로그 | 관계 |
| --- | --- | --- |
| `household_size` | `household_size`(계산) | 같음. 식: 본인 + 배우자 + `co_registered_counts` + `children[]` |
