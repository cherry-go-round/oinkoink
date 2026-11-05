# S15P31A303-414 — 판정 엔진 입력을 카탈로그 식별자로 전환하고 해당 없음 상태 추가

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-414
- 브랜치: `feat/S15P31A303-414-engine-catalog-input` (origin/develop `cfe616b`, -447 머지 뒤)
- 크기: 큼 (판정 API 계약 변경, 엔진·픽스처·평가셋 여러 곳)
- 완료 기준(티켓 본문):
  - [ ] 엔진이 카탈로그 식별자로 판정하고, 이름을 바꾼 182 정답·엔진 테스트 통과
  - [ ] 응답 상태 4종(ANSWERED·UNKNOWN·NOT_APPLICABLE·NOT_ANSWERED)이 섞이지 않고 서로 다른 결과로 이어진다(UNKNOWN·NOT_ANSWERED 표시 방식은 D4대로)
  - [ ] 대상별 칼럼과 `members[]` 연결 방식이 이 계획서에 정해지고 테스트로 확인된다(D3)
  - [ ] 카탈로그 README 「코드 칼럼 선택지」 절에 -447 선택지 방침이 있다(D8)
  - [ ] 리뷰와 develop Merge
- 선행: S15P31A303-413(완료). 머지 순서: 이 티켓 → S15P31A303-402(Blocks). 이 티켓 다음: S15P31A303-416.

## 왜 필요한가

엔진은 공고 규칙에 적힌 칸 이름(`{"user": "monthly_income"}`)으로 판정 요청의 `person.facts`를 찾는다. 규칙·정답·개발용 프로필(`minsu.json`)이 모두 임시 목록 `extract/columns.py`의 이름이라 서로는 맞지만, 온보딩이 저장하는 DB 칼럼(카탈로그 이름, 예: `applicant_monthly_income`)과는 다르다.

- -402가 DB 프로필로 요청을 만들면 키가 카탈로그 이름이 된다. 엔진이 그 이름을 못 읽으면 모든 칸이 미입력(NEEDS_INPUT)이 된다. 그래서 엔진을 먼저 바꾼다.
- 카탈로그는 응답 상태를 4종으로 둔다. 엔진은 값 있음·모름·미입력 3종만 알아서 「해당 없음」(앞 답 때문에 묻지 않음)을 미입력과 구분하지 못한다.

엔진 흐름(지금 코드):

1. `engine.judge()`가 0단계 걸러내기(`gate.py`) 뒤 `JudgmentContext`를 만든다.
2. 조건식의 `user`·`member`·`agg` 피연산자(`operands.py`)가 `Subject.get_fact(이름)`(`context.py`)으로 값을 읽는다. 값은 있음·빠짐·모름·판정 불가 4종(`values.py`)이다.
3. 비교(`evaluate.py` `_check_values`)는 값이 다 있으면 비교하고, 아니면 `build_value_outcome`으로 NEEDS_INPUT·NEEDS_REVIEW를 낸다. all·any 합치기(`_combine`)는 NOT_APPLICABLE을 빼고 본다. 규칙이 세대범위만 읽는데 그 세대범위가 0명이면 규칙이 NOT_APPLICABLE이다(`_is_not_applicable`, -270 D5).
4. 세대범위(`household.py`)는 `members[]`에서 관계 코드가 같은 사람을 고른다(정확히 같은 코드만).

엔진이 칸 이름을 직접 쓰는 곳은 세 곳뿐이고, 나머지는 규칙에 적힌 이름을 그대로 찾는다.

| 파일 | 지금 쓰는 이름 |
| --- | --- |
| `judgment/context.py` `_SELF_FIELDS` | 세대범위 안 본인 `owns_house` → `owns_house_self` |
| `judgment/applies.py` `_find_income_applies` | 본인 소득 `monthly_income` |
| `judgment/operands.py` `_resolve_derived` | 계산 값은 `household_size`만 |

옛 이름을 쓰는 데이터:

