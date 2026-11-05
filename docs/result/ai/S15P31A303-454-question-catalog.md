# S15P31A303-454 — 추가 질문 정의를 카탈로그 파일로 옮기기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-454
- 브랜치: `feat/S15P31A303-454-question-catalog` (develop `84a81c8`에서 시작)
- 계획서: [S15P31A303-454-question-catalog.md](../../plan/ai/S15P31A303-454-question-catalog.md) (11/05 「추천안대로 확정」, D1~D5 A)
- 한 줄 요약: 컬럼 카탈로그 1.1.0에 추가 질문 113개(`questions[]`)를 넣고, 질문-칼럼 대응 검사를 만들었다. 질문 형식과 안 맞던 칼럼 6개를 정리했다(공고 전용 2개·코드 2개 선택지 제안, 프로필 칼럼 2개 타입 변경과 BE 마이그레이션).

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/catalog/models.py` | `CatalogQuestion`·`QuestionField`·`QuestionGate`·`QuickValue`, `InputType`·`QuestionTarget`·`SaveScope`·`RegionLevel`, 노출 조건 `GT`·`EQ_NOTICE_REGION`, LIST 항목 칸 `ValueSpec.item_fields`, `ColumnCatalog.questions` |
| `ai/src/oinkoink_ai/catalog/checks.py` | `list_question_problems`(질문 검사), 노출 조건의 새 연산 검사 |
| `ai/src/oinkoink_ai/catalog/column_catalog.json` | `catalog_version` 1.1.0, `questions[]` 113개, D5 칼럼 6개, 질문 표시 조건을 칼럼 노출 조건에도 적음 |
| `backend/src/main/resources/catalog/column-catalog.json` | `export`로 다시 만든 BE 복사본 |
| `backend/src/main/resources/db/migration/V202611051625__change_profile_question_types.sql`(새로) | `national_merit_mpva_rank` → integer(1 이상 CHECK), `long_jeonse_minus_exception` → boolean |
| `ai/tests/catalog/test_questions.py`(새로), `test_column_catalog.py` | 질문 개수·결정 반영·검사가 실패를 잡는지, 1.1.0 기준으로 기존 기대값 갱신 |
| BE 테스트 `MemberProfileMigrationTest`·`ColumnCatalogFileReaderTest` | 제안 선택지 2개(DB CHECK 없음), 바뀐 타입 확인 |
| 문서 | `ai/src/oinkoink_ai/catalog/README.md`(추가 질문 절·노출 조건 연산·버전 이력), `docs/api/notice-analysis-api.md`(A22 카탈로그 담당 칸 출처), 계획서·결과 문서 |

## 3. 코드

### 두 원본을 합친 방법 (D2)

- 엑셀 123행에서 2-4 검토 후보 7행을 빼고, 시·도 질문의 둘째 칸인 시·군·구 3행(`workplace_sigungu`·`university_location_sigungu`·`parents_residence_sigungu`)을 시·도 질문에 붙여 113개다. FE `mockCatalog.json` 113개와 1:1로 맞췄다.
- 짝짓기: 같은 묶음(Q01~Q23) 안에서 제목을 맞춰 짝짓고(예시 값·자리 표시자를 빼고 비교), 맞지 않는 것만 순서로 짝지었다. 순서로 짝지은 것은 Q22 10개뿐이다(FE가 「같이 사는 부모님」으로 문구를 바꿈). 위치만으로 맞추면 Q12·Q14·Q16이 어긋난다(FE가 선행 뒤에 후속 질문을 붙여 순서가 다름).
- 칸별 원본: 질문 코드·선행 관계·label·이유 문구·어디서 확인·빠른 값·단위·따로 사는 가족 제목은 FE 목록(Figma 최종), 칼럼·제목(자리 표시자)·표시 조건·대상·모름 허용·저장 범위·용어 설명은 엑셀, 선택지는 카탈로그. 이유 문구의 「판정 조건을」은 명세대로 `{판정 조건}` 자리 표시자로 바꿨다.
- 변환은 일회용 스크립트로 하고(계획 확정, 원본 엑셀이 저장소 밖) 결과만 커밋했다.

### 원본과 다르게 정한 것

| 질문 | 원본 | 정한 것 | 이유 |
| --- | --- | --- | --- |
| Q05-1 세대원 카드 | FE 모름 불가 / 엑셀 가능 | 모름 허용 | D2: 엑셀 우선 |
| Q07-1 직계존속 등재일 | FE 대상 SELF | PARENT | 티켓 16번: 칼럼 subject |
| Q08-3 휠체어 사용자 | FE 대상 HOUSEHOLD | HOUSEHOLD_MEMBER | 칼럼 subject |
| Q22-12 직계존속 주택 | FE 대상 SELF | HOUSEHOLD_MEMBER | 엑셀 대상자(세대원) |
| Q22-11 세대원 주택 제목 | FE 「배우자의 부모 1 명의의…」(예시 이름) | `{세대원} 명의의 주택이 있나요?` | 화면 예시 문장이라 엑셀 자리 표시자 문장 |
| Q10-2 부모 수급 자격 | FE·엑셀 하나 고르기 | `MULTI_CHOICE` | 칼럼이 목록(ENUM_LIST, -447: 수급자·차상위·한부모). 선행 `opens_on: RECIPIENT`는 그대로 |
| Q09-1 배우자 주택 | 칼럼 조건 「기혼·예비신혼」 / 엑셀 「5-2 = 네」 | 둘 다(`all`) | 질문과 칼럼 조건을 같게(검사) |
| Q09-5 배우자 근무지 | 칼럼 「기혼·예비신혼」 / 엑셀 「3-1-2 = 네」 | 둘 다(`all`) | 위와 같음 |
| 선택지 | FE `OPTION_1`… 자리 표시 | 칼럼 `options` | 실제 코드는 카탈로그(-447) |

### 표시 조건 (D4)

엑셀 표시 조건 중 프로필만으로 판단되는 16종을 `shown_when`으로 옮겼다(공고 지역 같음, 6-1 소득 있음, 대학생, 취업준비생, 1-4-1 직계존속, 7-2 장애 대상, 5-2, 기혼, 3-1-2, 청약통장, 자녀 있음). 「판정에 필요할 때」·「감점 대상」·「해당 공고」 등 70여 개는 공고 규칙이 정하므로 적지 않았다. 「BE 확인 필요」 40번의 칼럼 5개(연속거주 시작일 2·장애 칸 3)에 조건이 생겼다. 질문 조건과 첫 칼럼의 노출 조건이 같도록 칼럼 쪽에도 적고(`unconfirmed`에 `shown_when` 추가) 검사로 묶었다.

### 칼럼 정리 (D5)

| 칼럼 | 전 | 후 | DB |
| --- | --- | --- | --- |
| `district_residence_periods`(공고 전용) | INT 개월 | LIST, 항목 `start_date`·`end_date`(DATE) | 공고 전용 JSON이라 변경 없음 |
| `joblink_identity_type`(공고 전용) | ENUM, 선택지 없음 | `YOUTH`·`NEWLYWED`·`SINGLE_PARENT`·`LONG_TENURE_WORKER` | 변경 없음 |
| `redevelopment_priority_rank`(공고 전용) | ENUM, 선택지 없음 | `RANK_1`·`RANK_2`·`NONE` | 변경 없음 |
| `non_housing_residence_type` | ENUM, 선택지 없음 | `JJOKBANG`·`GOSIWON`·`INN`·`HOMELESS_FACILITY`·`CONTAINER_OR_HUT`·`PC_OR_COMIC_ROOM`·`BASEMENT`·`OTHER` | CHECK 없음(제안값) |
| `vulnerable_housing_type` | ENUM, 선택지 없음 | `JJOKBANG`·`GOSIWON`·`BASEMENT`·`VINYL_HOUSE`·`OTHER` | CHECK 없음(제안값) |
| `national_merit_mpva_rank` | ENUM·varchar | INT | integer + 1 이상 CHECK |
| `long_jeonse_minus_exception` | ENUM·varchar | BOOL | boolean |

엑셀 선택지로 만든 코드 4개는 `unconfirmed: value`(제안값)로 둔다. 두 타입 변경은 개발 DB에 값이 없음을 확인했다(11/05, 0행).

### 검사

`checks.list_question_problems`가 카탈로그를 읽을 때마다 돈다(문제가 있으면 읽기 실패). 계획서 「검사」 항목을 모두 넣었고, 묻는 칼럼(ON_DEMAND·NOTICE_SPECIFIC 93개)마다 질문이 있어 「질문 없음」 목록은 필요 없었다.

### 엔진 버전

올리지 않았다. 엔진은 카탈로그에서 분류만 읽고(-392), 바뀐 칼럼 타입·선택지·노출 조건·질문을 읽지 않는다. 바뀐 칼럼을 읽는 공개 규칙도 없어 같은 입력의 판정 결과가 그대로다(카탈로그 README 「고치는 순서」 4번의 「판정에 영향을 주는 변경」이 아님).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`: `.venv/Scripts/python.exe -m pytest -q` | 성공. 1150 통과, 38 건너뜀(모두 `TEST_DATABASE_URL`이 필요한 DB 시험) |
| `ai/`: `pytest tests/catalog` | 성공. 새 `test_questions.py` 7개(개수·검토 후보 없음·지역 두 칸·선행·공고 지역 조건·LIST ↔ 정수 실패·검토 후보 칼럼·선행 짝·자리 표시자·선택지 없음 실패) |
| `ai/`: `ruff check .`, `ruff format --check .` | 성공 |
| `backend/`: `./gradlew build` | 성공. 시험 972개 실패 0(BE 복사본 읽기, 새 마이그레이션, `MemberProfileMigrationTest`·`ColumnCatalogFileReaderTest`) |
| 원본 대조 | FE 목록 113개와 질문 코드·선행 관계가 같다(변환 스크립트가 FE 목록에서 만듦). 엑셀 116행이 모두 질문에 들어갔다(시·군·구 3행은 지역 질문 둘째 칸) |

