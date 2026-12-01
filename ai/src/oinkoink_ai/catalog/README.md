# catalog

컬럼 카탈로그. 사용자 정보 칼럼 217개(확정본 200 + -456 15 + 501 계산 2)를 언제 묻고, 어디에 저장하고, 판정에 어떻게 쓰는지 정한 기준 파일이다. 관련 기능: SYS·USR·ELG. 티켓: S15P31A303-413.

- 기준: 노션 「컬럼 카탈로그 상세 정리본」 2026-11-04 확정본(온보딩 8단계 최종안 v2). 노션은 사람이 읽는 원본이고, 코드는 이 폴더의 `column_catalog.json`을 기준으로 삼는다.
- 저장 위치는 B1 결정을 따른다(`backend/docs/profile-storage-b1.md`). DB 칼럼 이름 = 카탈로그 `key`다(예외는 아래 「저장 위치」).

## 여기에 두는 것 / 두지 않는 것

| 둔다 | 두지 않는다 |
| --- | --- |
| 칼럼 목록과 속성(`column_catalog.json`), 모양(`models.py`), 칼럼 사이 검사(`checks.py`), BE 복사본 내보내기(`export.py`) | 추출 지시(`extract/columns.py`가 이 파일을 읽는다, S15P31A303-415), 엔진 입력 키 전환(-414), 계산식 구현(-416), 결격 처리(-392), DB DDL(-281이 만든 프로필 표. 바꿀 때는 새 마이그레이션) |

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
| `column_catalog.json` | 원본. `catalog_version`·`source`·`columns`(217개)·`questions`(114개) |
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
| `value` | 타입(`DATE`·`BOOL`·`LONG`·`INT`·`DECIMAL`·`STRING`·`ENUM`·`ENUM_LIST`·`MAP`·`LIST`), 단위, 선택지 코드(`options`)와 화면 문구(`option_labels`), MAP 키 |
| `storage` | B1 저장 위치. 저장하지 않으면 없다 |
| `question`·`skip` | 확정본 질문 번호·문구, 「잘 모르겠어요, 넘어갈게요」 링크(`ALLOWED`·`NOT_ALLOWED`·`PER_FIELD`) |
| `shown_when` | 노출 조건. 없으면 항상 보인다(묻는 칼럼) |
| `special_answers` | 값·상태가 정해진 답과, 그 답이 정하는 다른 칼럼 상태(`sets_states`) |
| `as_of_date` | 소득·자산·자동차 입력일 칼럼(`{key}_as_of`)이 필요한지 |
| `derived_from` | 계산 칼럼의 재료와 확정본 계산식 문구 |
| `guide_text` | 결격 직접 확인 안내 고정 문구(확정본에 없어 비어 있음) |
| `unconfirmed` | 확정본에 없어 제안값으로 채운 속성 이름. 확인 뒤 지운다 |

수집 시점·저장 범위·자동 판정은 분류와 저장 위치에서 정해지므로 따로 적지 않는다. 칼럼별 조건 영향(자격·우선공급·순위·가점·감점)은 확정본에 없어 아직 칸이 없다.

### 노출 조건

`{"column", "op", "value"}` 비교 하나이거나, 그것을 `all`(모두)·`any`(하나라도)로 묶는다. Java·Python 모두 식 파서 없이 읽는다.

| `op` | 뜻 | 예 |
| --- | --- | --- |
| `EQ` | 값이 같음 | 「3-1 = 네」 → `{"column": "is_married_or_engaged", "op": "EQ", "value": true}` |
| `CONTAINS_ANY` | 목록 칼럼에 코드 하나라도 있음 | 「1-4-1에서 『그 외 사람』 말고 다른 관계를 하나 이상 선택」 |
| `NOT_AFTER_TODAY` | 날짜가 오늘이거나 그 전 | 「출생한 자녀일 때만」 |
| `GT` | 숫자가 값보다 큼(-454) | 「6-1 소득 있음」 → `{"column": "applicant_monthly_income", "op": "GT", "value": 0}` |
| `EQ_NOTICE_REGION` | 지역 칼럼이 판정 중인 공고 지역과 같음. 값은 `SIDO`·`SIGUNGU`(-454) | 「온보딩 거주지가 공고 시·군과 같을 때」 → `{"column": "residence_sigungu", "op": "EQ_NOTICE_REGION", "value": "SIGUNGU"}` |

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

