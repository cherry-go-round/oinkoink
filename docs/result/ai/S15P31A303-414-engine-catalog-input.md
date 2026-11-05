# S15P31A303-414 — 판정 엔진 입력을 카탈로그 식별자로 전환하고 해당 없음 상태 추가

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-414
- 브랜치: `feat/S15P31A303-414-engine-catalog-input` (origin/develop `cfe616b`에서 분리)
- 계획서: [S15P31A303-414-engine-catalog-input.md](../../plan/ai/S15P31A303-414-engine-catalog-input.md)
- 한 줄 요약: 판정 엔진이 카탈로그 식별자로 사실값을 읽고, 해당 없음(`not_applicable_fields`)·모름 칸 이름(`unknown_fields`)·배우자·카탈로그 관계 코드를 다룬다. 개발 DB에 옛 이름으로 공개된 규칙과 옛 이름 요청은 판정 직전에 카탈로그 이름으로 바꿔 읽고, 대응 칸이 없는 옛 칸은 판정 불가로 읽는다(D1-2 A안).

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/contract.py` | `Person`·`Member.not_applicable_fields`, `Condition.unknown_fields`, `MemberRelation`에 GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD |
| `ai/src/oinkoink_ai/judgment/values.py` | 값 종류 `NotApplicable`, `Outcome.unknown_fields`, `merge_values` 순서(빠짐 > 모름 > 해당 없음 > 판정 불가) |
| `ai/src/oinkoink_ai/judgment/context.py` | `Subject`가 해당 없음·판정 불가 표시 칸을 읽음, `_SELF_FIELDS`를 카탈로그 이름으로, 배우자 사람 만들기 |
| `ai/src/oinkoink_ai/judgment/household.py` | 카탈로그 관계 코드 → 세대범위 관계 |
| `ai/src/oinkoink_ai/judgment/evaluate.py`·`display.py`·`operands.py`·`applies.py`·`ask.py` | 모름 칸 이름 전달, 합계에서 해당 없음 빼기, 판정 불가 칸을 쓴 칸·화면 재료에서 빼기, 본인 소득 키 |
| `ai/src/oinkoink_ai/judgment/legacy_fields.py` (새 파일) | 옛 이름 → 카탈로그 변환(규칙 쪽 D1, 요청 쪽 D2). -415·-402 뒤 지운다 |
| `ai/src/oinkoink_ai/judgment/engine.py` | `judge()`가 걸러내기 뒤 변환을 적용, `ENGINE_VERSION` 0.4.1 → 0.5.0 |
| `backend/src/main/resources/application.yml` | `engine-version` 기본값 0.5.0 |
| `ai/tests/judgment/test_legacy_fields.py` (새 파일) | 변환 시험 9건 |
| `ai/tests/judgment/*`, `ai/tests/api/test_judgments.py`, `ai/tests/evaluation/test_runner.py` | 카탈로그 이름으로, 해당 없음·모름·배우자·관계 코드·같은 등본 시험 추가 |
| `ai/tests/fixtures/judgment_cases/*.json`(12건) | 요청 사람 칸을 카탈로그 이름으로, 판정 불가 때문에 바뀐 정답 칸을 엔진 결과로 |
| `ai/tests/fixtures/judgment_api/*.json` | 요청 사람 칸을 카탈로그 이름으로, 02 기대값(3순위) |
| `ai/eval/cases/**/*.json`(77건 중 74건) | 사람 칸·물을 칸 이름을 카탈로그 이름으로(LDJ-08은 `spouse_owns_house` 추가) |
| README 5곳 | `api/`, `catalog/`(선택지 방침 D8 포함), `eval/`, `fixtures/judgment_cases`·`judgment_api`·`extraction_samples` |

## 3. 코드

### 계약과 값 상태 (D4·D5)

- 응답 상태 4종이 요청에서 섞이지 않게 `not_applicable_fields`를 `unknown_fields`와 같은 꼴로 더했다. 기본값이 빈 목록이라 지금 Java 요청은 그대로 통과한다.
- 해당 없음 값을 읽는 비교는 `NOT_APPLICABLE`이다. 기존 `_combine`이 해당 없음을 빼고 합치므로 종합을 막지 않는다(-270 D5). 세대원 합계(`agg`)에서는 그 칸이 해당 없음인 사람을 빼고, 모두 해당 없음이면 해당 없음이다.
- 모름은 지금처럼 NEEDS_REVIEW(USER_UNKNOWN)이고 다시 묻지 않는다. 대신 어느 칸이 모름인지 `Outcome.unknown_fields` → `RuleEvaluation` → `Condition.unknown_fields`로 내보낸다(-309 「입력하기」용). Java 매퍼는 모르는 칸을 무시하게 설정돼 있어(`FAIL_ON_UNKNOWN_PROPERTIES` 끔) 응답 칸 추가로 깨지지 않는다.

### 사람 만들기 (D3)

- 배우자: 행이 없으므로 `is_married_or_engaged`가 true면 엔진이 SPOUSE 사람(`member_id` `SPOUSE`)을 만든다. 세대원 칸 이름에 `spouse_`를 붙여 본인 칸을 읽고, 빠진 칸 이름도 본인 칸(`spouse_monthly_income`)이라 물을 칸이 그대로 -309 질문 칸이 된다. 요청에 SPOUSE 세대원이 이미 있으면(옛 모양) 그것을 쓴다.
- 본인이 세대범위에 들 때 세대원 칸 이름(`monthly_income`·`total_assets`·`car_value`)은 본인 칸 `applicant_*`로 읽는다. 주택은 이름이 같아져 대응을 뺐다.
- 관계: 계약이 카탈로그 코드를 받고, 세대범위를 맞출 때 조부모·배우자의 부모·손자녀는 HOUSEHOLD_MEMBER로 본다. 같은 등본 여부는 엔진이 거르지 않고 세대범위 구성원 조건(`is_resident_together`)이 가른다.

### 옛 이름 변환 (D1·D1-2·D2)

- 규칙 쪽: `replace_legacy_rule_fields`가 추출 결과 안의 모든 모델을 훑어 `user`·`member`·`agg` 피연산자 이름을 바꾼 사본을 만든다. 조건식이 있는 칸(규칙·경로 유형 조건·세대범위·임대조건·서류 등)을 하나하나 적지 않으려고 모델 전체를 돈다. 바뀐 것이 없으면 같은 객체를 돌려준다.
- 모양이 바뀐 칸은 `칸 == 상수`·`칸 != 상수`·`칸 in [상수 …]` 꼴만 바꾼다. `study_work_status`(대학생·취업준비생), `is_married`, `family_type`(COUPLE·ENGAGED·SINGLE → 기혼·예비혼 칸, SINGLE_PARENT → 계산 칸 `is_single_parent`).
- 대응 칸이 없는 옛 칸은 이름 앞에 `UNSUPPORTED|`를 붙인다. 엔진은 이 칸을 판정 불가(`UNSUPPORTED`)로 읽고, 쓴 칸(`used_fields`)·화면 재료(`display.field`)에도 내지 않는다. 기존 「규칙으로 못 만든 조항」의 `UNSUPPORTED|` 표기와 같은 앞붙이다.
- 요청 쪽: `replace_legacy_request_fields`가 옛 이름 사실값·모름 칸을 바꾼다. 이미 카탈로그 이름으로 온 값이 이긴다. -402 전까지 개발 서버 `minsu.json` 판정이 끊기지 않게 하려는 것이다.

### 계획과 달라진 것

- `family_type`: 계획 D1 표에는 판정 불가로 적었으나, 카탈로그 README 대응표에 기혼·예비혼·한부모 칸이 있어 D1 원칙(`== 상수` 꼴은 바꿔 읽기)대로 바꿔 읽는다. 평가셋에서 든든주택이 13/13으로 돌아온 원인이다. 계획서 D1 표를 고쳤다.
- `_SELF_FIELDS`: 계획은 「제거」였으나, 본인을 세대원 칸 이름으로 읽는 대응이 소득·자산·자동차에 새로 필요해 카탈로그 이름으로 바꿨다.
- 평가셋 LDJ-08(예비신혼부부): 예비혼이면 배우자 사람이 생겨 「세대 전원 무주택」이 배우자 주택 여부를 묻는다. 정답(2순위 지원 가능)은 예비배우자 무주택을 전제로 하므로 `spouse_owns_house: false`를 더했다. 원문 대조는 남았다(5절).

### 테스트

- 판정 정답(U4)은 샘플 추출(옛 이름)을 그대로 쓰고 엔진이 바꿔 읽는다. 결과가 바뀐 조건은 모두 판정 불가 옛 칸 때문인지 스크립트로 확인한 뒤 그 정답 칸만 엔진 결과로 맞췄다.

  | 정답 | 바뀐 조건 | 원인 옛 칸 |
  | --- | --- | --- |
  | U4-01·02·06·06R·07·08·23·24 | R-M08-05·07(NOT_MET → NEEDS_REVIEW), R-M08-09(→ NEEDS_REVIEW) | 부모 세대범위 `alive`·`parents_divorced`·`lived_with_before_split`, 세대원 `is_basic_livelihood`·`is_near_poverty` |
  | MT-01·02, U4-03·21 | 조건 결과 그대로. 물을 칸·식별 칸 이름만(`study_work_status` → 두 칸) | — |

  U4-06은 공고 대표가 ELIGIBLE → NEEDS_REVIEW, U4-07은 NEEDS_INPUT → NEEDS_REVIEW다.
- 단위 시험은 세대범위·합계 동작을 카탈로그 칸으로 본다. 평가 조건식 시험은 구성원 조건을 `is_resident_together`로 바꾼 샘플, 엔진 표시 시험은 구성원 조건을 뺀 샘플을 쓴다.
- 가점·서류 시험은 사람별 장애·부모 수급 칸이 카탈로그에 없어서, 그 조건을 시험용 칸 이름(`test_is_disabled`·`test_is_basic_livelihood`)으로 바꿔 동작(배타 묶음·감점·서류 펼치기)을 그대로 본다.
- 새 시험(모두 17건): 변환 9건(`test_legacy_fields.py`), 해당 없음 2건(처분일 해당 없음이 종합을 막지 않음, 선택지 「해당 없음」 `NONE`은 값), 모름 칸 이름 2건, 배우자 1건, 관계 코드 1건, 같은 등본 1건, API가 새 칸·관계 코드를 받음 1건.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .` | 통과 |
| `uv run ruff format --check .` | 통과(189 파일) |
| `uv run python -m compileall -q src` | 통과 |
| `uv run pytest` | 1120 통과, 38 건너뜀(시작 전 1103 통과·38 건너뜀) |
| `./gradlew checkstyleMain checkstyleTest`, `./gradlew assemble`, `./gradlew test` (backend) | 모두 BUILD SUCCESSFUL(설정 한 줄 변경) |
| 정답 12건·API 예시 4쌍 전후 비교(바꾸기 전 develop 결과를 저장해 비교) | 결과가 바뀐 조건은 모두 판정 불가 옛 칸 때문(3절 표). 그 밖은 칸 이름만 다름 |
| 평가셋 전후(개발 DB 공개 차수, `ai_api` 계정으로 읽기만, 6개 공고) | 아래 표 |

