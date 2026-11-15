# S15P31A303-820 — [FE][APP] 홈 「내 공고」 카드를 신청 관리 진행 중 카드와 같게 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-820](https://ssafy.atlassian.net/browse/S15P31A303-820)
- 브랜치: `feat/S15P31A303-820-home-application-card`
- 기준 시안: Figma 08 신청 관리 진행 중 카드 `2555:3612`(11/15 확정). 홈 시안 `1987:1974`는 예전 모양이라 따르지 않는다.
- 완료 기준:
  - [ ] 홈 「내 공고」 카드가 신청 관리 진행 중 카드와 같은 모양이다(상태 배지, 신청한 주택·경로 줄, 진행 단계, 다음 할 일 상자, 중복신청 안내)
  - [ ] 겹치는 부분을 공용 컴포넌트 하나로 합쳐 두 화면이 같은 컴포넌트를 쓴다
  - [ ] 홈에만 있는 동작(진행 막대 채우기 애니메이션, 계약 완료 뒤 축하 팝업)은 prop으로 켜고 끈다
  - [ ] 카드 누름·수정 메뉴·중복신청 안내 누름 등 기존 이동과 동작이 두 화면에서 그대로다
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면 확인

## 왜 필요한가

홈 카드(B1)와 신청 관리 카드(B2)가 같은 신청 기록을 다른 데이터·다른 컴포넌트로 그려, 한쪽을 고쳐도 다른 쪽이 남는다. B1에는 주택 줄(`house`)·다음 일정(`nextSchedule`)이 없어 모양을 맞출 수 없으므로, 홈도 B2를 쓰고 카드 컴포넌트를 하나로 합친다.

## 결정(11/15 사용자 확인)

- 홈 「내 공고」는 B1 대신 신청 관리와 같은 B2 진행 중 목록(`useHousingApplications('ACTIVE')`)과 B15 중복신청 바(`useApplicationNoticeBars`)를 쓴다. 캐시를 같이 써서 한쪽에서 바꾸면 다른 쪽도 바뀐다.
- 홈에는 카드 **한 장**만 보인다. 다음 할 일 마감이 가장 가까운 기록(`nextTask.daysLeft`가 가장 작은 것)이다.
  - 날짜가 없거나 지난 기록(`daysLeft === null`)은 날짜 있는 기록 뒤로 보낸다.
  - 같으면 B2 순서(최근 등록순)에서 앞선 기록이다.
  - 나머지는 머리의 「전체 보기」로 신청 관리에서 본다(지금과 같다).

## 할 일 — 파일 단위

- `features/housingApplication/components/ActiveApplicationCard.tsx`: 공용 카드로 쓴다. 홈 전용 동작을 prop으로 받는다.
  - `isStepFillAnimated`(기본 끔): 단계가 올라가면 막대를 왼쪽부터 채운다.
- `features/housingApplication/components/StatusSteps.tsx`: 홈 카드의 막대 채우기(`useStepFills`, 「동작 줄이기」 존중)를 옮겨 `isAnimated` prop으로 켠다. 꺼져 있으면 지금처럼 그린다.
- `features/home/screens/HomeScreen.tsx`
  - B1 호출·화면 안의 상태 덮어쓰기(`statusOverrides`·`removedIds`)를 빼고, B2·B15·`useApplicationStatusEditor`를 쓴다. 진행 단계 수정이 이제 B4로 저장된다.
  - 카드 한 장을 고르는 함수를 쓰고 `ActiveApplicationCard`를 그린다(`isStepFillAnimated`).
  - 계약 완료: 고른 순간의 카드를 팝업을 닫을 때까지 붙잡아 두고 마지막 칸을 채운다. 저장(`onContractCompleted`)과 채우기(`onStepFillEnd`)가 끝나고 300ms 뒤 지금의 `ContractCompletePopup`을 띄운다. 신청 관리의 축하 시트로 바꾸지 않는다(11/16 사용자 요청: 마지막 칸이 찬 뒤 팝업).
  - 중복신청 바를 누르면 신청 관리와 같은 안내 시트(`MultipleApplicationNoticeSheet`)와 근거 시트(`useMultipleApplicationEvidenceSheet`)를 연다.
  - 「공고 일정」의 내 신청 줄 연결(`applicationIdByNoticeId`)을 B2 진행 중 목록으로 만든다.
  - 개발용 mock 시나리오 고르기는 신청 관리 mock 시나리오(`setMockApplicationScenario`)를 바꾸게 한다.
- `features/home/pickHomeApplication.ts`(+ 테스트): 한 장 고르는 순수 함수(위 규칙).
- 지울 것(홈에서 더 쓰지 않음):
  - `features/home/components/MyApplicationCard.tsx`
  - `features/home/api.ts`의 `listHomeApplications`·`toHomeApplications`, `hooks/useHomeSections.ts`의 `useHomeApplications`, `types.ts`의 `MyApplication`·`HomeApplicationsResponse`, `mocks.ts`의 B1 시나리오, `api.applications.test.ts`, `queryKeys.ts`의 `applications`
  - `api/mocks/index.ts`의 B1(`/me/home/applications`) mock 경로
  - B1 무효화를 부르던 곳(`housingApplicationForm/hooks/useApplicationRecordFlow.ts`)은 B2 키(`applicationKeys.all`)를 다시 받게 바꾸고, 판정 무효화 테스트(`profile/invalidateAssessmentQueries.test.ts`)에서 B1 키를 뺀다
  - `home/types.ts`의 `AgencyCode`(홈 카드만 썼다)
- `MultipleApplicationNoticeRow`는 02 공고 상세가 계속 쓰므로 남긴다.

## 검증 — 단계 → 확인 방법

- 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npx jest --ci`
- 카드 고르기 → 단위 테스트: 마감 가까운 순, 날짜 없음은 뒤, 같으면 B2 순서, 0건이면 빈 화면
- 웹 목(375×812) 홈 → 카드 한 장이 신청 관리 진행 중 맨 위 같은 모양(배지·주택 줄·막대·다음 할 일·빨간 바)이고 마감 가장 가까운 기록인지
- 동작 → 홈 카드 빈 곳·공고명은 공고 상세, 다음 할 일 상자는 신청 상세, 「수정」 메뉴로 단계 올리면 막대가 칸마다 차고 신청 관리 탭에도 반영, 계약 완료면 팝업, 빨간 바는 안내 시트
- 신청 관리 → 진행 중 탭이 전과 같은지(애니메이션 없음)
- 「공고 일정」 내 신청 줄 → 신청 상세로 가는지

## 하지 않을 것

- B1 백엔드 API 변경·삭제(FE에서 부르지 않을 뿐이다)
- 신청 관리 축하 시트와 홈 축하 팝업 통일
- 02 공고 상세의 중복신청 안내(`MultipleApplicationNoticeRow`) 변경
- Figma 홈 시안 갱신(필요하면 따로)

## 알려 둘 변화

- 홈의 중복신청 안내가 파란 상자(「상태 등록하기」·「공고문 안내 보기 ›」)에서 신청 관리와 같은 빨간 한 줄 바로 바뀐다. 누르면 안내 시트가 열리고, 시트 안에서 공고문 안내를 본다.
- 계약 완료로 저장하면 기록이 종료로 넘어가 다시 받은 목록에서 빠진다. 홈은 팝업을 닫을 때까지 그 카드를 계약 완료 상태로 남겨 두고, 닫으면 다음 카드가 온다.

## 열린 질문

- 없음
