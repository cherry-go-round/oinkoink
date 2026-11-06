# S15P31A303-481 — 자동차 정보를 입력했는데 자동차 조건에 입력하기가 뜨는 문제 수정

## 티켓·완료 기준

- 티켓: [S15P31A303-481](https://ssafy.atlassian.net/browse/S15P31A303-481)
- 브랜치: `fix/S15P31A303-481-car-condition-label`
- 재현 계정: `qx05`
- 완료 기준:
  - [ ] 재현 계정의 A3 응답에서 자동차 조건의 `result`·`missingFields`·`linkAction.questionIds`를 확인해 원인을 확정한다
  - [ ] 가족 자동차를 묻는 경우 줄에서 대상을 알 수 있다(예: 배우자 자동차)
  - [ ] 본인 자동차만 보는 조건에서 답이 있으면 [입력하기]가 뜨지 않는다
  - [ ] 응답이 분석과 다르면 원인 파트를 확인해 범위를 다시 정한다
  - [ ] 답을 저장한 뒤 다시 들어와도 [입력하기] 상태가 맞다
  - [ ] 빌드·테스트, 리뷰와 develop Merge, 결과 문서 작성
- 사용자 결정으로 더한 범위:
  - [ ] 소득·자산 줄도 같은 방식으로 고친다
  - [ ] 물을 질문이 없는 줄은 [입력하기] 없이 「미확인」 배지로 보여 준다

## 왜 필요한가

`qx05`은 온보딩에서 자동차 정보를 입력했는데 공고 상세에 [입력하기]가 뜨고, 누르면 질문 대신 메시지만 뜬다. 문제는 둘이다.

**문제 1. 눌러도 질문이 없는 [입력하기]가 뜬다**

코드로 확인한 내용이다. `qx05` 실제 응답은 아직 보지 않았다.

- 시트가 질문 없이 메시지만 띄우는 경우는 A22가 빈 목록을 줄 때뿐이다(`useQuestionSheet.openQuestionIds`, `QUESTION_GONE_MESSAGE` 「이 질문은 더 이상 답하지 않아도 돼요」).
- A3의 `questionIds`는 조건의 빠진 칸 전부로 만든다(`QuestionResolver.findQuestionIds`).
- A22는 엔진의 공고 단위 `fields_to_ask`와 모름 칸 안에서만 고른다(`QuestionResolver.listQuestions`).
- 엔진은 결과를 바꿀 수 없는 칸을 `fields_to_ask`에서 뺀다(`ask.py`). 미충족이 확정된 묶음, 지원 가능한 묶음보다 낮은 순위, 내 신청 유형이 아닌 경로의 칸이다.
- 그래서 이런 칸이면 A3는 [입력하기]를 주고 A22는 질문을 주지 않는다.
- 명세 「`linkAction.questionIds` 채우기」 1번은 물을 칸의 `for_rule_ids`로 찾으라고 적혀 있어, 코드가 명세와 다르다. 명세는 그대로 두고 코드를 맞춘다.

**문제 2. 줄 이름에 대상이 없다**

- 세대 합계 비교는 한 사람이라도 값이 없으면 전체가 빠짐이라, 본인 값이 있어도 가족 칸이 비면 입력 필요가 된다.
- 빠진 칸은 사람에 따라 이름이 다르고, 앞의 세 칸은 `relation`이 `null`이다.

| 대상 | A3 `missingFields` |
| --- | --- |
| 배우자 | `{field: 'spouse_car_value', relation: null}` |
| 같은 등본 부모 | `{field: 'co_registered_parents_car_value', relation: null}` |
| 같은 등본 세대원 | `{field: 'co_registered_members_car_value', relation: null}` |
| 따로 사는 가족 | `{field: 'car_value', relation: 'PARENT'}` |

- 소득·자산도 앞붙이가 같다(`monthly_income`, `total_assets`). `FIELD_LABELS`에는 `total_assets`가 없고 `total_asset`만 있다.

## 할 일 — 파일 단위

1. `qx05`의 A3·A22 응답을 확인해 문제 1이 맞는지 확정한다. 다르면 구현 전에 범위를 다시 정한다.
2. 문제 1: `backend/src/main/java/com/oinkoink/domain/judgment/application/QuestionResolver.java`
   - `findQuestionIds`가 A22가 줄 수 있는 질문만 남기게 한다. 질문이 없으면 `questionIds`가 빈다.
   - `QuestionResolver` 시험에 「`fields_to_ask`에 없는 빠진 칸은 `questionIds`에서 빠진다」를 더한다.
3. 문제 2: `frontend/src/features/announcementDetail/labels.ts`
   - `FIELD_LABELS`에 자동차·소득·자산 칸을 더한다. 본인 칸, 대상 없는 칸, `spouse_`·`co_registered_parents_`·`co_registered_members_` 칸이다. `total_assets`도 더한다.
   - `getConditionName`: `CAR`·`INCOME`·`ASSET` 줄에 본인이 아닌 빠진 칸이 있으면 빠진 칸 이름을 줄 이름으로 쓴다(「배우자 자동차」, 「배우자 소득·부모 자동차」). 묶은 규칙은 항목 코드가 `INCOME`이어도 자동차가 빠질 수 있어서 항목 이름에 대상만 붙이지 않는다. `NamedCondition`에 `missingFields`를 선택 값으로 더해 기존 호출을 그대로 둔다.
4. 「미확인」 표시: `labels.ts`, `components/eligibility/EligibilityStep.tsx`, `components/ranking/RankStep.tsx`
   - 입력 필요인데 질문이 없는 줄의 배지를 「미확인」(`neutral`)으로 고르는 함수를 더해 두 화면이 같이 쓴다. 나머지 결과는 `CONDITION_BADGES` 그대로다.
   - `getConditionReason`: 이 줄의 사유를 「앱에서 따로 묻지 않는 정보예요.」로 쓴다.
   - `hasInputQuestions` 주석의 「정보 필요」를 고친다.
   - 경로 식별 줄(`TrackIdentificationBlock`)의 「정보 필요」는 두고, 단계 설명 「확인할 조건이 N개 있어요」의 개수에는 이 줄도 그대로 센다.
5. `frontend/src/features/announcementDetail/labels.test.ts`: 네 대상, 대상 여럿, 묶은 규칙, 빠진 칸 없음(기존 이름 유지), `getMissingFieldsPhrase` 문구, 「미확인」 배지·사유를 시험한다.
6. `docs/api/notice-analysis-api.md`: 「`linkAction.questionIds` 채우기」 5번을 고친다. 물을 칸에 없는 칸도 빠지고, FE는 `입력하기` 없이 「미확인」으로 보여 준다고 적는다.

## 검증 — 단계 → 확인 방법

- 원인 확정 → `qx05`의 A3 자동차 조건 세 값과 A22 응답을 결과 문서에 적는다
- BE → `backend/README.md`의 검사 명령 중 판정 모듈 시험과 NullAway 컴파일
- FE → `frontend`의 `typecheck`, `lint`, `format:check`, `test`
- 실제 화면 → `qx05`로 공고 상세를 열어 [입력하기]가 뜨는 줄은 모두 질문이 열리는지, 질문이 없는 줄은 「미확인」인지 본다. 답을 저장하고 다시 들어와 상태를 본다
- 본인 자동차만 보는 조건 → 그런 조건이 있는 공고가 있으면 실제 화면으로, 없으면 엔진 시험으로 확인하고 어느 쪽인지 적는다

## 하지 않을 것

- 「모름」으로 답한 줄의 대상 표시. A3에 모름 칸이 없어 BE 응답 변경이 필요하다. 사용자 결정으로 미룬다
- 엔진의 판정 규칙·`fields_to_ask` 기준과 질문 카탈로그 변경
- [입력하기] 줄을 펼칠 수 있게 하는 화면 변경
- `rank?.` 미커밋 수정 반영. 메인 폴더 작업 트리에 그대로 두고 이 브랜치에 넣지 않는다
- 자녀 칸(`children[].car_value`)의 질문 추가

## 열린 질문

- `qx05`에서 버그를 본 공고는 무엇인가? 응답 확인은 사용자가 직접 로그인한 화면에서 한다.