- 생략·실행 불가 항목과 이유: 개발 서버 확인은 배포 전이라 하지 않았다(마이그레이션은 값이 없는 두 칼럼만 바꾼다).
- 최신 기준 브랜치 반영 여부: develop `84a81c8`에서 시작했다. 커밋 뒤 push 전에 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」. 완료 기준의 「질문 116개」는 질문 113개(엑셀 116행)로 채웠다(시·군·구 3행은 지역 질문 둘째 칸).
- 남은 작업·위험:
  - -309: A22·A23이 이 정의를 읽는다. `pending` 질문(Q22)은 내리지 않는다. 표시 조건 `EQ_NOTICE_REGION`·`GT`를 거르는 구현, 자리 표시자 바꾸기, 칼럼 없는 선행 …p의 처리(저장하지 않음)가 남는다.
  - -456: Q22 14개의 `field_keys`와 사람별·합친 값(`parents-together`) 모양을 정하면 `pending`을 지운다.
  - 제안 선택지 4개(`non_housing_residence_type`·`vulnerable_housing_type`·`joblink_identity_type`·`redevelopment_priority_rank`)는 공고 원문 대조 뒤 확정하고, 확정하면 프로필 칼럼 2개에 DB CHECK를 새 파일로 더한다.
  - FE(은진님, -201): 선택지를 카탈로그 코드로 바꾸고, Q10-2는 여러 개 고르기, Q12-4는 숫자, Q11-6은 예/아니오, Q21-6은 기간 목록이다. 이유 문구는 `{판정 조건}` 자리가 BE에서 바뀐다.
  - 노션(지영): 명세 「BE 확인 필요」 2·3·6·13·16·20·33·40번 답과 카탈로그 문서(1.1.0 질문 목록)를 고친다.
  - 알릴 것(초안):
    - 은진님: 「추가 질문 113개를 카탈로그 파일(`questions[]`)로 옮겼어요. 질문 코드·문구는 Figma(`mockCatalog.json`) 그대로이고, 선택지는 카탈로그 코드를 써요. 다르게 정한 것: Q10-2 여러 개 고르기, Q12-4 숫자(통보 순위), Q11-6 예/아니오, Q21-6 기간 목록(시작일·종료일). 대상은 칼럼 기준이라 Q07-1 부모, Q08-3·Q22-12 세대원이에요. Q05-1은 엑셀대로 모름을 허용해요.」
    - 석호님·가은님(BE): 「카탈로그 1.1.0이에요. `national_merit_mpva_rank`는 integer, `long_jeonse_minus_exception`은 boolean으로 바꾸는 마이그레이션이 있어요(값이 없는 칼럼). 쪽방 등 선택지 2개는 허용 코드로 읽지만 DB CHECK는 아직 없어요.」
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 허락을 받는다. 머지는 사람이 한다.

