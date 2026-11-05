# S15P31A303-447 — 코드 칼럼 선택지 정하기와 DB 허용 값 CHECK

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-447
- 브랜치: `feat/S15P31A303-447-code-column-options`
- 계획서: [S15P31A303-447-code-column-options.md](../../plan/ai/S15P31A303-447-code-column-options.md)
- 한 줄 요약:
  - 2절·공고 전용 코드 칼럼 18개 중 12개에 선택지 초안(코드·화면 문구)을 넣었다.
  - 선택지 구분을 정할 공고문 내용이 없는 6개는 비웠다.
  - 선택지 「해당 없음」은 `ANSWERED`로 둔다. 하나 고르는 칼럼은 코드 `NONE`, 여러 개 고르는 칼럼은 빈 목록 특수 답이다(D5).
  - BE는 코드 하나짜리(ENUM)도 허용 코드를 읽어 검사한다.
  - 근거는 카탈로그에 두지 않는다. 공고를 열 때 그 공고 규칙의 근거 조항으로 보여 준다.
  - 2-4 7개를 검토 후보로 되돌렸다. 저장 위치는 남겨 BE 명단은 114개 그대로다(D6). `parents_family_status`는 묻지 않아 이번 대상에서 뺐다.
  - 선택지 12개를 지영 확인으로 확정하고, 같은 코드로 DB 허용 값 CHECK를 걸었다(마이그레이션 `V202611051105`). MR은 하나(!192)로 합쳤다(D4 수정).

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/catalog/models.py` | `ValueSpec.option_labels`(코드 → 화면 문구) |
| `ai/src/oinkoink_ai/catalog/models.py`·`checks.py`(D6) | 검토 후보도 저장 위치를 가질 수 있다(`STORED_CATEGORIES`). `ON_DEMAND` 절은 2-1~2-3으로 되돌림 |
| `ai/src/oinkoink_ai/catalog/checks.py` | `_list_option_problems`: 코드 모양(대문자 SNAKE_CASE)·겹침, 문구 키 = 코드 순서, 특수 답 값 ⊂ 선택지 코드 |
| `ai/src/oinkoink_ai/catalog/column_catalog.json` | 1.0.1 → 1.0.2. 12개 칼럼에 `options`·`option_labels`. 4개 칼럼에 `NONE`(해당 없음), `parents_recipient_status`에 빈 목록 특수 답. 2-4 7개 분류 `REVIEW_CANDIDATE`(저장 위치 유지) |
| `ai/src/oinkoink_ai/catalog/README.md` | `option_labels` 칸, 「코드 칼럼 선택지」 규칙(근거가 어디서 오는지, 「해당 없음」 포함), 선택지를 비운 칼럼 표, 2-4 검토 후보 절, 버전 이력 |
| `backend/src/main/resources/catalog/column-catalog.json` | export로 다시 만든 BE 복사본 |
| `backend/src/main/resources/db/migration/V202611051105__add_profile_code_checks.sql` | 확정한 코드 칼럼 12개의 허용 값 CHECK(`ck_mpe__<칼럼>_codes` 8개, `ck_mpc__<칼럼>_codes` 4개)와 `COMMENT ON` |
| `backend/.../member/infrastructure/catalog/ColumnCatalogFileReader.java` | `ENUM`의 `options`도 `ProfileField.codes`로 읽는다(타입은 `TEXT` 그대로) |
| `backend/.../member/domain/profile/ProfileField.java` | `allowsCode(code)`: 허용 코드가 없으면 모두 받고, 있으면 그중 하나만 받는다 |
| `backend/.../member/domain/profile/OnboardingProfile.java` | 목록 검사와 글자(`TEXT`) 검사가 같은 `allowsCode`를 쓴다 |
| 테스트 | `MemberProfileMigrationTest.codeColumnsAcceptOnlyCatalogCodes`(카탈로그 코드 전부 저장, 밖 코드 거부), `test_column_catalog.py`(선택지를 채운·비운 칼럼, 해당 없음, 2-4 검토 후보·필요할 때 받는 정보 83개, 깨진 카탈로그 3종), `ColumnCatalogFileReaderTest`, `OnboardingProfileTest` |

## 3. 코드

### 근거는 카탈로그에 두지 않는다(D3)

처음에는 칼럼마다 근거 칸(`option_source`)을 두고 공고 조항 id를 적었다. 11/05 지영님이 바로잡아 이 칸을 뺐다.

근거는 미리 저장하는 것이 아니다. 사용자가 공고를 열 때 그 공고의 공고문에서 나온 근거를 보여 준다. AI 쪽에 이미 있는 흐름이다.

1. 추출이 공고문에서 규칙을 만들 때 규칙마다 근거 조항을 단다(`Rule.evidence_clause_ids` → `source_evidence`).
2. 판정 응답이 근거를 단다.
   - 조건·가점·순위: `evidence_clause_ids`
   - 물을 칸: `fields_to_ask[].for_rule_ids` → 규칙의 근거
3. BE가 A7(`/me/assessments/{assessmentId}/evidences`)·A8(`/notices/{noticeId}/evidences`)로 보여 준다.

그래서 추가 질문(-309)의 근거도 「이 질문을 부른 공고 규칙의 근거 조항」이다. 카탈로그는 코드·문구만 정하고, 공고 규칙이 그 코드로 비교한다. 공고문 구분을 이 코드로 옮기는 일은 추출(-415)이 한다.

### 선택지를 정한 방법

- 개발 DB(`ssh oinkoink-dev`, 읽기 전용 트랜잭션)의 공고 9건 조항 원문(`source_evidence.source_text`)을 칼럼별 낱말로 검색했다. 공고문에 나오는 구분을 코드로 옮겼다. 법령은 쓰지 않았다.
- 저장소 표본 공고(`ai/tests/fixtures/`)와 PoC 폴더도 같이 찾았다. 일자리연계형·안양 냉천지구 공고는 목록 제목만 있고 공고문이 없었다.
- 아래 표의 「참고한 공고」는 확인을 돕는 메모다. 카탈로그에는 저장하지 않았다.

### 확인할 선택지 초안(18개 + D6에서 뺀 1개)

11/05 지영님이 이 표와 아래 4가지를 추천안대로 확정했다. 선택지가 있는 12개는 `unconfirmed`에서 `value`를 뺐고 DB CHECK를 걸었다.

| # | 칼럼 | 코드 → 문구 | 참고한 공고 |
| --- | --- | --- | --- |
| 1 | `disability_severity` 장애 정도 | `SEVERE` 장애의 정도가 심한 장애인 · `NOT_SEVERE` 장애의 정도가 심하지 않은 장애인 | 김제하동 국민임대 공고문 18쪽 |
| 2 | `spouse_disability_type` 배우자 장애 유형 | `INTELLECTUAL` 지적장애 · `MENTAL` 정신장애 · `SEVERE_BRAIN_LESION` 장애의 정도가 심한 뇌병변장애 · `OTHER` 그 밖의 장애 | 2026년 2차 행복주택(SH) 공고문 31쪽 |
| 3 | `parents_recipient_status` 부모 수급·차상위·한부모(여러 개) | `RECIPIENT` 수급자 · `NEAR_POOR` 차상위계층 · `SINGLE_PARENT` 지원대상 한부모가족 · 특수 답 「해당 없음」 = 빈 목록 | 제주 청년 매입임대 공고문 3쪽 |
| 4 | `parents_recipient_benefit_types` 부모 급여 종류(여러 개) | `LIVELIHOOD` 생계급여 · `MEDICAL` 의료급여 · `HOUSING` 주거급여 · `EDUCATION` 교육급여 | 제주 청년 매입임대 공고문 4쪽 |
| 5 | `subscription_account_type` 청약통장 종류 | `COMPREHENSIVE_SAVINGS` 주택청약종합저축 · `SUBSCRIPTION_SAVINGS` 청약저축 · `SUBSCRIPTION_DEPOSIT` 청약예금 · `SUBSCRIPTION_INSTALLMENT` 청약부금 | 공주시 국민임대 공고문 2쪽 |
| 6 | `rental_move_reason` 감점 배제 사유 | `CHILDBIRTH` 출산 · `ELDERLY_PARENT_SUPPORT` 노부모 부양 · `HOUSEHOLD_MEMBER_DEATH` 가구원 사망 · `OTHER_HOUSEHOLD_CHANGE` 그 밖의 사유로 가구원 수가 바뀜 · `NONE` 해당 없음 | 공주시 국민임대 공고문 8쪽 |
| 7 | `long_jeonse_minus_exception` 재당첨 감점 예외 | 비움 | 없음 |
| 8 | `university_school_type` 대학 유형 | `UNIVERSITY` 대학(산업·교육·기술대학 포함) · `JUNIOR_COLLEGE` 전문대학 · `TECHNICAL_SCHOOL` 전공대학 · `POLYTECHNIC` 기능대학 · `REMOTE_UNIVERSITY` 원격대학 · `CORPORATE_UNIVERSITY` 사내대학 · `GRADUATE_SCHOOL` 대학원·대학원대학 · `CREDIT_BANK` 학점은행제 | 청년 전세임대 공고문 2쪽, 2차 행복주택 공고문 24쪽 |
| 9 | `last_school_type` 최종 졸업·중퇴 학교 | `HIGH_SCHOOL` 고등학교·고등기술학교(방송통신·특수·대안학교, 검정고시 포함) · 8번의 대학 코드 8개 · `FOREIGN_UNIVERSITY` 해외 대학 · `FOREIGN_HIGH_SCHOOL` 해외 고등학교 · `MIDDLE_SCHOOL` 중학교 | 제주 청년 매입임대 Q&A 3쪽, 2차 행복주택 공고문 24쪽 |
| 10 | `parents_family_status` 부모 생존·혼인 관계 — **D6에서 대상 제외, 카탈로그에 넣지 않음.** 다시 물을 때 쓸 초안 | `BOTH_LIVING` 부모 모두 계심 · `FATHER_DECEASED` 부 사망 · `MOTHER_DECEASED` 모 사망 · `BOTH_DECEASED` 부모 모두 사망 · `DIVORCED` 부모 이혼 · `DIVORCED_THEN_DECEASED` 이혼 후 사망 · `REMARRIED` 이혼(사망) 후 재혼 · `NEVER_MARRIED` 부모 비혼 | 제주 청년 매입임대 Q&A 1쪽 |
| 11 | `national_merit_category` 국가유공자 등 구분 | `NATIONAL_MERIT` 국가유공자 · `VETERANS_COMPENSATION` 보훈보상대상자 · `MAY_18_MERIT` 5·18민주유공자 · `SPECIAL_MISSION_MERIT` 특수임무유공자 · `MILITARY_POLICE_EQUIVALENT` 국가유공자에 준하는 군경 · `WAR_VETERAN` 참전유공자 · `AGENT_ORANGE` 고엽제후유의증환자 | 김제하동 국민임대 공고문 11·13쪽 |
| 12 | `national_merit_injury_grade` 상이·장해 등급 | `GRADE_1`~`GRADE_7` 상이 1~7급 · `NONE` 해당 없음 | 2차 행복주택 공고문 41쪽, 제주 청년 매입임대 공고문 16쪽 |
| 13 | `national_merit_mpva_rank` 보훈부 통보 순위 | 비움 | 없음 |
| 14 | `minor_head_exception_type` 미성년 세대주 예외 | `HAS_CHILD` 자녀가 있는 미성년 세대주 · `SUPPORTS_SIBLINGS` 형제자매를 부양하는 미성년 세대주 · `FOREIGN_PARENT_SINGLE_PARENT` 부 또는 모가 외국인인 한부모가족의 미성년 자녀 세대주 · `NONE` 해당 없음 | 든든주택 공고문 2쪽 |
| 15 | `non_housing_residence_type` 비주택 거주 유형 | 비움 | 없음 |
| 16 | `vulnerable_housing_type` 주거취약 거처 유형 | 비움 | 없음 |
| 17 | `long_term_care_grade` 노인장기요양 등급 | `GRADE_1`~`GRADE_5` 1~5등급 · `COGNITIVE_SUPPORT` 인지지원등급 · `NONE` 해당 없음 | 없음(등급 이름이 정해져 있어 넣음) |
| 18 | `joblink_identity_type` 일자리연계형 신분요건 | 비움 | 없음(공고문 없음) |
| 19 | `redevelopment_priority_rank` 냉천지구 우선공급 순위 | 비움 | 없음(공고문 없음) |

### 확인할 때 같이 볼 것

- 공고문에 직접 적히지 않은 코드: 2의 `OTHER`, 6의 `OTHER_HOUSEHOLD_CHANGE`. 공고문의 「~ 등」·「~인 경우에는」에 해당하지 않는 경우를 고를 칸이 없어 넣었다.
- 8·9의 대학 코드: 공고마다 인정 학교가 다르다. 예를 들어 원격대학은 청년 전세임대·행복주택에서는 제외되고, 제주 청년 매입임대 Q&A에서는 인정된다. 그래서 학교를 하나로 묶지 않고 나눴다. 공고별 인정 여부는 그 공고 규칙이 정한다.
- 11 `national_merit_category`: 확인할 것이 두 가지다.
  - 「그 유족」은 코드로 두지 않았다. 본인이 유족인지 칸이 따로 필요한지 확인해야 한다.
  - 독립유공자는 9건 공고문에 없어 넣지 않았다.
- 12 `national_merit_injury_grade`: 공고문에는 5·18 부상자 신체장해등급(1~14급)과 고엽제 장애등급도 나온다. 상이 1~7급과 등급 체계가 달라 이번 초안에서 뺐다.
- 3 `parents_recipient_status`의 `SINGLE_PARENT`: 공고문은 한부모가족 1순위를 신청자 본인 기준으로 본다. 부모 쪽 한부모 자격이 판정에 쓰이는지 확인해야 한다.
- 「해당 없음」(`NONE`·빈 목록)은 다음 절에 따로 적었다.

### 선택지 「해당 없음」(D5, 11/05 결정)

Jira 본문 「(11/05 추가)」(FE 추가 질문 API 초안 -417, 노션 「BE 확인 필요」 22번)에서 온 결정이다.

- 응답 상태는 `ANSWERED`다. 「해당 없음」은 대상(나·부모)은 있고 그 속성이 없다는 답이다.
  - `NOT_APPLICABLE`로 두면 엔진이 그 조건을 빼고 판정한다(-270 D5, -414).
  - 그러면 「예외 없는 미성년 세대주는 신청 불가」나 「과거 계약 감점」이 빠진다.
- 하나 고르는 칼럼 4개는 코드 `NONE`(문구 「해당 없음」)을 선택지 끝에 더했다.
  - 대상: `rental_move_reason`·`national_merit_injury_grade`·`minor_head_exception_type`·`long_term_care_grade`
  - DB가 「`ANSWERED`면 값이 있다」를 검사해서 빈 값으로 저장할 수 없다. 그래서 `NONE`은 허용 코드이고 DB CHECK에도 들어간다.
- 여러 개 고르는 `parents_recipient_status`(Q10-2)는 기존 `special_answers`에 `{label: 해당 없음, value: [], state: ANSWERED}`를 더했다.
  - 온보딩 7-2 「없음」과 같은 모양이다. 처음에는 초안이라 `unconfirmed`에 `special_answers`를 적었고, 확정 뒤 뺐다.
- `exclusive`는 칸을 두지 않았다. 특수 답은 값 전체를 정하므로 다른 선택지와 같이 고를 수 없다.
  - 질문 정의(-454)가 A22 `options[]`를 만들 때 특수 답은 `exclusive: true`, 일반 선택지는 `false`로 내린다.
- 나머지 칼럼은 앞 질문이 거르거나(예: 청약통장이 있을 때만 통장 종류를 물음) 선택지 안에 이미 있다(`BOTH_LIVING`·`OTHER`). 선택지를 비운 6개는 채울 때 같이 정한다.
- FE 질문 번호 중 Q10-2(부모 수급 자격)·Q12-3(국가유공자 묶음)은 노션 명세에서 확인했다. Q11-5·Q14-8·Q21-5는 명세에 질문 목록이 없어 칼럼 뜻으로 맞췄다. -454에서 질문 목록(xlsx)과 대조한다.
- 검사를 더했다: 코드 칼럼의 특수 답 값은 선택지 코드 안에 있어야 한다.

### 2-4 7개를 검토 후보로 되돌림(D6, 11/05 결정)

노션 「BE 확인 필요」 33번. -446 D2에서 2-4 7개를 「필요할 때 받는 정보」(`ON_DEMAND`)로 옮겼는데, 노션 카탈로그는 아직 「검토 후보」라 표시를 맞췄다.

- 7개(`rent_to_income_ratio`·`dependent_siblings`·`household_income_recognized_amount`·`income_work_period`·`parents_family_status`·`is_private_rental_lessee`·`household_real_estate_value`)의 분류를 `REVIEW_CANDIDATE`로 바꿨다. 필요할 때 받는 정보는 90 → 83개다.
- DB 칼럼(-281 `member_profile_extra`)은 지우지 않으므로 저장 위치·타입은 남겼다.
  - 검사는 「묻지 않는 칼럼인데 저장 위치가 있다」를 오류로 봤다. 검토 후보는 저장 위치를 가질 수 있게 `STORED_CATEGORIES`를 두었다.
  - 결격·계산·절차·기업 칼럼에 저장 위치가 있으면 여전히 오류다(기존 깨진 카탈로그 테스트).
- BE 칼럼 명단(`ProfileCatalog`)은 저장 위치로 만들어지므로 114개 그대로다. `ColumnCatalogFileReaderTest`(바꾸지 않음)가 확인한다.
- `SECTIONS_BY_CATEGORY`의 `ON_DEMAND`는 -446 전처럼 2-1~2-3으로 되돌렸다.
- `parents_family_status`는 묻지 않으므로 선택지를 지웠다. 그래서 이번 대상은 18개, DB CHECK 후보는 16개다(선택지를 비운 4개를 빼면 12개에 걸었다). 위 표 10번의 초안은 다시 물을 때 쓴다.
- `dependent_siblings`는 정수(인원 수) 그대로다. 묻게 되면 숫자 하나로 묻는다(-454).
- 7개 칼럼의 메모(`note`)를 「검토 후보라 아직 묻지 않는다. 저장 위치만 남긴다」로 고쳤다.

### 확정과 DB 허용 값 CHECK(11/05)

지영님이 선택지 표와 아래 4가지를 추천안대로 확정했다.

| # | 무엇 | 확정 |
| --- | --- | --- |
| 1 | 공고문에 직접 안 적힌 `OTHER`(배우자 장애), `OTHER_HOUSEHOLD_CHANGE`(감점 배제) | 둔다 |
| 2 | 국가유공자 「그 유족」 | 코드를 더하지 않는다. 따로 나눠야 하는 공고가 나오면 코드와 마이그레이션을 더한다 |
| 3 | 5·18 신체장해등급·고엽제 장애등급 | 이번엔 상이 1~7급만 |
| 4 | 부모 쪽 `SINGLE_PARENT` | 둔다. 판정에 쓸지는 공고 규칙이 정한다 |

- 카탈로그: 선택지가 있는 12개의 `unconfirmed`에서 `value`를 뺐다. `parents_recipient_status`는 `special_answers`도 뺐다. 노출 조건 제안(`shown_when`)은 확인 대상이 아니라 남겼다. 버전은 머지 전이라 1.0.2 그대로다.
- 마이그레이션 `V202611051105__add_profile_code_checks.sql`: 카탈로그 JSON에서 코드를 읽어 만들었다.
  - 하나 고르는 칼럼: `CHECK (col IN (…))`
  - 목록 칼럼: `CHECK (col <@ ARRAY[…]::text[])`
  - 이름과 `COMMENT ON`은 온보딩 3개(`ck_mpb__…_codes`)와 같은 모양이다.
  - 값이 NULL이면 CHECK를 통과하고, NULL과 상태의 관계는 -281의 값-상태 CHECK가 본다. 2절 저장 경로가 아직 없어 기존 값과 부딪힐 일은 없다.
  - CHECK를 걸지 않은 것: 선택지를 비운 4개(`long_jeonse_minus_exception`·`national_merit_mpva_rank`·`non_housing_residence_type`·`vulnerable_housing_type`), 검토 후보 `parents_family_status`, 공고 전용 2개(DB 칼럼 아님).
- 테스트 `MemberProfileMigrationTest.codeColumnsAcceptOnlyCatalogCodes`: BE 명단(카탈로그)에서 허용 코드가 있는 추가 정보·체크리스트 칼럼을 모아 12개인지 본다. 칼럼마다 카탈로그 코드를 모두 저장해 보고, 밖 코드(`NOT_A_CODE`)는 DB가 거부하는지 본다. 카탈로그와 마이그레이션이 어긋나면 이 테스트가 실패한다.

### 계획과 달라진 것

- **근거 칸을 뺐다**(D3 수정). 계획서 D1·D3·할 일·검증을 고쳤다.
- **MR을 하나로 합쳤다(D4 수정).** 처음에는 ① 초안과 ② 확정·CHECK로 나누려 했으나, 지영님이 한 번에 하기로 바꿔 MR !192에 이어서 올린다.
- **「해당 없음」(D5)과 2-4 되돌리기(D6)를 더했다.** 처음 계획에 없던 결정이라 계획서에 D5·D6을 새로 적었다.
- **6개 칼럼은 선택지를 비웠다.** 계획서는 19개 모두 채운다고 했다. 구분을 정할 공고문 내용 없이 코드를 지어내면 확인할 대상이 아니라 추측이 되기 때문이다.
  - 장기요양 등급만은 등급 이름이 정해져 있어(Jira 본문 예시와 같다) 넣었다.
  - 비운 6개를 채우려면 해당 공고문이 있어야 한다. 일자리연계형·냉천지구는 GH·LH 사이트의 첨부 파일(PDF·HWP)을 받아야 한다. 이번에는 파일을 받지 않았다.

### BE 검사 연결(D2 A)

- 읽기 코드는 `ENUM`·`ENUM_LIST` 모두 `options`를 `ProfileField.codes`로 읽는다. `ENUM`은 저장 칼럼이 `varchar`라 타입은 `TEXT` 그대로다. 화면 문구(`option_labels`)는 BE가 읽지 않는다.
- 허용 판단은 `ProfileField.allowsCode` 하나로 모았다.
  - 온보딩 목록 검사와 글자 검사가 이것을 쓴다.
  - 추가 질문 저장(-309)도 같은 메서드를 쓰면 된다.
- 지금 2절 저장 경로가 없어서 당장 바뀌는 사용자 동작은 없다. 온보딩에는 코드 하나짜리 칼럼이 없다.

### 가독성 검토

- 바꾸기 전에는 `OnboardingProfile.normalizeCodes`의 조건 한 줄에 허용 판단이 섞여 있었다(`!field.codes().isEmpty() && !field.codes().contains(code)`). 「허용 코드가 비면 검사하지 않음」이라는 규칙이 이름 없이 숨어 있었다.
  - 이것을 `ProfileField.allowsCode`로 옮겨, 항목이 자기 허용 규칙을 말하게 했다.
  - 목록·글자 두 곳의 오류 문장은 `notAllowedCode` 하나로 만든다.
- 읽기 코드의 코드 타입 판단은 `CODE_TYPES` 상수로 이름을 붙였다. `TYPES` 표(카탈로그 타입 → 저장 타입)와 「선택지를 읽는 타입」이 다르다는 것을 드러내기 위해서다.
- 남은 한계: `OnboardingProfileTest`는 온보딩에 코드 하나짜리 칼럼이 없어, 글자 칼럼(`residence_sido`)에 허용 코드를 준 명단으로 검사한다. 실제 2절 칼럼으로 하는 검사는 -309 저장 경로가 생긴 뒤에 가능하다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .` | 통과 |
| `uv run ruff format --check .` | 통과(185 files already formatted) |
| `uv run python -m compileall -q src` | 통과 |
| `uv run pytest tests/catalog -q` | 22 passed |
| `uv run pytest -q` | 1081 passed, 38 skipped(develop 381df96 위) |
| `.\gradlew.bat build`(checkstyle·NullAway·test, Docker 29.6.1, Testcontainers PostgreSQL) | BUILD SUCCESSFUL. 테스트 512개, 실패 0(테스트 결과 XML 합계). 새 `MemberProfileMigrationTest.codeColumnsAcceptOnlyCatalogCodes`(마이그레이션 V202611051105 적용 뒤 12개 칼럼의 카탈로그 코드 저장·밖 코드 거부), 명단 114개(`readsOnlyProfileTableColumns`) 포함 |
| 근거 칸 | 카탈로그·BE 복사본에 `option_source`가 0건(`grep -c`) |