확정본 2절(필요할 때 받는 83개, 2-4 검토 후보 7개)·3절(공고 전용 10개)에는 타입·선택지·후속 노출 조건이 없다. B1 인계서의 이름 규칙으로 타입을 제안하고 `unconfirmed`에 `value`를 적었다.

| 이름 | 제안 타입 |
| --- | --- |
| `is_*`·`has_*`, `*owns_house` 등 | `BOOL` |
| `*_date` | `DATE` |
| `*_months`·`*_count`·`*_period` | `INT` |
| `*_sido`·`*_sigungu` | `STRING` |
| `*_type`·`*_category`·`*_grade`·`*_rank`·`*_status` 등 | `ENUM`(선택지는 아래 「코드 칼럼 선택지」) |

뜻이 분명한 후속 질문(예: `is_national_merit` → `national_merit_category`) 25개는 노출 조건도 제안하고 `unconfirmed`에 `shown_when`을 적었다.

### 코드 칼럼 선택지

온보딩 코드 칼럼 3개는 확정본에 선택지가 있다. 2절·공고 전용 코드 칼럼 18개 중 12개에 선택지 초안을 넣었고, 6개는 비웠다(S15P31A303-447). 2-4 검토 후보 `parents_family_status`는 묻지 않아 선택지를 두지 않는다.

- 선택지를 넣은 12개는 11/05 지영 확인으로 확정했다. `unconfirmed`에서 `value`를 뺐고(노출 조건 제안 `shown_when`은 남음), BE 마이그레이션 `V202611051105__add_profile_code_checks.sql`이 같은 코드로 DB 허용 값 CHECK를 건다.
- 비운 6개는 `unconfirmed`에 `value`가 남아 있다.
- 확정한 칼럼의 코드를 바꾸거나 더할 때는 카탈로그와 같은 MR에 새 마이그레이션으로 CHECK를 바꾼다. BE `MemberProfileMigrationTest`가 카탈로그 코드를 모두 저장해 보고 밖 코드는 거부되는지 본다.

- 코드는 대문자 SNAKE_CASE다. 공고 규칙(추출, -415)이 같은 코드로 비교하고, 확인 뒤에는 DB 허용 값 CHECK에 그대로 들어간다. 바꾸려면 추출과 마이그레이션을 같이 고친다.
- `option_labels`는 코드 → 화면 문구이고, 키는 `options`와 같은 순서다. 온보딩 3개는 문구가 FE에 있어 비어 있다.
- 근거는 카탈로그에 두지 않는다. 사용자가 공고를 열면 그 공고에서 추출한 규칙의 근거 조항(`evidence_clause_ids`)을 보여 준다. 추가 질문의 근거도 그 질문을 부른 규칙의 근거다(판정 응답 `fields_to_ask[].for_rule_ids`, BE A7·A8).
- 선택지 구분은 개발 DB의 공고 9건 원문을 보고 정했다. 구분을 정할 공고문 내용이 없으면 선택지를 비운다. 등급 이름이 정해진 `long_term_care_grade`(1~5등급·인지지원등급)만 공고문 없이 넣었다.
- 선택지 「해당 없음」은 「대상은 있고 그 속성이 없다」는 답이라 `ANSWERED`다(-270 D5: `NOT_APPLICABLE`은 규칙이 가리키는 대상이 없을 때만). `NOT_APPLICABLE`로 두면 엔진이 그 조건을 빼고 판정해, 예외 없는 미성년 세대주가 신청 가능으로 나오거나 감점이 빠진다.
  - 하나 고르는 칼럼은 코드 `NONE`(문구 「해당 없음」)을 `options`에 둔다. DB가 `ANSWERED`면 값이 있어야 해서 빈 값으로 저장할 수 없다. 그래서 `NONE`은 허용 코드이고 DB CHECK에도 들어간다.
  - 여러 개 고르는 칼럼은 `special_answers`에 `{label: 해당 없음, value: [], state: ANSWERED}`를 둔다(온보딩 7-2 「없음」과 같은 모양).
  - 질문 정의(-454)는 `options`와 `special_answers`를 합쳐 A22 `options[]`를 만든다. 특수 답은 값 전체를 정하므로 다른 선택지와 같이 고를 수 없다(`exclusive: true`). 일반 선택지는 `exclusive: false`다.
  - 해당 없음이 있는 칼럼: `parents_recipient_status`(빈 목록), `rental_move_reason`·`national_merit_injury_grade`·`minor_head_exception_type`·`long_term_care_grade`(`NONE`). 나머지는 앞 질문이 거르거나 선택지 안에 이미 있다(예: `BOTH_LIVING`, `OTHER`).
  - 앞 질문 답 때문에 묻지 않은 칼럼은 그대로 `NOT_APPLICABLE`이다.