## 부록. 질문 113개 대응표

| 코드 | 칼럼 | 입력 | 대상 | 저장 | 모름 | 표시 조건 / 선행 |
| --- | --- | --- | --- | --- | --- | --- |
| Q01-1 | `residence_start_date` | DATE | SELF | PROFILE | ○ | residence_sigungu EQ_NOTICE_REGION SIGUNGU |
| Q01-2 | `sido_residence_start_date` | DATE | SELF | PROFILE | ○ | residence_sido EQ_NOTICE_REGION SIDO |
| Q02-1 | `workplace_sido`, `workplace_sigungu` | REGION | SELF | PROFILE | ○ | applicant_monthly_income GT 0 |
| Q03-1 | `university_location_sido`, `university_location_sigungu` | REGION | SELF | PROFILE | ✕ | is_university_student EQ True |
| Q03-2 | `university_school_type` | SINGLE_CHOICE | SELF | PROFILE | ✕ | is_university_student EQ True |
| Q04-2 | `last_school_type` | SINGLE_CHOICE | SELF | PROFILE | ○ | is_job_seeker EQ True |
| Q05-1 | `household_members` | LIST | HOUSEHOLD_MEMBER | PROFILE | ○ | has_co_registered_members EQ True |
| Q06-1p | (선행, 저장 안 함) | YES_NO | SELF | PROFILE | ○ | 열면 Q06-1 |
| Q06-1 | `last_house_disposal_date` | DATE | SELF | PROFILE | ○ | 선행 Q06-1p |
| Q07-1 | `senior_parent_support_start_date` | DATE | PARENT | PROFILE | ○ | co_registered_relations CONTAINS_ANY PARENT,GRANDPARENT,SPOUSE_PARENT_OR_GRANDPARENT |
| Q08-1 | `disability_severity` | SINGLE_CHOICE | SELF | PROFILE | ○ | registered_disabled_relations CONTAINS_ANY SELF |
| Q08-2 | `is_severely_disabled_employment_act` | YES_NO | SELF | PROFILE | ○ | registered_disabled_relations CONTAINS_ANY SELF |
| Q08-3 | `household_has_wheelchair_user` | YES_NO | HOUSEHOLD_MEMBER | PROFILE | ○ | registered_disabled_relations CONTAINS_ANY SELF,SPOUSE,CHILD,PARENT,GRANDPARENT,SPOUSE_PARENT_OR_GRANDPARENT,GRANDCHILD |
| Q08-4 | `resides_in_disability_facility` | YES_NO | SELF | PROFILE | ○ | registered_disabled_relations CONTAINS_ANY SELF |
| Q09-1 | `spouse_owns_house` | YES_NO | SPOUSE | PROFILE | ○ | is_married_or_engaged EQ True 그리고 household_member_owns_house EQ True |
| Q09-2 | `spouse_disability_type` | SINGLE_CHOICE | SPOUSE | PROFILE | ○ | registered_disabled_relations CONTAINS_ANY SPOUSE |
| Q09-3p | (선행, 저장 안 함) | YES_NO | SPOUSE | PROFILE | ○ | is_married_or_engaged EQ True / 열면 Q09-3 |
| Q09-3 | `spouse_subscription_payment_count` | NUMBER | SPOUSE | PROFILE | ○ | 선행 Q09-3p |
| Q09-4 | `spouse_residence_sigungu` | REGION | SPOUSE | PROFILE | ○ | is_married_or_engaged EQ True |
| Q09-5 | `spouse_workplace_sigungu` | REGION | SPOUSE | PROFILE | ○ | is_married_or_engaged EQ True 그리고 spouse_has_income EQ True |
| Q09-6p | (선행, 저장 안 함) | YES_NO | SPOUSE | PROFILE | ○ | is_married_or_engaged EQ True / 열면 Q09-6 |
| Q09-6 | `spouse_residence_start_date` | DATE | SPOUSE | PROFILE | ○ | 선행 Q09-6p |
| Q10-2 | `parents_recipient_status` | MULTI_CHOICE | PARENT | PROFILE | ○ | 열면 Q10-3 |
| Q10-3 | `parents_recipient_benefit_types` | MULTI_CHOICE | PARENT | PROFILE | ○ | 선행 Q10-2 |
| Q10-4 | `parents_residence_sido`, `parents_residence_sigungu` | REGION | PARENT | PROFILE | ○ |  |
| Q11-1p | (선행, 저장 안 함) | YES_NO | SELF | PROFILE | ○ | 열면 Q11-1 |
| Q11-1 | `existing_same_type_contract_sigungu` | REGION | SELF | PROFILE | ○ | 선행 Q11-1p |
| Q11-2p | (선행, 저장 안 함) | YES_NO | SELF | PROFILE | ○ | 열면 Q11-2 |
| Q11-2 | `last_national_rental_contract_date` | DATE | SELF | PROFILE | ○ | 선행 Q11-2p |
| Q11-3p | (선행, 저장 안 함) | YES_NO | SELF | PROFILE | ○ | 열면 Q11-3 |
| Q11-3 | `last_long_jeonse_contract_date` | DATE | SELF | PROFILE | ○ | 선행 Q11-3p |
| Q11-4p | (선행, 저장 안 함) | YES_NO | SELF | PROFILE | ○ | 열면 Q11-4 |
| Q11-4 | `last_gh_integrated_rental_contract_date` | DATE | SELF | PROFILE | ○ | 선행 Q11-4p |
| Q11-5 | `rental_move_reason` | SINGLE_CHOICE | SELF | PROFILE | ○ |  |
| Q11-6 | `long_jeonse_minus_exception` | YES_NO | SELF | PROFILE | ○ |  |
| Q11-7 | `subscription_account_used_for_winning` | YES_NO | SELF | PROFILE | ○ | has_subscription_account EQ True |
| Q12-1 | `is_national_merit` | YES_NO | SELF | PROFILE | ○ | 열면 Q12-2,Q12-3 |
| Q12-2 | `national_merit_category` | SINGLE_CHOICE | SELF | PROFILE | ○ | 선행 Q12-1 |
| Q12-3 | `national_merit_injury_grade` | SINGLE_CHOICE | SELF | PROFILE | ○ | 선행 Q12-1 |
| Q12-4 | `national_merit_mpva_rank` | NUMBER | SELF | PROFILE | ○ | is_national_merit EQ True |
| Q12-5 | `is_independence_merit` | YES_NO | SELF | PROFILE | ○ |  |
| Q12-6 | `is_returned_pow` | YES_NO | SELF | PROFILE | ○ |  |
| Q12-7 | `is_long_term_discharged_veteran` | YES_NO | SELF | PROFILE | ○ |  |
| Q12-8 | `is_injured_discharged_veteran` | YES_NO | SELF | PROFILE | ○ |  |
| Q13-1 | `is_comfort_woman_victim` | YES_NO | SELF | PROFILE | ○ |  |
| Q13-2 | `is_abductee_victim` | YES_NO | SELF | PROFILE | ○ |  |
| Q13-3 | `is_crime_victim` | YES_NO | SELF | PROFILE | ○ |  |
| Q13-4 | `is_sexual_violence_victim` | YES_NO | SELF | PROFILE | ○ |  |
| Q13-5 | `is_domestic_violence_victim` | YES_NO | SELF | PROFILE | ○ |  |
| Q14-1 | `is_child_welfare_facility_leaver` | YES_NO | SELF | PROFILE | ○ | 열면 Q14-2 |
| Q14-2 | `child_welfare_facility_leave_date` | DATE | SELF | PROFILE | ○ | 선행 Q14-1 |
| Q14-3 | `is_youth_welfare_facility_leaver` | YES_NO | SELF | PROFILE | ○ | 열면 Q14-4 |
| Q14-4 | `youth_welfare_facility_stay_months` | NUMBER | SELF | PROFILE | ○ | 선행 Q14-3 |
| Q14-5 | `is_child_headed_household` | YES_NO | SELF | PROFILE | ○ |  |
| Q14-6 | `is_foster_care_family` | YES_NO | SELF | PROFILE | ○ |  |
| Q14-7 | `is_grandparent_headed_family` | YES_NO | SELF | PROFILE | ○ |  |
| Q14-8 | `minor_head_exception_type` | SINGLE_CHOICE | SELF | PROFILE | ✕ |  |
| Q15-1 | `has_housing_vulnerable_certificate` | YES_NO | SELF | PROFILE | ○ |  |
| Q15-2 | `is_vinyl_house_resident` | YES_NO | SELF | PROFILE | ○ |  |
| Q15-3 | `is_demolition_or_disaster_relocatee` | YES_NO | SELF | PROFILE | ○ |  |
| Q15-4 | `is_unlicensed_building_tenant_compensated` | YES_NO | SELF | PROFILE | ○ |  |
| Q15-5 | `is_permanent_rental_disqualified_leaver` | YES_NO | SELF | PROFILE | ○ |  |
| Q15-6 | `is_permanent_rental_need_recognized` | YES_NO | SELF | PROFILE | ○ |  |
| Q15-7p | (선행, 저장 안 함) | YES_NO | SELF | PROFILE | ○ | 열면 Q15-7 |
| Q15-7 | `non_housing_residence_type` | SINGLE_CHOICE | SELF | PROFILE | ○ | 선행 Q15-7p |
| Q15-8p | (선행, 저장 안 함) | YES_NO | SELF | PROFILE | ○ | 열면 Q15-8,Q15-9 |
| Q15-8 | `vulnerable_housing_type` | SINGLE_CHOICE | SELF | PROFILE | ○ | 선행 Q15-8p |
| Q15-9 | `vulnerable_housing_start_date` | DATE | SELF | PROFILE | ○ | 선행 Q15-8p |
| Q16-1 | `is_sme_worker` | YES_NO | SELF | PROFILE | ○ | 열면 Q16-2 |
| Q16-2 | `sme_employment_months` | NUMBER | SELF | PROFILE | ○ | 선행 Q16-1 |
| Q16-3 | `is_sme_manufacturing_worker` | YES_NO | SELF | PROFILE | ○ |  |
| Q16-4 | `has_sme_long_tenure_certificate` | YES_NO | SELF | PROFILE | ○ |  |
| Q16-5 | `is_non_regular_worker` | YES_NO | SELF | PROFILE | ○ |  |
| Q16-6 | `is_construction_worker_1yr` | YES_NO | SELF | PROFILE | ○ | 열면 Q16-7,Q16-8 |
| Q16-7 | `construction_mutual_aid_period` | NUMBER | SELF | PROFILE | ○ | 선행 Q16-6 |
| Q16-8 | `construction_daily_worker_insured_period` | NUMBER | SELF | PROFILE | ○ | 선행 Q16-6 |
| Q16-9 | `is_artist` | YES_NO | SELF | PROFILE | ○ |  |
| Q16-10 | `is_germany_dispatched_worker` | YES_NO | SELF | PROFILE | ○ |  |
| Q16-11 | `is_coal_miner` | YES_NO | SELF | PROFILE | ○ |  |
| Q17-1 | `is_unemployment_benefit_eligible` | YES_NO | SELF | PROFILE | ○ |  |
| Q17-2 | `retirement_date` | DATE | SELF | PROFILE | ○ |  |
| Q18-1 | `is_north_korean_defector` | YES_NO | SELF | PROFILE | ○ |  |
| Q18-2 | `is_long_term_overseas_korean_returnee` | YES_NO | SELF | PROFILE | ○ |  |
| Q18-3 | `long_term_care_grade` | SINGLE_CHOICE | SELF | PROFILE | ○ |  |
| Q19-1 | `children[].is_adopted` | YES_NO | CHILD | PROFILE | ✕ | has_children EQ True / 열면 Q19-2 |
| Q19-2 | `children[].adoption_date` | DATE | CHILD | PROFILE | ✕ | 선행 Q19-1 |
| Q19-3 | `children[].is_from_previous_marriage` | YES_NO | CHILD | PROFILE | ✕ | has_children EQ True |
| Q19-4 | `children[].is_legitimated_out_of_wedlock` | YES_NO | CHILD | PROFILE | ○ | has_children EQ True |
| Q21-1 | `children[].is_enrolled_seoha_elementary` | YES_NO | CHILD | NOTICE_ONLY | ○ |  |
| Q21-2 | `is_sh_low_income_newlywed_designated` | YES_NO | SELF | NOTICE_ONLY | ○ |  |
| Q21-3 | `joblink_identity_type` | SINGLE_CHOICE | SELF | NOTICE_ONLY | ✕ |  |
| Q21-4 | `willing_to_join_support_programs` | YES_NO | SELF | NOTICE_ONLY | ✕ |  |
| Q21-5 | `redevelopment_priority_rank` | SINGLE_CHOICE | SELF | NOTICE_ONLY | ○ |  |
| Q21-6 | `district_residence_periods` | LIST | SELF | NOTICE_ONLY | ○ |  |
| Q21-7 | `is_heir_of_deceased_priority_target` | YES_NO | SELF | NOTICE_ONLY | ○ |  |
| Q21-8 | `is_industrial_complex_worker` | YES_NO | SELF | NOTICE_ONLY | ○ |  |
| Q21-9 | `is_non_affiliated_worker_1yr` | YES_NO | SELF | NOTICE_ONLY | ○ |  |
| Q21-10 | `has_received_priority_supply_elsewhere` | YES_NO | SELF | NOTICE_ONLY | ○ |  |
| Q22-1 | (대기 -456) | AMOUNT | PARENT | PROFILE | ○ |  |
| Q22-2 | (대기 -456) | AMOUNT | PARENT | PROFILE | ○ |  |
| Q22-3p | (대기 -456) | YES_NO | PARENT | PROFILE | ○ | 열면 Q22-3 |
| Q22-3 | (대기 -456) | AMOUNT | PARENT | PROFILE | ○ | 선행 Q22-3p |
| Q22-4 | (대기 -456) | YES_NO | PARENT | PROFILE | ○ |  |
| Q22-6 | (대기 -456) | AMOUNT | SPOUSE | PROFILE | ○ |  |
| Q22-7p | (대기 -456) | YES_NO | SPOUSE | PROFILE | ○ | 열면 Q22-7 |
| Q22-7 | (대기 -456) | AMOUNT | SPOUSE | PROFILE | ○ | 선행 Q22-7p |
| Q22-8 | (대기 -456) | AMOUNT | HOUSEHOLD_MEMBER | PROFILE | ○ |  |
| Q22-9 | (대기 -456) | AMOUNT | HOUSEHOLD_MEMBER | PROFILE | ○ |  |
| Q22-10p | (대기 -456) | YES_NO | HOUSEHOLD_MEMBER | PROFILE | ○ | 열면 Q22-10 |
| Q22-10 | (대기 -456) | AMOUNT | HOUSEHOLD_MEMBER | PROFILE | ○ | 선행 Q22-10p |
| Q22-11 | (대기 -456) | YES_NO | HOUSEHOLD_MEMBER | PROFILE | ○ |  |
| Q22-12 | (대기 -456) | YES_NO | HOUSEHOLD_MEMBER | PROFILE | ○ |  |
| Q23-1 | `subscription_account_type` | SINGLE_CHOICE | SELF | PROFILE | ○ | has_subscription_account EQ True |
