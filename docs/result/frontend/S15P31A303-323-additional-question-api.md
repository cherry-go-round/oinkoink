# S15P31A303-323 — 추가 질문 API 연동(A22~A27)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-323
- 브랜치: `feat/S15P31A303-323-additional-question-api`
- 계획서: [S15P31A303-323-additional-question-api.md](../../plan/frontend/S15P31A303-323-additional-question-api.md)
- 한 줄 요약: 추가 질문 FE를 -455(A24~A27)와 -309(A22·A23) 구현에 맞추고 실서버에서 A22~A27을 확인했다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/additionalQuestions/types.ts` | A24·A25 요청 상태를 좁힘. A23 `remainingQuestionIds`, null 가능한 `purpose`·자녀 `birthDate` |
| `.../answers.ts` | REGION을 5자리 코드로 보내고 읽음 |
| `.../flow.ts` | 남은 질문 목록으로 다음 질문을 거름 |
| `.../api.ts` | A22 404 `ASSESSMENT_NOT_FOUND`면 판정을 만들고 한 번 다시 부름 |
| `.../hooks/useQuestionSheet.ts` | 남은 질문 반영, `GATE_NOT_ANSWERED` 처리, 사라진 질문 뒤 다시 조회, 세대원 목록을 A22로 다시 받는 `reloadMembers` |
| `.../labels.ts` | 카드 요약 `getMemberSummary`와 모름 문구, 오류 안내 문구 2개 |
| `.../components/HouseholdMemberQuestion.tsx`, `.../components/AdditionalQuestionSheet.tsx` | 세대원 404·409 처리, 목록 안내 |
| `.../components/QuestionFields.tsx`, `.../components/AdditionalQuestionEntryCard.tsx` | `birthDate`·`purpose`가 null일 때 표시 |
| `.../mocks.ts` | 카드 정렬, 404·409, `isComplete`, `OTHER` 이름, `remainingQuestionIds`를 서버와 맞춤 |
| `.../api.test.ts`(새로), `.../answers.test.ts`, `.../flow.test.ts`, `.../mocks.test.ts` | 위 동작의 시험 |

자녀 추가(A27)는 대조 결과 서버와 같아서 바꾸지 않았다.

## 3. 코드

### 남은 질문

A23이 다시 판정한 `remainingQuestionIds`가 있으면 뒤에 남은 질문 중 그 목록에 있는 것만 이어 묻는다. `null`이면 처음 목록을 쓴다. 방금 답으로 열린 뒤 질문은 목록과 상관없이 끼워 넣는다. mock은 개발용 전체 질문을 저장할 때 `null`을 준다. 그래야 개발용 칩으로 연 질문이 끊기지 않는다.

### 판정 기록이 없을 때

세대원을 고치면 입력 버전이 올라 A22가 404를 낸다. 입구 카드, `입력하기`, 세대원 다시 받기가 모두 `getAdditionalQuestions`를 쓰므로 여기서 `getAnalysis`(A1, 404면 A2)를 부르고 한 번 다시 부른다.

### 오류

- A23 404 `QUESTION_NOT_FOUND`, 409 `QUESTION_NOT_AVAILABLE`·`GATE_NOT_ANSWERED`: 안내 문구를 보여 주고 다음 질문으로 간다. 시트를 닫으면 판정 결과와 A22를 다시 부른다. 저장 완료 문구와 섞이지 않게 저장 여부와 따로 표시한다.
- 세대원 404 `MEMBER_NOT_FOUND`: 목록을 A22로 다시 받는다. A22가 실패하면 그 카드만 뺀다.
- 세대원 409 `MEMBER_NOT_DELETABLE`: 카드 화면을 유지하고 「이 세대원은 삭제할 수 없어요.」를 보여 준다.
- 400 `VALIDATION_FAILED`: 시트를 유지하고 저장 실패 문구를 보여 준다. `ApiError`에 `errors[]`가 없어 칸별 표시는 하지 않았다.

### 카드 요약과 mock

서버는 모름도 답으로 보아 `isComplete`를 참으로 준다. 그래서 「정보 입력 필요」는 `isComplete`만 보고 정하고, 값이 없는 칸은 「생년월일 모름」, 「등본 모름」으로 보여 준다. mock 카드는 서버처럼 관계 순서, 온보딩 카드, 따로 사는 가족 순서로 세운다.

## 4. 검증 결과

기준: develop `a3ea074`(-309 포함).

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx tsc --noEmit` | 성공 |
| `npx jest` | 전체 29개 묶음 416개 통과 |
| `npx expo lint` | 성공 |
| `npx prettier --check src/features/additionalQuestions` | 성공 |
| 웹 mock 화면(8086), 입구 카드 → 시트 | 모름 2건 뒤 지역 질문에서 경기도·구리시를 골라 저장. 「4 / 10」으로 이어지고 콘솔 오류 없음 |
| 웹 mock 화면(8086), 세대원 카드 | 이전 기준 `ea9d4c9`에서 404 안내·목록 갱신과 카드 순서를 확인. 404는 임시 코드로 냈고 지웠다 |