- BE는 `ENUM`·`ENUM_LIST`의 `options`를 허용 코드로 읽어 저장 때 검사한다. 선택지가 비어 있으면 검사하지 않는다.
- 판정 엔진도 선택지 「해당 없음」을 값으로 받는다. `NONE`·빈 목록은 `person.facts`로 와서 조건이 거짓으로 계산되고, `not_applicable_fields`로 다루지 않는다(-414).

선택지를 정하고 고치는 방침(-447에서 정함, 11/05 지영):

- 아래 「선택지를 비운 칼럼」은 미리 채우지 않는다. 그 칼럼을 쓰는 공고가 들어오면 그 공고문을 보고 채운다. 공고가 많고 새 공고가 초안에 맞는다는 보장이 없어서다.
- 새 구분이 나오면(확정한 12개도 같다): 여러 공고에 다시 나올 구분이면 코드를 더하고, 프로필 표 칼럼이면 같은 MR에 새 마이그레이션으로 DB CHECK를 바꾼다. 그 공고에만 있는 구분이면 공고 전용 답(`notice_specific_response`)으로 돌린다.
- 추출 안전장치(-415): 추출한 조건 값이 카탈로그 선택지에 없으면 변환 단계(`extract/convert.py`)가 그 규칙을 미등록(`method=UNSUPPORTED`, 확인 필요)으로 바꾸고 재추출 지시에 넣는다. 목록 밖 값이 조용히 「조건 안 맞음」으로 판정되지 않는다.

선택지를 비운 칼럼:

| key | 이유 |
| --- | --- |
| `national_merit_mpva_rank` | 9건 공고문에 보훈부 통보 순위 구분이 없다 |
| `non_housing_residence_type` | 9건 공고문에 비주택 거처 구분이 없다 |
| `vulnerable_housing_type` | 9건 공고문에 주거취약 거처 구분이 없다 |
| `long_jeonse_minus_exception` | 장기전세(SH) 재당첨 감점 공고문이 개발 DB·저장소에 없다 |
| `joblink_identity_type` | 일자리연계형 공고는 목록 제목만 있고 공고문이 없다 |
| `redevelopment_priority_rank` | 안양 냉천지구 공고는 목록 제목만 있고 공고문이 없다 |

### 2-4 검토 후보

확정본은 2-4 7개를 「원문·범위 검토 후 확정할 후보」(`REVIEW_CANDIDATE`)로 둔다. 검토 후보는 묻지 않는다.

- `income_work_period`(소득 있는 업무 종사기간)는 S15P31A303-495에서 필요할 때 받는 정보(2-2 근로·직업)로 옮기고 질문 `Q17-3`을 더했다. 행복주택 청년 계층의 사회초년생(종사 기간 총 5년 이내)을 판정하려고 묻는다. 엑셀의 2-4 행 코드도 `Q17-3`이었다. 저장 위치는 그대로 `member_profile_extra`다. 그래서 검토 후보는 6개다.

- -281이 이 7개를 `member_profile_extra`에 칼럼으로 만들었다. DB 칼럼은 지우지 않으므로 카탈로그에도 저장 위치·타입을 -281 마이그레이션과 같게 남긴다. 검사는 검토 후보의 저장 위치를 허용한다.
- BE 칼럼 명단(`ProfileCatalog`)은 저장 위치로 만들어지므로 검토 후보도 들어간다(114개).
- 1.0.1(S15P31A303-446)에서 `ON_DEMAND`(필요할 때 받는 정보)로 옮겼다가, 1.0.2(S15P31A303-447)에서 노션 표시와 같게 검토 후보로 되돌렸다.
- 타입은 확정본에 없어 `unconfirmed`에 `value`를 적었다.

| key | 타입 | DB(-281) |
| --- | --- | --- |
| `rent_to_income_ratio` | `DECIMAL`(0.3 = 30%) | `numeric(9,4)` |
| `dependent_siblings` | `INT`(인원) | `integer` |
| `household_income_recognized_amount` | `LONG`(원) | `bigint` |
| `parents_family_status` | `ENUM`(묻지 않아 선택지를 두지 않음. 초안은 S15P31A303-447 결과 문서) | `varchar(128)` |
| `is_private_rental_lessee` | `BOOL` | `boolean` |
| `household_real_estate_value` | `LONG`(원) | `bigint` |