평가셋(`eval-20261105T035351Z` 엔진 0.4.1 → `eval-20261105T035812Z` 엔진 0.5.0, 같은 추출 결과):

| 상품 | 지금 개발 서버 | 0.4.1 경로 일치 | 0.5.0 경로 일치 | 잘못된 「지원 가능」 | 떨어진 원인 옛 칸 |
| --- | --- | --- | --- | --- | --- |
| 청년매입 | 열림 | 13/13 합격 | 7/13 불합격 | 0 | 부모 세대범위 `alive` 등, 세대원 수급 |
| 일반매입 | 열림 | 14/14 합격 | 11/14 불합격 | 0 | `is_education_benefit`, `is_disabled` |
| 든든주택 | 열림 | 13/13 합격 | 13/13 합격 | 0 | — |
| 국민임대 | 열림 | 12/12 합격 | 12/12 합격 | 0 | — |
| 청년전세 | 닫힘 | 10/10 합격 | 4/10 불합격 | 0 | 세대원 `is_basic_livelihood`·`single_parent_certified`·`is_near_poverty` |
| SH 행복주택 | 닫힘 | 12/27 불합격 | 12/27 불합격 | 0 | (전과 같음) |

- 생략·실행 불가 항목: 없음
- 최신 기준 브랜치 반영 여부: 작업은 `cfe616b` 기준이다. 커밋 전에 origin/develop `dca37ff`(-426 MR !201 머지 포함, 15커밋 앞)를 임시 작업 폴더에 받아 이 변경을 그대로 얹었다. 충돌이 없었고 겹치는 파일도 없다(-410·-408·FE·-426). 그 상태에서 다시 검사했다.

  | 명령·확인 방법(`dca37ff` + 이 변경) | 결과 |
  | --- | --- |
  | ai: `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest` | 모두 통과. 1130 통과, 38 건너뜀(develop에 새로 들어온 시험 포함) |
  | backend: `./gradlew checkstyleMain checkstyleTest`, `./gradlew assemble`, `./gradlew test` | 모두 BUILD SUCCESSFUL. 테스트 518건 실패·오류 0, 그중 -426 의존 규칙 테스트(`DependencyRulesTest`) 5건 통과 |

  이 변경의 backend 쪽은 `application.yml` 한 줄이라 -426 의존 규칙과 겹치지 않는다. 커밋 뒤 `dca37ff`로 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」. 나머지 네 기준은 충족했다.