- 생략·실행 불가 항목과 이유: 없음. 마이그레이션은 Testcontainers(PostgreSQL)에서 Flyway로 적용해 `MemberProfileMigrationTest`로 확인했다. 개발 서버 DB에는 머지 뒤 배포 때 적용된다.
- 최신 기준 브랜치 반영 여부: develop `381df96` 위로 rebase한 뒤 위 검사를 돌렸다. develop의 가장 늦은 마이그레이션은 `V202611051100`이라 이 파일(`V202611051105`)이 뒤에 온다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「코드 칼럼마다 선택지 초안」·「확인된 칼럼에 DB CHECK」: 6개 칼럼은 구분을 정할 공고문이 없어 선택지와 CHECK가 없다. `parents_family_status`는 D6으로 대상에서 뺐다.
  - 「리뷰와 develop Merge」: 사람 몫.
- 남은 작업·위험:
  - 비운 6개는 공고문을 구하면 채울 수 있다.
  - 비운 칼럼 4개(프로필 표)는 선택지를 채울 때 새 마이그레이션으로 CHECK를 더한다.
  - 확정한 코드는 -309(저장)·-416(계산)·-415(추출 규칙)가 같이 쓴다. 코드를 바꾸면 카탈로그·마이그레이션·추출을 함께 고쳐야 한다.
  - 마이그레이션은 머지 뒤 개발 서버 배포 때 적용된다. 이 파일보다 늦은 버전이 develop에 먼저 머지되면 버전을 다시 올려야 한다(db/migration/README.md).
  - 2-4 검토 후보를 다시 묻게 되면 분류를 `ON_DEMAND`로 바꾸고 `parents_family_status` 선택지(위 표 10번)를 넣는다.
  - 온보딩 7-1 `welfare_qualifications` 「해당 없음」은 카탈로그 확정본대로 `NOT_APPLICABLE`이라 D5와 다르다. 7-1은 이번 범위가 아니라 고치지 않았다. 엔진에서 같은 문제가 생기는지는 -414에서 본다.
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 승인이 필요하다.