| 에뮬레이터 + 실서버, QA 계정(11/05) | A22 200, 서버 질문 `Q22-7p`·`Q22-7`·`Q22-3p:parents-together`·`Q19-1` 저장 200, 지역 `Q02-1` 저장 200 |
| 에뮬레이터 + 실서버, 세대원·자녀 | A27 200, A24 200, A25 200(온보딩 카드·직접 더한 카드), A26 200. 세대원 추가 뒤 A22 404 → 판정 생성 → 200. 임시 코드로 시트를 연 시험이고 코드는 지웠다 |
| DB 읽기 전용 조회 | `member_household_person`에서 더한 자녀, 자녀별 `is_adopted`, 수정한 생년월일, 삭제된 행을 확인. 답마다 `assessment_record`가 생기는 것을 확인 |

- 생략·실행 불가 항목과 이유:
  - 세대원 카드를 서버 A22 응답으로 연 것: 확인하지 못했다. Q05-1이 나오는 공고가 없어 임시 질문으로 시트를 열었다.
  - 필요 없어진 질문 빠짐: 서버 목록대로 시트가 줄어드는 것은 임시 질문에서 보았다. 실제 질문끼리는 단위 시험으로만 확인했다.
  - 409 화면: 온보딩 카드에는 삭제 버튼이 없어 화면으로 낼 수 없다. mock 응답만 단위 시험으로 확인했다.
  - 모름 요약: 단위 시험으로만 확인했다. FE가 세대원 `UNKNOWN`을 보내지 않아 화면으로 낼 수 없다.
- 최신 기준 브랜치 반영 여부: 반영. develop `a3ea074`까지 fast-forward했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 내 정보 화면 표시·수정 재조회(범위 처리 미정)
- 남은 작업·위험:
  - Q19-2: 자녀별 선행 Q19-1에 일부 자녀만 「네」로 답하면 뒤 질문 저장이 409로 실패했다. 앱은 안내 뒤 다음 질문으로 넘어간다. BE 담당자에게 전달한다.
  - 「모름」 저장과 저장 범위(`saveScope`)는 실서버에서 따로 보지 않았다. 단위 시험으로 확인했다.
  - Q14-2 보호종료일: FE는 앞으로의 날짜를 받지만 서버는 오늘 이전만 받는다. 예정일을 넣으면 저장 실패 문구가 나온다. 특수한 상황이라 나중에 BE에 요청하기로 했다(11/05).
  - Q05-1 세대원 목록을 `완료`해도 입구 카드에 다시 나올 수 있다. 실서버에서 본다.
  - `입력하기`로 함께 연 모름 질문은 남은 질문 목록에 없어 뒤 차례가 빠질 수 있다. 줄의 `입력하기`로 다시 열 수 있다.
- 전달 상태: 커밋·push 뒤 사용자가 MR을 만든다.