- 남은 작업·위험:
  - 판정 개방: 평가셋 「다시 평가할 때」 절차대로 **-414 배포 전에 개발 서버의 청년매입·일반매입을 닫아야 한다**(`judgment_enabled = false`, `ai/eval/README.md` 기록 표). 프론트가 이 공고로 확인 중일 수 있어 먼저 알린다. 든든주택·국민임대는 그대로 연다.
  - 알릴 것: 재현님(-415) — D1 변환표·판정 불가 옛 칸 목록, 샘플 추출은 옛 이름 유지, 관계 코드 3개. 석호님·-402 — Java DTO에 `not_applicable_fields`·`unknown_fields`·관계 코드, 배우자 세대원 id `SPOUSE`(조건 조립에서 관계 SPOUSE로 되돌릴 것), BE `engine-version` 0.5.0.
  - -402에 넘김: 지역 코드 → 이름(D6), `minsu.json`의 옛 키 정리와 `replace_legacy_request_fields` 지우기.
  - -416: 계산 칸(`is_basic_livelihood_recipient`·`is_near_poor`·`is_single_parent_support_target`·`has_dual_income`·`is_single_parent`)은 지금 요청 값을 그대로 읽는다. 세대원 행과 인원 칸을 두 번 세지 않게 한다.
  - -415 재추출 뒤: `legacy_fields.py`와 그 시험을 지우고, 샘플 추출·정답을 카탈로그 이름 규칙으로 다시 맞춘다. 부모 세대범위·수급 조건이 카탈로그 칸(`parents_family_status`·`parents_recipient_status` 등)으로 표현되려면 목록 포함 비교가 필요하다(조건식 `in`은 값이 상수 목록 안에 있는지만 본다).
  - 정답·평가셋의 옛 모양 SPOUSE 세대원(14건)은 그대로 두었다. 배우자 생년월일·자산 칸이 카탈로그에 아직 없어서다(-456).
  - 가점·서류 시험의 시험용 칸 이름은 사람별 장애·수급 칸이 생기면 바꾼다.
  - 평가셋 LDJ-08에 더한 `spouse_owns_house: false`는 원문 대조가 필요하다(재현님).
- 전달 상태: 커밋 4개(이 문서 포함). push와 develop 대상 MR은 이 커밋 뒤에 한다. 머지는 사람이 한다.
