# S15P31A303-323 — 추가 질문 API 연동

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-323
- 브랜치: `feat/S15P31A303-323-additional-question-api`
- 이번 범위는 추가 질문이다. 내 정보 화면은 S1에서 빼는 방향이라 다루지 않는다.
- 완료 기준:
  - [x] 1단계: 세대원 카드·자녀 추가(A24~A27)의 FE 타입·화면 상태·오류 처리가 -455 구현과 같다.
  - [x] 2단계: 추가 질문 목록과 답 저장(A22·A23)이 실제 API로 동작한다.
  - [ ] 2단계: 모름·건너뛰기·저장 범위가 서버 데이터와 일치한다.
  - [x] 2단계: 실서버에서 입구 카드 → 시트 → 저장 → 재판정까지 이어진다.
  - [ ] 내 정보 화면 표시·수정 재조회: 이번 범위 밖(열린 질문 1)

## 왜 필요한가

-201 화면은 mock으로만 동작한다. BE는 -455로 A24~A27을, -309로 A22·A23을 만들었다. -309는 11/05 develop에 머지됐다(`a3ea074`). 2단계는 이 코드와 명세를 기준으로 맞춘다.

시트는 A22 응답으로만 열린다. 세대원 카드 목록도 A22의 `list.items`로 받는다. 그래서 A22가 배포되기 전에는 실서버 화면에서 A24~A27에 닿지 못한다. 지금 실서버에서는 A22가 실패해 입구 카드가 숨겨진다(`useAdditionalQuestions`). 1단계를 머지해도 사용자 화면은 바뀌지 않는다.

FE와 -455 코드를 대조한 결과는 다음과 같다(1단계).

| 항목 | 결과 |
| --- | --- |
| 경로·메서드 | 같음(`EXPO_PUBLIC_API_URL`이 `/api`까지 포함) |
| 요청·응답 칸 이름, 태아의 `isResidentTogether: null`, 날짜 형식 | 같음 |
| 온보딩 카드 수정(관계 고정, 같은 등본 「예」) | 같음. 요청이 400이 되지 않는다 |
| 오류 처리 | 다름. 404 `MEMBER_NOT_FOUND`, 409 `MEMBER_NOT_DELETABLE`, 400이 모두 「저장하지 못했어요」다. 명세는 404일 때 목록을 다시 조회한다 |
| 카드 요약의 모름 | 다름. 같은 등본이 `UNKNOWN`이면 「다른 등본」으로, 생년월일이 `UNKNOWN`이면 「정보 입력 필요」로 보인다. 지금 FE는 `UNKNOWN`을 보내지 않아 드러나지 않는다 |
| 요청 타입 | 넓음. `NOT_APPLICABLE`을 허용하지만 서버는 400이다 |
| mock | 다름. 새 카드를 맨 뒤에 붙이지만 서버는 관계 순서로 정렬한다. 404·409도 흉내 내지 않는다 |

FE와 -309 코드를 대조한 결과는 다음과 같다(2단계).

| 항목 | 결과 |
| --- | --- |
| 경로·메서드, 반복 `questionIds`, A22 응답 칸 이름 | 같음 |
| 칼럼 없는 선행(`…p`) | 같음. 12개 모두 `YES_NO`이고 FE는 `fields[0].fieldKey`를 그대로 보낸다 |
| 특수 답 `NONE`, 기간 목록 값, 모름 저장 | 같음 |
| `linkAction.questionIds`, A3 `checkGuide` | 같음. FE가 이미 읽는다 |
| REGION 값 | 다름. FE는 지역 이름을 보내고 서버는 5자리 코드만 받는다. 지금은 400이다 |
| A23 응답 `remainingQuestionIds` | 없음. 다시 판정해 필요 없어진 질문을 FE가 계속 묻는다 |
| 뒤 질문의 `purpose`, 자녀 `birthDate` | 넓음. 서버는 null을 줄 수 있고 FE 타입은 막고 있다. 생년월일 null이면 자녀 카드에서 날짜 표시가 깨질 수 있다 |
| A22 404 `ASSESSMENT_NOT_FOUND` | 없음. 명세는 A2 뒤 A22다. 세대원을 고친 뒤에 난다 |
| A23 409 `GATE_NOT_ANSWERED` | 다름. 명세는 A22 다시 조회인데 FE는 저장 실패 문구만 보여 준다 |
| A23 409 `QUESTION_NOT_AVAILABLE` | 일부 다름. 다음 질문으로 넘어가지만 이것만 있으면 시트를 닫아도 다시 조회하지 않는다 |
| Q14-2 보호종료일 | 다름. FE는 앞으로의 날짜를 받고 서버는 오늘 이전만 받아 400이다. 11/05 결정: 특수한 상황이라 나중에 BE에 요청한다 |

## 할 일 — 파일 단위

### 1단계: 완료, 미커밋(A24~A27)