| 데이터 | 양 | 이 티켓에서 |
| --- | --- | --- |
| 판정 정답 `ai/tests/fixtures/judgment_cases` | 12건 | 요청·기대 응답을 카탈로그 이름으로 |
| 판정 API 픽스처 `ai/tests/fixtures/judgment_api` | 4쌍 | 같음 |
| 평가셋 `ai/eval/cases` | 6개 상품 77건 | 같음 |
| 엔진·API·평가 테스트 | 약 15개 파일 | 같음 |
| 샘플 추출 `ai/tests/fixtures/extraction_samples` | 4건 | 옛 이름 그대로 둠(D1) |
| 개발 서버 DB에 공개된 규칙(`assessment_rule.condition_json` 등) | 공고 전부 | 바꾸지 않음(D1) |

## 정할 것 — 설계 선택

### D1. DB에 이미 공개된 옛 이름 규칙 (본문 11/05 추가 36번)

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 판정할 때 바꿔 읽기 (추천)** | `judge()`가 걸러내기 뒤 번들의 추출 결과를 옛 이름 → 카탈로그 이름으로 바꾼 사본으로 판정한다. 이름만 바뀐 칸은 이름을 바꾸고, 모양이 바뀐 칸은 `칸 == 상수` 꼴만 같은 뜻의 카탈로그 조건으로 바꾼다. 아래 표에서 「판정 불가」로 적은 옛 칸은 판정 불가(`UNSUPPORTED`)로 읽는다 | 재추출(-415) 시점과 상관없이 -402를 낼 수 있다. 결과의 물을 칸·빠진 칸이 카탈로그 이름으로 나가 추가 질문(-309)·BE 칸 이름표와 맞는다. 한 파일에 모여 있어 재추출 뒤 지우기 쉽다 | 임시 코드가 생긴다. 변환표가 틀리면 판정이 틀린다(정답 테스트로 막는다) |
| B. 엔진 별칭 | `Subject.get_fact`가 옛 이름을 받으면 카탈로그 이름으로 찾는다(지금 `_SELF_FIELDS` 방식) | 코드가 가장 적다 | 결과에 옛 이름이 그대로 나가 BE·추가 질문이 옛 이름에 묶인다. 모양이 바뀐 칸은 다루지 못한다 |
| C. 바꾸지 않고 재추출 기다리기 | 엔진·정답만 카탈로그 이름으로 바꾼다. DB 규칙은 -415 재추출 뒤에 맞는다 | 임시 코드가 없다 | -414·-402·재추출을 한꺼번에 배포해야 하고, 그 전에는 판정을 연 상품도 전부 「정보 필요」가 된다. 일정이 재현님 작업에 묶인다 |

추천 이유: 엔진 본체와 정답은 카탈로그 이름만 알게 되고(완료 기준 1), 옛 이름은 들어오는 입구 한 곳에서만 다룬다. -415가 재추출을 끝내면 변환 파일과 테스트만 지우면 된다.

A안 변환표(규칙 쪽). 근거는 `ai/src/oinkoink_ai/catalog/README.md` 「임시 목록 → 카탈로그」.