## 추가 질문 (`questions[]`, -454)

공고 판정에 정보가 더 필요할 때 묻는 추가 질문 114개다(명세 A22). 칼럼 목록 옆에 따로 두고 질문마다 `field_keys`로 칼럼을 가리킨다. 질문 하나에 칼럼 둘(시·도+시·군·구)이 있거나, 칼럼 없는 선행 질문이 있어서다.

- 원본: 은진님 엑셀 「추가질문_화면_목록」(질문 ↔ 칼럼, 자리 표시자 제목, 표시 조건, 대상, 모름 허용, 저장 범위, 용어 설명)과 FE -201 `mockCatalog.json`(Figma `1133:3611` 최종 문구: 질문 코드, 짧은 이름, 이유 문구, 어디서 확인, 빠른 값, 선행 관계). 선택지는 칼럼 `value.options`·`option_labels`를 쓴다. 대응표와 두 원본이 다른 곳은 -454 결과 문서에 있다.
- 질문 코드는 Figma 프레임 코드다(`Q06-1`, 선행은 `Q06-1p`). 사람별 질문 ID(`Q22-1:31`)는 API가 조립한다.
- 개수: 칼럼 있는 질문 102(-495 `Q17-3` 포함), 칼럼 없는 선행 …p 12. 2-4 검토 후보 6개 질문은 없다(묻지 않음). 칼럼 대기(`pending`) 질문은 없다(-456에서 Q22 칼럼을 만듦).
- 부모·세대원 소득·자산·자동차·주택(Q22, -456): 같은 등본 부모는 몇 분이든 합쳐서 한 번(`Q22-1:parents-together`), 같은 등본 세대원(부모·배우자·자녀 제외)도 한 번(`Q22-8:members-together`) 묻고 `together.field_keys`(본인 표 묶음 칼럼 `co_registered_parents_*`·`co_registered_members_*`)에 저장한다. 따로 사는 가족(같은 등본 「아니요」)은 한 분씩(`Q22-1:{person_id}`) 묻고 `field_keys`(세대원 행 칸 `household_members[].*`)에 저장한다. 묶음은 같은 등본 여부로 가른다. 엔진은 묶음 값을 묶음 한 사람으로 읽어 합계에 한 번만 더하고, 세대범위가 묶음 사람 중 일부만 넣으면 판정 불가다(`judgment/context.py`). 배우자는 본인 표 `spouse_*`, Q22-12는 회원 한 칸 `supported_ascendant_owns_house`다.
- 주택(Q22-4·Q22-11): 같은 등본은 온보딩 5-2가 「예」일 때만 묶음으로 묻고, 「아니요」면 엔진이 없음으로 채운다(-460). 따로 사는 가족은 늘 묻는다.
- `input_type` ↔ 칼럼 타입: `DATE`↔DATE, `NUMBER`↔INT, `YES_NO`↔BOOL, `SINGLE_CHOICE`↔ENUM, `MULTI_CHOICE`↔ENUM_LIST, `REGION`↔STRING(시·도·시·군·구 이름), `LIST`↔LIST, `AMOUNT`↔LONG(`checks.INPUT_VALUE_TYPES`).
- `shown_when`은 프로필만으로 판단되는 조건이다. 「판정에 필요할 때」처럼 공고 규칙이 정하는 조건은 적지 않는다(엔진이 물을 칸으로 낼 때만 나온다). 질문의 조건은 첫 칼럼의 노출 조건과 같다(검사).
- 제목·이유의 자리 표시자는 `{공고 시·군}`·`{시·도}`·`{공고 지역}`·`{부모}`·`{세대원}`·`{판정 조건}`만 쓴다. BE가 실제 값으로 바꾼다.
- 선행(`gate`): `opens_on`(예/아니오면 `true`, 선택이면 코드)과 `dependents`. 뒤 질문은 `gate_of`로 선행을 가리킨다. 칼럼 없는 …p는 저장하지 않는다.
- 검사(`checks.list_question_problems`): 질문 코드 중복, 칼럼 존재·분류(ON_DEMAND·NOTICE_SPECIFIC만), 입력 형식 ↔ 타입, 고르기 질문의 선택지·문구, 저장 범위(공고 전용 ↔ `NOTICE_ONLY`), 대상(칼럼 `subject`), 지역 칸, 선행 짝, 표시 조건, 자리 표시자, 묻는 칼럼마다 질문이 있는지.