- `frontend/src/features/additionalQuestions/types.ts`: A24·A25 요청의 상태를 `ANSWERED`·`UNKNOWN`으로 좁혔다.
- `.../components/HouseholdMemberQuestion.tsx`, `.../components/AdditionalQuestionSheet.tsx`, `.../hooks/useQuestionSheet.ts`: 404·409 처리와 A22로 카드 다시 받기.
- `.../labels.ts`: 카드 요약과 안내 문구.
- `.../mocks.ts`, `.../mocks.test.ts`: 카드 정렬, 404·409, 시험.

### 2단계: 완료, 미커밋(A22·A23)

- `.../types.ts`:
  - `SaveAnswerResponse`에 `remainingQuestionIds: string[] | null`을 더한다.
  - `purpose`와 자녀 `birthDate`를 null 가능으로 넓힌다.
- `.../answers.ts`, `.../answers.test.ts`:
  - REGION을 코드로 보낸다. 시·도 칸은 `provinceCode`, 시·군·구 칸은 고른 코드다.
  - 저장된 답도 코드로 읽어 시트를 미리 채운다.
- `.../flow.ts`, `.../flow.test.ts`: `moveToNextQuestion`이 `remainingQuestionIds`를 받는다. 값이 있으면 뒤에 남은 질문 중 그 목록에 있는 것만 남기고, `null`이면 지금처럼 처음 목록을 쓴다. 뒤 질문은 목록과 상관없이 끼워 넣는다.
- `.../api.ts`:
  - A22가 `ASSESSMENT_NOT_FOUND`면 A2를 부르고 A22를 한 번 다시 부른다. 입구 카드, `입력하기`, 세대원 카드 다시 받기가 모두 이 함수를 쓴다.
  - A23 주석의 「재판정은 하지 않는다」를 고친다.
- `.../hooks/useQuestionSheet.ts`:
  - `remainingQuestionIds`를 다음 질문 계산에 넘긴다.
  - `GATE_NOT_ANSWERED`를 사라진 질문과 같이 다룬다.
  - 이 세 오류가 나면 시트를 닫을 때 A22·A1을 다시 부르게 표시한다.
- `.../components/QuestionFields.tsx`: 자녀 `birthDate`가 null이면 이름만 보여 준다.
- `.../components/AdditionalQuestionEntryCard.tsx`: `purpose`가 null이면 태그를 그리지 않는다.
- `.../mocks.ts`, `.../mocks.test.ts`: A23 mock이 `remainingQuestionIds`를 주게 하고, REGION 답을 코드로 다룬다.

## 검증 — 단계 → 확인 방법

- 1·2단계 코드 → `frontend/package.json`에 정의된 테스트·lint·타입 검사를 실행한다.
- 2단계 화면 → mock(8086)에서 지역 질문 저장·다시 열기, 필요 없어진 질문 빠짐, 뒤 질문 이어짐을 본다.
- 실서버 → -309가 배포된 뒤 QA 계정으로 입구 카드 → 시트 → A23 → A24~A27 → 시트 닫기 → 재판정 결과를 본다. 배포 전에는 확인할 수 없으므로 결과 문서에 미확인으로 남긴다.
- 실서버에서 따로 볼 것 → Q05-1 세대원 목록을 `완료`해도 입구 카드에 다시 나오는지. 서버 코드상 A23이 이 질문을 받지 않아 답 상태가 바뀌지 않을 수 있다. 다시 나오면 BE 담당자에게 전달한다.

## 하지 않을 것

- 내 정보 조회·수정 화면(-218)
- BE 코드와 `docs/api` 명세 변경. 어긋남을 찾으면 BE 담당자에게 전달한다.
- 세대원 카드에 「모름」 입력 추가(Figma에 없음)
- 400 오류의 칸별 표시. `ApiError`에 `errors[]`가 없고 화면이 잘못된 값을 먼저 막는다.
- `mockCatalog.json` 정리. 개발용 「추가 질문 전체」 전용이고 연결과 상관없다.
- 직접 확인할 사항(-418·-465)

## 남은 위험

- Q14-2 보호종료일: BE가 앞으로의 날짜를 허용하기 전에는 예정일을 넣으면 「저장하지 못했어요」가 나온다. 이번에는 FE를 바꾸지 않는다.
- 명세대로 `remainingQuestionIds`로 거르면, `입력하기`로 함께 연 모름 질문은 이 목록에 없어 뒤 차례가 빠질 수 있다. 줄에 `questionIds`가 여럿이고 앞 질문을 저장할 때만 생긴다. 빠진 질문은 줄의 `입력하기`로 다시 열 수 있다.
- A23은 답마다 판정을 돌려서 엔진이 느리면 저장이 늦어진다.

## 열린 질문

1. 티켓 완료 기준의 내 정보 2건을 어떻게 할까? 추천: -323에서 빼고 -218에 옮긴다. -218은 화면 구현 티켓이고 「API 연동은 별도 Story」라고 적혀 있어 이 문구도 함께 고친다. S1에서 빼기로 한 범위라 그대로 두면 -323을 완료할 수 없다.