| 옛 이름 | 카탈로그 | 바꾸는 방법 |
| --- | --- | --- |
| `monthly_income`(본인) | `applicant_monthly_income` | 이름 |
| `total_asset`(본인) | `applicant_total_assets` | 이름 |
| `car_value`(본인) | `applicant_car_value` | 이름 |
| `owns_house_self` | `owns_house` | 이름 |
| `is_householder` | `is_household_head` | 이름 |
| `graduation_or_dropout_date` | `graduation_date` | 이름 |
| `school_sido`·`school_sigungu` | `university_location_sido`·`university_location_sigungu` | 이름 |
| `dual_income` | `has_dual_income`(계산) | 이름 |
| `is_basic_livelihood`(본인) | `is_basic_livelihood_recipient`(계산) | 이름 |
| `is_near_poverty`(본인) | `is_near_poor`(계산) | 이름 |
| `single_parent_certified`(본인) | `is_single_parent_support_target`(계산) | 이름 |
| `study_work_status == "UNIVERSITY"` | `is_university_student == true` | 조건 |
| `study_work_status == "JOB_SEEKER"` | `is_job_seeker == true` | 조건 |
| `is_married == true` / `== false` | `is_married_or_engaged == true` 그리고 `is_engaged == false` / 그 부정 | 조건 |
| `family_type == COUPLE·ENGAGED·SINGLE` | `is_married_or_engaged`·`is_engaged` 조합 | 조건(구현 중 추가: 처음 표에는 판정 불가로 적었으나 카탈로그 README에 대응이 있어 D1 원칙대로 바꿔 읽는다) |
| `family_type == SINGLE_PARENT` | `is_single_parent == true`(계산) | 조건(같음) |
| 세대원 `same_registry` | 세대원 `is_resident_together` | 이름 |
| 세대원 `total_asset` | 세대원 `total_assets` | 이름(칸 자체는 -456이 더함) |
| 세대원 `monthly_income`·`car_value`·`owns_house` | 같은 이름 | 그대로(칸 자체는 -456이 더함) |
| 그 밖의 `study_work_status`·`family_type` 값, `is_housing_benefit`, `is_education_benefit`, 본인 `is_disabled`, `income_base_sido`·`income_base_sigungu`, 세대원 `alive`·`parents_divorced`·`lived_with_before_split`·`is_basic_livelihood` 등 수급 칸 | 같은 뜻의 칸이 카탈로그에 없거나 목록 포함 비교가 필요하다(조건식 `in`은 「값이 상수 목록 안에 있음」만 된다) | 판정 불가(`UNSUPPORTED`) |

- 샘플 추출 4건에서 센 옛 칸 꼴은 모두 `== 상수`다(`study_work_status` 15, 세대원 `same_registry` 7, `is_married` 5 등).
- 판정 불가는 위 표의 옛 칸에만 건다. 카탈로그에 없는 이름 전체를 막는 검사는 하지 않는다(추출 쪽 안전장치는 -415).

#### D1-2. 판정 불가 옛 칸을 쓰는 규칙의 결과 (구현 중 추가, 11/05 지영 결정: A안)

결정: A안. 모든 공고에 「카탈로그 칸으로 표현된 조건만 판정하고 나머지는 판정 불가」라는 같은 규칙을 쓴다. 요청에 옛 값이 섞여 있어도 읽지 않는다. 그래서

- 정답·평가셋은 카탈로그 칸만 남기고, 대응 칸이 없는 옛 칸(`alive`·`parents_divorced`·`lived_with_before_split`·세대원 수급 칸·`family_type` 등)은 지운다.
- 영향받는 정답(아래 표)의 기대 결과를 판정 불가 결과로 고친다. 세대범위·합산 로직은 D3 테스트가 카탈로그 이름으로 검사한다.
- 평가셋을 다시 돌려 떨어지는 상품은 「다시 평가할 때」 절차대로 -414 배포 전에 닫는다(`ai/eval/README.md` 판정 개방).

검토한 내용:

엔진을 바꾸고 옛 이름 정답 입력으로 돌려 보니, 제주 청년매입(개발 서버에서 판정을 연 상품)의 부모 세대범위가 판정 불가가 된다. 세대범위 구성원 조건이 `alive`·`parents_divorced`·`lived_with_before_split`를 읽고, 1순위 규칙 R-M08-05(수급자 가구)·R-M08-07(차상위 가구)이 세대원 `is_basic_livelihood`·`is_near_poverty`를 읽기 때문이다.