## 고치는 순서

1. 노션 확정본이 바뀌면 `column_catalog.json`을 고친다.
2. `catalog_version`을 올린다.
   - 칼럼 추가·삭제·이름 변경: 가운데 자리
   - 속성만 변경: 끝자리
3. `uv run python -m oinkoink_ai.catalog.export`로 BE 복사본을 다시 만들고 같이 커밋한다. `tests/catalog/test_column_catalog.py`가 둘이 다르면 실패한다. BE는 이 복사본으로 프로필 칼럼 명단(`ProfileCatalog`)을 만든다.
4. 판정 엔진은 카탈로그 식별자로 사실값을 읽고(-414), 규칙이 읽는 칸의 분류로 규칙을 가른다(-392, `judgment/classify.py`: 결격 = 직접 확인할 사항, 절차·기업 = 판정 제외, 검토 후보·카탈로그에 없는 칸 = 확인 필요). 판정에 영향을 주는 변경(이름·타입·선택지 코드·분류)이면 `judgment/engine.py`의 `ENGINE_VERSION`과 BE 설정 `oinkoink.judgment.engine-version`을 같이 올린다. BE 판정 기록 재사용 키에 엔진 버전이 들어가므로 기존 기록 재사용이 풀린다.
5. 본인 표(`member_profile_*`)의 칼럼을 더하거나 이름·타입·표를 바꾸면 B1 DB 칼럼(-281 프로필 표)도 같은 MR에서 새 마이그레이션으로 맞춘다. BE는 서버가 켜질 때 복사본으로 명단을 만들므로, DB에 없는 칼럼이 명단에 있으면 BE `MemberProfileMigrationTest`가 실패한다.

## 버전 이력

| 버전 | 바뀐 것 | 티켓 |
| --- | --- | --- |
| 1.0.0 | 확정본 200개를 데이터 파일로 옮김 | S15P31A303-413 |
| 1.0.1 | 2-4 7개를 `ON_DEMAND`·`member_profile_extra`로 옮기고 `DECIMAL` 타입을 더함(속성 변경) | S15P31A303-446 |
| 1.0.2 | 2절·공고 전용 코드 칼럼 12개에 선택지 초안·화면 문구를 넣고 `option_labels` 칸을 더함. 「해당 없음」을 `NONE` 코드·빈 목록 특수 답(`ANSWERED`)으로 둠. 2-4 7개를 검토 후보로 되돌림(저장 위치는 유지)(속성 변경) | S15P31A303-447 |
| 1.1.0 | 추가 질문 113개(`questions[]`)를 더함. 노출 조건에 `GT`·`EQ_NOTICE_REGION`, LIST 항목 칸 `item_fields`를 더함. 질문 형식에 맞춰 `district_residence_periods`(LIST 기간 목록)·`national_merit_mpva_rank`(INT)·`long_jeonse_minus_exception`(BOOL) 타입을 바꾸고, 선택지가 없던 코드 칼럼 4개에 엑셀 선택지로 코드를 제안함(제안값). 질문 표시 조건을 칼럼 노출 조건에도 적음 | S15P31A303-454 |
| 1.2.0 | 부모·배우자·세대원 소득·자산·자동차·주택 칼럼 15개를 더함: 세대원 행 칸 `household_members[].monthly_income`·`total_assets`·`car_value`·`owns_house`, 같은 등본 묶음 `co_registered_parents_*`·`co_registered_members_*` 8개, `spouse_total_assets`·`spouse_car_value`, `supported_ascendant_owns_house`. 질문에 묶음 칼럼 `together`를 더하고 Q22 14개의 `pending`을 지움 | S15P31A303-456 |
| 1.2.1 | 2-4 검토 후보 `income_work_period`를 `ON_DEMAND`(2-2 근로·직업)로 옮기고 질문 `Q17-3`을 더함(속성 변경, 저장 위치 그대로) | S15P31A303-495 |

## 계산 칼럼 처리

판정 엔진이 `judgment/derived.py`에서 처리한다(S15P31A303-416). 재료가 비면 재료 칼럼을 묻고, 모름이면 확인 필요다.

