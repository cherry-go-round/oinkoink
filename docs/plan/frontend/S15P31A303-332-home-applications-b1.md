# S15P31A303-332 — 홈 「내 공고」를 B1(옛 A22) 새 계약에 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-332](https://ssafy.atlassian.net/browse/S15P31A303-332) (Home 화면 API 연동, 진행 중)
- 브랜치: `fix/S15P31A303-332-home-applications-b1`
- 이번 작업의 완료 기준:
  - [ ] B1 응답에 `nextSchedule`이 없어도 「내 공고」가 오류 없이 그려진다. 카드에서 다음 일정 줄을 뺀다.
  - [ ] `statusFlow`가 `STANDARD` · `STANDARD_NO_DOC_TARGET` · `HOUSING_SEARCH` · `null` 모두에서 카드가 그려진다. `null`이면 진행 막대를 숨기고 현재 상태만 보인다.
  - [ ] `WAITLIST`·`AWAITING_OCCUPANCY`를 타입·진행 단계 표·mock에서 뺀다.
  - [ ] `assessment`가 null이거나 `rank`가 null이어도 요약 줄이 오류 없이 나온다. `JUDGED` + `RANKED` + 값이 있을 때만 「예상 n순위」.
  - [ ] 직접 입력 기록(`agency`가 자유 문자열이거나 null)도 카드가 그려진다.
  - [ ] 실서버(-375 배포본)에서 「내 공고」가 「불러오지 못했어요」 없이 보인다.

## 왜 필요한가

- -375에서 홈 신청 기록 카드 API가 구현됐고 명세에서 A22가 B1로 바뀌었다(develop 머지 완료). FE는 아직 -332(!143) 때의 옛 A22 계약 그대로다.
- 지금 코드로 새 응답을 받으면 이렇게 깨진다.
  - `nextSchedule`이 없어(`undefined`) `toNextSchedule`에서 오류가 나고, 기록이 하나라도 있으면 「내 공고」 전체가 실패한다.
  - `statusFlow: null`이면 `STATUS_FLOWS[null].steps`에서 카드 렌더링이 실패한다.
  - `JUDGED`인데 `rank`가 null이면 요약 줄 계산에서 오류가 난다.
- 전달 문서는 `statusFlow`를 `STANDARD` · `HOUSING_SEARCH` · `null`로 설명하지만, 명세 B1·「Reference · 신청 관리 코드」에는 -252가 더한 `STANDARD_NO_DOC_TARGET`(당첨 먼저: 신청 완료 · 당첨·예비 · 계약 완료)도 있다. 둘 다 받게 한다.

## 할 일 — 파일 단위

- `frontend/src/features/home/types.ts`
  - `StatusFlow`: `WAITLIST`를 빼고 `STANDARD_NO_DOC_TARGET`을 더한다. 응답·화면 타입은 `StatusFlow | null`로 바꾼다.
  - `HousingApplicationStatus`에서 `AWAITING_OCCUPANCY`를 뺀다.
  - `NextSchedule`·`HomeNextScheduleResponse`·`MyApplication.nextSchedule`을 지운다.
  - `agency`는 `string | null`로 받는다(로고는 아는 코드만).
  - `rank`는 null일 수 있게 한다. A22 → B1로 주석을 고친다.
- `frontend/src/features/home/api.ts`: `toNextSchedule`·`getStatusMessage`를 지우고, 요약 줄의 `rank` null을 안전하게 처리한다.
- `frontend/src/features/home/statusFlow.ts`
  - `WAITLIST` 표를 지우고 `STANDARD_NO_DOC_TARGET` 표를 더한다.
  - `statusFlow`가 null일 때의 선택지(명세: 위 상태 전부)와 상태 이름을 둔다.
- `frontend/src/features/home/components/MyApplicationCard.tsx`
  - 다음 일정 줄과 `today` prop을 지운다. 「진행 단계 수정」 버튼은 그대로 둔다.
  - `statusFlow`가 null이면 진행 막대 대신 현재 상태 한 줄을 보인다.
  - 공고 미연결이면 요약 자리에 「직접 입력」을 보인다.
- `frontend/src/features/home/screens/HomeScreen.tsx`: 카드에 넘기던 `today`만 뺀다. 그 밖은 바꾸지 않는다(-327 MR !174와 겹치지 않게).
- `frontend/src/features/home/mocks.ts`: B1 응답 모양으로 고친다(`nextSchedule` 삭제). 「진행 중 · 대기자」 시나리오는 「진행 중 · 직접 입력」(`statusFlow: null`, `agency` 자유 문자열, `assessment: null`)으로 바꾼다.
- 테스트(`frontend/src/features/home/api.applications.test.ts` 새 파일): `toHomeApplications`가 `nextSchedule` 없는 응답, `statusFlow: null`, `assessment: null`, `rank: null`, `UPDATING`, 직접 입력 `agency`를 오류 없이 바꾸는지 확인한다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`가 통과한다.
- mock 웹(`EXPO_PUBLIC_USE_MOCK=true` 임시) → 시나리오 다섯 개(단지형·물색형·직접 입력·계약 완료·신청 없음)에서 카드가 그려진다. 다음 일정 줄이 없다. 직접 입력은 막대 없이 현재 상태가 보인다.
- 실서버(에뮬레이터, `.env` 그대로) → 「내 공고」가 오류 없이 카드나 「진행 중인 신청이 없어요」로 보인다. 기록이 없으면 빈 카드까지만 확인하고, 그렇게 결과 문서에 남긴다.

## 하지 않을 것

- 상태 변경·종료 목록 이동의 서버 저장(B4, -186). 지금처럼 화면 안 임시 동작으로 둔다.
- 진행 단계 수정 메뉴에 「현재 상태 모름」(`UNKNOWN`) 선택지 추가. 명세 B1 대응표에 없고 상태 변경 API(-186)와 함께 정한다.
- 중복신청 안내(-376) 연결. `null`이면 줄을 숨기는 지금 동작을 유지한다.
- 홈 「마감」 칸(-389) 추가. 관심 지역·`HomeScreen` 구조 변경(-327 MR !174).

## 열린 질문

없음. `statusFlow: null` 카드는 막대 자리에 「현재 상태 · ○○」 한 줄(보조 글자색)을 보이고, 공고 미연결이면 요약 줄을 「직접 입력」으로 하기로 확인받았다(Figma에 이 경우 없음).