| 정답 | 바뀐 것 |
| --- | --- |
| 정답 10건·API 픽스처 3쌍 | R-M08-05·07: NOT_MET → NEEDS_REVIEW(UNSUPPORTED) |
| U4-06 | 공고 대표 ELIGIBLE → NEEDS_REVIEW |
| U4-07 | 공고 대표 NEEDS_INPUT → NEEDS_REVIEW |

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| A. 계획대로 늘 판정 불가 | 위 옛 칸은 값이 있어도 읽지 않는다 | 엔진이 카탈로그 밖 칸을 전혀 읽지 않는다 | 지금 개발 서버 청년매입 결과가 바로 「확인 필요」로 바뀐다. 정답 기대값을 고쳐야 한다 |
| **B. 값이 오면 읽고, 없을 때만 판정 불가 (추천)** | 옛 칸 값이 요청에 있으면(-402 전 `minsu`, 정답·평가셋) 그대로 읽고, 없으면 판정 불가다. 세대원 `alive`는 값이 없으면 참으로 본다(세대원 행은 살아 있는 사람만 둔다). 정답·평가셋에서 이 옛 칸은 대응 칸이 없어 이름을 바꾸지 않고 둔다 | 지금 결과가 그대로다. -402 뒤 DB 프로필에는 이 칸이 없어 계획 A와 같이 판정 불가가 된다 | 정답·평가셋에 카탈로그 밖 칸 몇 개가 남는다 |

### D2. 요청에 옛 이름이 오는 동안 (-414 배포 ~ -402 배포 사이)

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 받아서 바꾸기 (추천)** | 요청 `facts`·`unknown_fields`에 옛 이름이 오면 D1 표로 카탈로그 이름으로 바꾼다(`is_married: false` → `is_married_or_engaged: false`·`is_engaged: false` 같은 값 바꾸기 포함). -402 머지 때 지운다 | 개발 서버의 `minsu.json` 판정이 -402 전까지 끊기지 않는다 | 임시 코드가 한 군데 더 생긴다 |
| B. 받지 않기 | 옛 이름은 모르는 칸이라 미입력으로 본다 | 단순하다 | -414 배포 뒤 -402 배포 전까지 개발 서버 「내 분석」이 「정보 필요」로 바뀐다 |

### D3. 대상별 칼럼과 `members[]` 연결 (해야 할 일 3, 11/05 추가 8·9번)

전제(-455 A안 확정): 온보딩 인원만큼 부모·조부모·배우자의 부모·조부모·손자녀 MEMBER 행과 자녀 CHILD 행이 생기고, `members[].member_id`는 `person_id`다. 온보딩에서 생긴 행은 같은 등본(`is_resident_together` 예), 따로 사는 가족(MANUAL) 행은 같은 등본 아니오다. 사람별 소득·자산·자동차·주택 칸은 그 행에 -456이 더한다. 배우자는 행이 없고 본인 표의 `spouse_*` 칼럼이다.

배우자:

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 엔진이 배우자를 사람으로 만든다 (추천)** | 요청 `members[]`에는 세대원 행만 온다. `is_married_or_engaged`가 true면 엔진이 카탈로그 `subject: SPOUSE` 칼럼으로 SPOUSE 사람을 하나 만든다. 예: `spouse_monthly_income` → 그 사람의 `monthly_income`, `spouse_owns_house` → `owns_house`. 칸 이름 대응은 표로 적는다 | 「본인과 배우자 소득 합」, 「세대원 전원 무주택」 같은 세대범위 규칙이 그대로 돈다. 누가 세대에 드는지는 엔진 한 곳이 정한다 | 엔진이 배우자 칸 대응표를 갖는다 |
| B. BE(-402)가 배우자를 `members[]`에 넣는다 | 같은 일을 Java가 한다 | 엔진 변경이 적다 | 카탈로그 대상 규칙이 Java·Python 두 곳에 생긴다 |
| C. 규칙이 본인 칼럼을 직접 읽는다 | 세대범위 대신 `spouse_*` 비교 | 엔진이 단순하다 | 추출(-415)을 바꿔야 하고 지금 규칙은 돌지 않는다 |

부모 정보 가운데 묶음 값(`parents_recipient_status`·`parents_residence_sido` 등)은 본인 칼럼이라 규칙이 `user`로 읽는다. 사람별 부모 값은 PARENT 행으로 읽는다.

