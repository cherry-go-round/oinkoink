# S15P31A303-556 — 내 정보 수정 뒤 판정 결과 다시 불러오기

## 티켓·완료 기준

- 티켓: [S15P31A303-556](https://ssafy.atlassian.net/browse/S15P31A303-556)
- 브랜치: `feat/S15P31A303-556-profile-assessment-refetch` (worktree `.claude/worktrees/S15P31A303-556`, `origin/develop` d7da86a7 기준)
- 완료 기준:
  - [ ] 내 정보를 바꿔 저장하면 홈·목록·상세·내 분석의 판정 결과가 새 값으로 바뀐다
  - [ ] 같은 값을 다시 저장해도 화면이 깨지지 않는다
  - [ ] 판정 요청 실패 시 이전 결과 대신 실패 상태가 보인다

## 왜 필요한가

내 정보 저장(U4, -517)이 성공해도 [ProfileEditScreen.tsx:149](../../../frontend/src/features/profile/screens/ProfileEditScreen.tsx)에서 프로필 쿼리만 무효화한다. 그래서 홈 「내게 맞는 공고」 건수(A20), 공고 목록 배지(A11), 공고 상세·내 분석 탭(A1·A3·A4)에 저장 전 판정이 남는다. BE에는 별도 재확인 API가 없다. 저장 때 입력 버전을 올리고 다음 조회 때 다시 판정한다(-573·-574). 따라서 FE는 저장 뒤 판정을 쓰는 쿼리를 무효화하면 된다.

공고 쪽이 분석·정정 반영 중이면 A1이 `UPDATING`과 `retryAfterSeconds`(30초)를 내린다. 지금 FE는 이 값을 읽지 않아 사용자가 직접 새로 고쳐야 한다.

## 할 일 — 파일 단위

- `frontend/src/features/profile/invalidateAssessmentQueries.ts` (새 파일): 판정 결과를 쓰는 쿼리를 한 번에 무효화하는 함수.
  - `homeKeys.all`: A20 건수, B1 카드 순위
  - `noticeKeys.all`: A11 목록 배지, A13 건수
  - `noticeDetailKeys.all`: A1 판정, A3 조건, A4 순위, A5 선정 방식(내 분석 탭 포함)
  - `additionalQuestionKeys.all`: 내 정보가 바뀌면 남은 추가 질문도 바뀐다
  - `applicationKeys.all`: B2·B3 신청 관리의 판정 순위
- `frontend/src/features/additionalQuestions/hooks/useQuestionSheet.ts`: 시트를 닫은 뒤 다시 부르는 `refreshResults`도 위 함수를 쓴다. 추가 질문 답도 판정을 바꾸는데, 지금은 목록 배지와 홈 건수가 남는다.
- `frontend/src/features/profile/screens/ProfileEditScreen.tsx`: 저장 성공 `onSuccess`에서 프로필 쿼리와 함께 위 함수를 부른다. 프로필만 `await`하고, 나머지는 기다리지 않고 화면을 닫는다. 보고 있지 않은 화면은 무효 표시만 되고 다시 열 때 부른다.
- `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts`: `analysisQuery`에 `refetchInterval`을 넣는다. 받은 판정이 `UPDATING`이고 `retryAfterSeconds`가 있으면 그 초 뒤에 다시 부르고, 아니면 멈춘다. 「분석 중」 표시는 -215 몫이라 건드리지 않는다.
- `frontend/src/features/profile/invalidateAssessmentQueries.test.ts` (새 파일): QueryClient에 각 키를 넣고 함수를 부른 뒤 판정 쿼리는 무효가 되고 무관한 쿼리(예: `commuteKeys`)는 그대로인지 확인한다.
- 상세 재조회 주기를 고르는 부분은 순수 함수(`getAnalysisRefetchInterval`)로 빼서 같은 hooks 파일 옆 테스트에서 확인한다.

-333(MR 대기)과 파일이 겹쳐도 피하지 않는다. 겹치면 -333 머지 뒤 rebase하면서 충돌을 고친다(11/10 사용자 결정). mock의 기존 `UPDATING` 시나리오(`retryAfterSeconds: 3`)를 그대로 쓴다.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `npm test`(frontend). 무효화 대상 키와 재조회 주기 함수를 확인한다.
- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`
- 저장 뒤 화면 갱신(실서버, QA 계정) → 공고 상세 판정·목록 배지·홈 건수를 기록한 뒤, 판정에 영향을 주는 값(예: 월평균 소득)을 바꿔 저장하고 세 화면이 새로 불러오는지 본다. A1 응답의 `assessmentId` 변화와 화면 값을 하나씩 대조한 뒤 값을 원래대로 되돌린다.
- 같은 값 다시 저장 → 수정 화면에서 바꾸지 않고 저장했을 때, 또는 바꿨다 되돌렸을 때 세 화면이 오류 없이 같은 결과를 보이는지 확인한다.
- 실패 상태 → mock 서버에서 A1 실패 시나리오로 상세가 이전 판정 대신 실패 상태를 보이는지 확인한다(기존 동작 유지 확인). 목록은 대상이 아니다.
- `UPDATING` 재조회 → mock `UPDATING` 시나리오에서 3초마다 A1을 다시 부르고, `JUDGED`가 오면 멈추는지 네트워크 로그로 확인한다.

## 하지 않을 것

- `UPDATING`·「분석 중」 표시 문구·모양 (-215)
- BE 변경. 재판정은 다음 조회 때 BE가 한다(-573·-574)
- 홈·목록의 `UPDATING` 자동 재조회. A11·B1에는 `retryAfterSeconds`가 없다
- 공고 목록이 다시 부르다 실패할 때 받은 카드를 지우기. 완료 기준 3은 공고 상세(A1)에만 적용한다(11/10 사용자 결정)
- -333의 중복신청 쿼리(`multipleApplication`) 무효화. B14는 신청 기록 기준이라 내 정보와 무관하고, 아직 develop에 없다

## 열린 질문

없음. 11/10 사용자 결정: 신청 관리(B2·B3)도 무효화하고, 추가 질문 시트 저장도 같은 함수를 쓰며, 공고 목록 실패 처리는 지금대로 둔다.