| 묶음 | 칼럼 | 처리 |
| --- | --- | --- |
| 세대범위로 판정, 계산하지 않음 | `household_monthly_income`, `household_total_assets`, `household_car_value`, `parents_monthly_income`, `parents_total_assets`, `parents_car_value`, `is_homeless_household_member`, `parents_are_homeless` | 사람별 값을 엔진이 세대범위로 합친다. 이 칼럼을 읽는 규칙은 묻지 않고 확인 필요다 |
| 재료 없음, 계산하지 않음 | `is_senior_parent_support`, `senior_parent_birth_date`, `senior_parent_is_household_head`, `senior_parent_homeless_status`, `youth_type`, `household_head_relationship`, `is_permanent_rental_contract_holder`, `spouse_has_subscription_account`, `is_senior_or_disabled_for_barrier_free`, `is_current_lh_tenant_in_same_type`, `has_existing_public_rental_contract`, `previous_same_type_contract_count`, `prior_happy_housing_residence_months`, `industrial_complex_workplace_sigungu` | 묻지 않고 확인 필요다. 재료 칸이 정해지면 옮긴다 |

카탈로그에 식이 없어 엔진에 둔 식:

| 칼럼 | 식 |
| --- | --- |
| `is_basic_livelihood_recipient` | `welfare_qualifications`에 LIVELIHOOD·MEDICAL·HOUSING 중 하나 |
| `is_single_parent` | 미혼이고 자녀 있음 |
| `is_expecting_marriage` | `is_engaged` |
| `is_pregnant` | 자녀 행에 태아 있음 |
| `lives_with_parents` | `co_registered_relations`에 PARENT |
| `is_living_alone` | `household_size` = 1 |
| `spouse_registered_separately` | 기혼인데 `co_registered_relations`에 SPOUSE 없음 |
| `workplace_in_housing_region` | 근무지가 그 모집단위(없으면 공고 모집단위 중 하나)의 지역 안 |
| `spouse_residence_sido`·`spouse_workplace_sido` | 배우자 거주·근무지 시·군·구 값의 시·도 부분(501). 배우자는 시·도를 묻지 않는다. 온보딩 질문은 늘지 않는다 |

근무지 칸은 소득근거지로도 쓴다. 옛 칸 `income_base_*`를 이 칸으로 읽고, 사업장 소재지도 근무지로 본다.

## 옛 임시 목록 → 카탈로그

S15P31A303-415 전까지 추출 지시가 쓰던 임시 목록(본인 27·세대원 17·파생 1)과 카탈로그의 대응이다. 옛 이름으로 공개한 규칙을 판정 엔진이 이 표로 바꿔 읽었고(-414 D1), 옛 이름 공개 차수가 없어져 -461에서 지웠다. 기록으로 둔다.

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

배우자 항목은 본인 칼럼이다. 사람 행이 있는 것은 자녀(`children[]`)와 세대원(`household_members`, 온보딩 인원·따로 사는 가족)이다(엔진 `members[]` 연결은 -414). 소득·자산·자동차·주택은 따로 사는 가족만 행 칸이고, 같은 등본 사람은 묶음 칼럼이다(-456).

| 임시 | 카탈로그 | 관계 |
| --- | --- | --- |
| `relation` | `co_registered_relations` 코드 · `member_household_person.relation` | 코드 바뀜. `STEP_PARENT`·`HOUSEHOLD_MEMBER`·`SELF` 없음 |
| `birth_date` | `children[].child_birth_date` · `household_members` 생년월일 | 사람 종류별로 나뉨 |
| `alive` | — | 없음(2-4 `parents_family_status`) |
| `same_registry` | `children[].is_resident_together` · `household_members` 동일등본 여부 | 사람 종류별로 나뉨 |
| `parents_divorced` | — | 없음(2-4 `parents_family_status`) |
| `lived_with_before_split` | — | 카탈로그에 없음 |
| `monthly_income` | `spouse_monthly_income` · `household_members[].monthly_income` · `co_registered_parents_monthly_income`·`co_registered_members_monthly_income` | 배우자는 온보딩. 부모·세대원은 따로 사는 가족은 행, 같은 등본은 묶음(-456) |
| `total_asset` | `spouse_total_assets` · `household_members[].total_assets` · `co_registered_*_total_assets` | 위와 같음 |
| `car_value` | `spouse_car_value` · `household_members[].car_value` · `co_registered_*_car_value` | 위와 같음 |
| `owns_house` | `spouse_owns_house`(2-1) · `household_members[].owns_house` · `co_registered_*_owns_house` · `household_member_owns_house`(온보딩 5-2) | 5-2 「아니요」면 같은 등본·배우자는 엔진이 없음으로 채움(-460) |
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