관계 코드(DB·온보딩은 PARENT·GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD·OTHER, 엔진 계약은 SELF·SPOUSE·PARENT·STEP_PARENT·CHILD·HOUSEHOLD_MEMBER·OTHER):

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 계약이 카탈로그 코드를 받는다 (추천)** | `MemberRelation`에 GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD를 더한다. 세대범위를 맞출 때 이 셋은 HOUSEHOLD_MEMBER로 본다(추출 지시: 「공고 정의의 관계로 적을 수 없는 그 밖의 세대원」) | BE가 DB 값을 그대로 보낸다. 응답·기록에 원래 관계가 남는다 | 엔진 계약이 바뀐다(기본값 있는 추가라 Java는 그대로 돈다) |
| B. BE가 엔진 코드로 바꿔 보낸다 | Java가 GRANDPARENT 등을 HOUSEHOLD_MEMBER로 바꾼다 | 계약이 그대로다 | 원래 관계가 사라져 화면의 관계 이름표가 뭉개진다 |

같은 등본 행과 따로 사는 행(8번):

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 세대범위의 구성원 조건이 가른다 (추천)** | 엔진은 행을 관계로만 고르고 같은 등본 여부로 따로 거르지 않는다. 같은 등본이어야 하는 세대범위는 원래 구성원 조건(`same_registry == true` → D1로 `is_resident_together == true`)으로 가른다 | 「부모는 따로 살아도 소득 합산」(청년매입)과 「같은 등본 세대원만」을 규칙이 각자 정한다. 지금 엔진 동작과 같다 | 구성원 조건을 빠뜨린 규칙은 따로 사는 가족까지 센다(추출 품질 문제, -415) |
| B. 엔진이 따로 사는 행을 늘 뺀다 | `is_resident_together`가 false면 세대범위에 넣지 않는다 | 실수로 더 세지 않는다 | 따로 사는 부모 소득을 보는 공고가 틀린다 |

세대원 수: 레거시 규칙의 `derived: household_size`는 지금처럼 세대범위 사람 수(본인 + 배우자 사람 + 행)로 센다. 카탈로그 계산 칸 `household_size`(인원 칸으로 셈)는 -416이 만들고, 행과 인원 칸을 두 번 세지 않게 하는 것도 -416에서 맞춘다.

### D4. 모름(UNKNOWN)과 아직 안 물음(NOT_ANSWERED) (해야 할 일 4, 11/05 추가 24번)

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. 엔진 구분 유지, 화면 문구만 맞추기 (추천, 티켓 추천안)** | 모름 → NEEDS_REVIEW(USER_UNKNOWN, 다시 묻지 않음), 미입력 → NEEDS_INPUT(물을 칸). 조건 결과에 모름 칸 이름을 새 칸 `unknown_fields`로 낸다(지금 `values.build_value_outcome`은 모름 칸 이름을 버린다). 꼴은 `missing_fields`와 같다(본인 `칸`, 세대원 `member_id.칸`). 화면 문구 「추가 확인 필요」는 FE·BE가 맞춘다 | 「잘 모르겠어요」라고 답한 칸을 다시 묻지 않는다. -309가 모름 조건에도 「입력하기」를 붙일 수 있다 | 계약에 칸이 하나 는다(Java는 모르는 칸을 무시하게 설정돼 있어 깨지지 않는다) |
| B. 둘 다 NEEDS_INPUT | 카탈로그 문구대로 둘 다 물을 칸으로 낸다 | 카탈로그 설명과 글자 그대로 맞는다 | 모름이라고 답한 칸을 계속 다시 묻는다 |

### D5. 해당 없음(NOT_APPLICABLE) 읽기 (해야 할 일 2, 11/05 추가 12번)

결정은 티켓에서 끝났다. `Person`·`Member`에 `not_applicable_fields`(`unknown_fields`와 같은 꼴)를 둔다. 비교하는 칸이 해당 없음이면 그 조건은 NOT_APPLICABLE이고, all·any 합치기에서 빠져 종합 결과를 막지 않는다(-270 D5). 값이 여럿 섞이면 빠짐 > 모름 > 해당 없음 > 판정 불가 순으로 대표를 고른다.

테스트 사례 두 건:

- 「주택 처분 이력 없음」으로 처분일(`last_house_disposal_date`)이 해당 없음 → 처분일 조건이 NOT_APPLICABLE이고 종합을 막지 않는다.
- 선택지 「해당 없음」은 ANSWERED다(-447 D5). `minor_head_exception_type: "NONE"`이 `facts`로 오면 「예외 사유가 있음」 조건은 NOT_MET으로 계산되고, `not_applicable_fields`로 다루지 않는다.

### D6. 지역 값 (11/05 추가 15번)

온보딩(-331)은 거주지를 법정동 코드 5자리('11680')로 저장하고, 공고 규칙은 이름('서울특별시 강남구')으로 비교한다.

| 안 | 하는 일 | 좋은 점 | 나쁜 점 |
| --- | --- | --- | --- |
| **A. BE(-402)가 이름으로 바꿔 보낸다 (추천)** | `housing.region.full_name`으로 코드를 이름으로 바꾼다. 엔진·규칙은 그대로 | 추출 규칙이 이름이라 바꿀 곳이 BE 한 곳이다 | -402 일이 하나 는다 |
| B. 엔진이 코드를 받는다 | 엔진이 지역 사전을 가진다 | BE가 단순하다 | 엔진은 DB에 닿지 않아 사전을 번들에 실어야 하고, 규칙의 이름도 코드로 바꿔야 한다 |

이 티켓은 코드를 바꾸지 않고 결정만 -402 본문에 넘긴다.

### D7. 정답·평가셋 이름 바꾸는 방법

같은 D1·D2 변환표로 요청 쪽(`facts`·`unknown_fields`·`members`)과 기대 응답 쪽(`fields_to_ask`·`missing_fields`)을 바꾸는 일회용 스크립트를 scratchpad에서 한 번 돌리고 결과 파일만 커밋한다(손으로 고치면 77건에서 실수가 난다). 변환 전후 조건별 결과가 칸 이름 말고는 같은지 비교한다. 샘플 추출 4건은 옛 이름 그대로 두어 변환층의 테스트 입력으로 쓴다.

### D8. 카탈로그 README 선택지 방침 (-447에서 넘어온 것, 11/05 지영 결정)

`ai/src/oinkoink_ai/catalog/README.md` 「코드 칼럼 선택지」 절에는 이미 「해당 없음 = ANSWERED」와 「코드를 바꾸면 같은 MR에 CHECK 마이그레이션」이 있다. 빠진 세 가지를 더한다.

- 선택지를 비운 6개는 미리 채우지 않는다. 그 칼럼을 쓰는 공고가 들어오면 그 공고문을 보고 채운다(공고가 많고 새 공고가 초안에 맞는다는 보장이 없어서).
- 새 구분이 나오면(확정한 12개도 같다): 여러 공고에 다시 나올 구분이면 코드를 더하고, 프로필 표 칼럼이면 같은 MR에 새 마이그레이션으로 CHECK를 바꾼다. 그 공고에만 있는 구분이면 공고 전용 답(`notice_specific_response`)으로 돌린다.
- 추출 안전장치(-415): 추출한 조건 값이 카탈로그 선택지에 없으면 그 규칙을 검토 필요로 남긴다. 지금 `validate/`는 이 검사를 하지 않아 목록 밖 값이 조용히 「조건 안 맞음」으로 판정될 수 있다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/judgment/legacy_fields.py`(새 파일): D1 변환표, 추출 결과 바꾸기(조건식·세대범위 구성원 조건·값참조표 축 안의 `user`·`member`·`agg` 피연산자), D2 요청 바꾸기, 판정 불가로 읽을 옛 칸 목록. 머리 주석에 「-415 재추출·-402 뒤 지운다」. 함수 이름은 `docs/conventions/ai/function-naming.md`대로(예: 사본을 돌려주는 `replace_legacy_rule_fields`·`replace_legacy_request_fields`)
- `ai/src/oinkoink_ai/judgment/engine.py`: `judge()`에서 걸러내기 뒤 D1·D2 바꾸기 적용. `ENGINE_VERSION` 0.4.1 → 0.5.0
- `ai/src/oinkoink_ai/judgment/contract.py`: `Person`·`Member`에 `not_applicable_fields`(기본 빈 목록, D5), `MemberRelation`에 관계 코드 3개(D3), `Condition`에 `unknown_fields`(기본 빈 목록, D4)
- `ai/src/oinkoink_ai/judgment/values.py`: 값 종류 `NotApplicable` 추가, `merge_values` 순서(D5), `build_value_outcome`이 모름 칸 이름을 남김(D4)
- `ai/src/oinkoink_ai/judgment/context.py`: `Subject`가 해당 없음 칸을 읽고, `_SELF_FIELDS`를 카탈로그 이름으로 바꿈(본인을 세대원 칸 이름으로 읽을 때 `monthly_income`·`total_assets`·`car_value` → 본인 칸 `applicant_*`, 주택은 이름이 같아 뺌), 배우자 사람 만들기(D3), 판정 불가 표시 칸 읽기
- `ai/src/oinkoink_ai/judgment/household.py`: 카탈로그 관계 코드를 세대범위 관계로 맞추기(D3)
- `ai/src/oinkoink_ai/judgment/evaluate.py`·`display.py`: 해당 없음 비교 결과, 조건 결과의 `unknown_fields`
- `ai/src/oinkoink_ai/judgment/applies.py`: 본인 소득 키를 `applicant_monthly_income`으로
- `ai/src/oinkoink_ai/judgment/ask.py`·`values.py`: 주석의 칸 이름 예
- `ai/tests/judgment/test_legacy_fields.py`(새 파일): 변환표, `== 상수` 아닌 꼴과 판정 불가 옛 칸, 옛 이름 요청 바꾸기
- `ai/tests/judgment/test_engine.py`·`test_evaluate.py`·`test_applies.py`: 해당 없음 두 사례(D5), 모름 칸 이름(D4), 배우자 사람·관계 코드·같은 등본 구성원 조건(D3)
- `ai/tests/api/test_judgments.py`: `not_applicable_fields`·새 관계 코드 받기, 옛 이름 요청
- `ai/tests/fixtures/judgment_cases/*.json`(12건)·`README.md` 「임시 이름과 정한 것」: 카탈로그 이름(D7)
- `ai/tests/fixtures/judgment_api/*.json`(4쌍)·`README.md`: 같음
- `ai/eval/cases/**/*.json`(77건)·`ai/eval/README.md`: 같음
- 그 밖에 옛 이름을 쓰는 테스트(`tests/evaluation`·`tests/api` 등): 같음
- `ai/src/oinkoink_ai/api/README.md`: 판정 API 계약에 더한 칸
- `ai/src/oinkoink_ai/catalog/README.md`: 「코드 칼럼 선택지」 방침 세 가지(D8), 「고치는 순서」 4번에 엔진이 카탈로그 이름을 읽게 됐다는 문구
- `backend/src/main/resources/application.yml`: `engine-version` 기본값 0.4.1 → 0.5.0(엔진 버전과 같아야 판정 기록을 재사용한다, 열린 질문 3)

## 검증 — 단계 → 확인 방법

- 변환 전 기준 결과 저장 → 바꾸기 전 지금 브랜치(develop `cfe616b`)에서 정답 12건·API 픽스처 4쌍의 엔진 결과를 scratchpad에 저장
- 이름 바꾼 정답 → 바꾼 뒤 결과가 칸 이름 말고 같은지 비교(조건별 결과·대표 사유·물을 칸·순위)
- 응답 상태 4종 → 같은 칸을 값 있음·모름·해당 없음·키 없음으로 넣은 테스트가 MET/NOT_MET·NEEDS_REVIEW·NOT_APPLICABLE·NEEDS_INPUT으로 갈린다
- 선택지 「해당 없음」 → `NONE` 코드가 `facts`로 오면 NOT_MET이고 NOT_APPLICABLE이 아니다
- 배우자·관계 코드·같은 등본 → 기혼 본인 + `spouse_*` 칼럼으로 「본인과 배우자 소득 합」 세대범위 규칙이 계산되고, GRANDPARENT 행이 HOUSEHOLD_MEMBER 세대범위에 들고, 같은 등본 조건이 있는 세대범위는 따로 사는 행을 뺀다
- 옛 이름 규칙 → 샘플 추출 4건(옛 이름)과 카탈로그 이름 요청으로 정답이 나온다
- 평가셋 → 평가 실행기(`uv run python -m oinkoink_ai.evaluation --extraction-dir … --out …`)를 바꾸기 전·후로 돌려 상품별 결과 변화를 결과 문서에 표로 남긴다. 판정 불가 옛 칸 때문에 바뀐 케이스는 사유를 적는다. 추출 결과 파일은 개발 서버에서 내려받아야 해서, 받지 못하면 그 사실을 적는다
- ai 검사 → `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest`
- BE 검사(설정 한 줄을 바꾸면) → backend에서 CI와 같은 `./gradlew checkstyleMain checkstyleTest`, `./gradlew assemble`, `./gradlew test`
- README → D8 세 가지가 「코드 칼럼 선택지」 절에 있는지 diff로 확인

## 하지 않을 것

- 계산 칼럼 계산과 재료 칼럼 물을 칸(S15P31A303-416). 계산 칸(`is_basic_livelihood_recipient` 등)은 이름만 맞추고, -416 전까지는 요청에 온 값(D2로 바꾼 옛 값)만 쓴다. 인원 칸과 행을 두 번 세지 않게 하는 일도 -416
- 규칙 분류·결격 확인 안내·SELF_CHECK 폐지(S15P31A303-392)
- BE 판정 요청 출처 전환(S15P31A303-402): Java DTO에 새 칸 더하기, 지역 코드 → 이름(D6), `DevProfileStore` 정리
- 추출 지시 변경과 재추출, 추출 선택지 검사(S15P31A303-415, 재현님). 추출 검증의 칸 목록(`validate/track_conditions.py`·`validate/finalize.py`)도 추출 쪽이라 손대지 않는다
- 세대원 행 만들기(S15P31A303-455), 사람별 소득·자산 칸 추가(S15P31A303-456)
- DB에 공개된 규칙 고치기(D1 C·재추출)

## 정한 것 (11/05 지영 확인)

- D1~D8 모두 이 계획서의 추천안대로 한다(D1~D4·D6·D7은 A안, D5·D8은 티켓 결정).
- 변환층(D1·D2)은 새 티켓으로 나누지 않고 이 티켓에서 한다.
- BE `application.yml`의 `engine-version`은 이 MR에서 0.5.0으로 같이 올린다.

## 열린 질문

1. 판정 불가로 읽을 옛 칸(세대원 `alive`·`parents_divorced`·`lived_with_before_split`, `family_type`, `income_base_*`)을 쓰는 규칙은 결과가 「확인 필요」 쪽으로 바뀐다. 부모 세대범위를 쓰는 청년매입 등 판정을 연 상품도 바뀔 수 있다. 평가셋 전후 비교를 결과 문서에 남기고, 판정 개방 유지 여부는 그때 다시 묻는다.
2. 재현님(엔진 계약·-415)께 D1 변환표와 「샘플 추출 JSON은 옛 이름 유지」·D3 관계 코드, 석호님(Java DTO)께 새 칸 2개(`not_applicable_fields`·`unknown_fields`)를 언제 알릴지. 알림 문구 초안은 구현 뒤 결과 문서와 함께 드린다.
