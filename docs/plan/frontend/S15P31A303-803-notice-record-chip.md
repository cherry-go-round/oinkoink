# S15P31A303-803 — 공고 상세에 신청 기록 상태 칩 붙이기(진행 단계 바꾸기·종료 처리)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-803
- 브랜치: `feat/S15P31A303-803-notice-record-chip`
- 완료 기준:
  - [ ] 공고 상세 상단에 그 공고의 신청 기록 상태 칩(B2 `noticeId`)을 보인다. 기록 2건 이상·1건·없음 모습. 기록 없음은 신청할 주택이 있어도 「+ 신청 기록」(V3)이고, 누르면 이 공고가 고정된 기록 등록(`/applications/new?noticeId`)으로 간다
  - [ ] 칩을 누르면 홈과 같은 진행 단계 팝오버(진행 단계 + 미선정·취소·포기). 「기록 삭제」와 삭제 확인 창은 두지 않는다
  - [ ] 종료 기록도 칩에 결과(계약 완료·미선정·취소·포기·그 외 종료)를 보이고, 진행 상태를 고르면 진행 중으로 되돌린다(B4)
  - [ ] 칩 글자가 바뀔 때 크로스페이드 150ms(`useCrossfadeText`), 「동작 줄이기」면 바로 바뀐다
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면 확인

## 왜 필요한가

신청 관리 카드를 누르면 공고 상세로 가고(11/15), 신청 상세 화면은 -821에서 없어진다. 그래서 진행 단계 바꾸기와 종료 처리를 공고 상세에서 해야 하는데, 지금 공고 상세에는 신청 기록을 보이거나 남기는 곳이 없다. 칩은 신청 기록만 맡고, 신청할 주택 정하기는 주택 탭이 맡는다(-841).

디자인: Figma 05 「NTC-04-5 공고 상세 · 신청 기록 칩 · 확정 (11/16)」(`2876:2084`)

## 할 일 — 파일 단위

칩 상태 계산(순수 함수)

- `frontend/src/features/noticeDetail/recordChip.ts`(새 파일): B2 진행 중·종료 목록에서 이 공고(`noticeId`) 기록을 골라 칩 모양을 정한다.
  - 0건: 「+ 신청 기록」, 연한 남회색(`#EEF2F8`) + 남색 글자, + 아이콘
  - 진행 중 1건: 진행 단계 글자(신청 관리 카드 배지와 같은 `getStatusBadgeLabel`) + ⌄, 연한 남회색
  - 종료 1건: 결과 글자와 색(신청 관리 종료 배지와 같은 `getClosedBadge`: 계약 완료 초록, 미선정·취소·포기·그 외 종료 회색) + ⌄
  - 2건 이상: 「신청 기록 N건」 + ⌄
- `frontend/src/features/noticeDetail/recordChip.test.ts`(새 파일): 위 네 경우, 다른 공고·직접 입력(`noticeId: null`) 기록을 빼는지

데이터

- `frontend/src/features/noticeDetail/hooks/useNoticeRecordChip.ts`(새 파일): `useHousingApplications('ACTIVE')`·`('CLOSED')`를 그대로 쓰고 `recordChip`으로 바꾼다. 같은 캐시라 진행 단계 저장(`applicationKeys.all` 무효화)과 기록 등록 뒤 새로 받기가 그대로 반영된다. 받는 중·실패면 칩을 숨긴다(틀린 「+ 신청 기록」을 보이지 않게)

화면

- `frontend/src/features/noticeDetail/components/ApplicationRecordChip.tsx`(새 파일): 칩을 누르면 할 일. 칩 모양은 `RecordChipButton.tsx`, 팝오버 값은 `RecordProgressMenu.tsx`(둘 다 새 파일, 시트와 같이 쓴다)
  - 0건 → `router.navigate({ pathname: '/applications/new', params: { noticeId } })`
  - 1건 → 칩 위치를 재서 `ProgressEditMenu`를 연다. 진행 중은 신청 관리 진행 중 카드와, 종료는 신청 상세의 종료 팝오버(`CurrentStatusCard`)와 같은 값을 넘긴다. 저장은 `useApplicationStatusEditor`
  - 2건 이상 → 기록 목록 시트
  - 모양이 바뀌면 칩 전체(바탕·글자·아이콘)를 `useCrossfadeText`로 크로스페이드(150ms, 「동작 줄이기」면 바로)
  - 저장 실패는 화면 토스트(`useDetailToast`에 문구 하나 추가)
  - 계약 완료로 바꾸면 신청 관리와 같은 `ContractCelebrationSheet`
- `frontend/src/features/noticeDetail/components/NoticeRecordListSheet.tsx`(새 파일): 공통 `SheetModal`. 「이 공고의 신청 기록 N건」, 줄마다 신청 유형·주택형과 단계 칩, 줄의 칩을 누르면 그 기록의 `ProgressEditMenu`
- `frontend/src/features/noticeDetail/components/NoticeSummarySection.tsx`: 상태 줄(접수 중 · 마감) 오른쪽에 칩 자리를 받는다
- `frontend/src/features/noticeDetail/screens/NoticeDetailScreen.tsx`: 칩을 상태 줄에 넘긴다

공통(구현 중 더함, 11/16)

- `frontend/src/features/housingApplication/hooks/useHousingApplications.ts`: `useApplicationStatusEditor`에 선택 옵션 `onSaveError` 하나. 공고 상세가 저장 실패를 토스트로 알리려고 더했다. 목록·상세는 그대로 `hasSaveError`를 쓴다(-821 변경 파일에 없음)
- `frontend/src/components/Badge.tsx`: 톤별 색 표를 `BADGE_TONE_COLORS`로 export. 칩이 신청 관리 배지와 같은 색을 쓴다
- `frontend/src/theme/spacing.ts`: `recordChipHeight: 32`
- `frontend/src/features/housingApplicationForm/screens/ApplicationRecordScreen.tsx`: 공고를 고정해 들어온 등록은 마치면 공고 상세로 돌아간다(신청 관리로 가지 않게, 사용자 의견)

웹 목

- `frontend/src/features/housingApplication/mocks.ts`: `mock-record-seoul`에 종료 기록 하나를 더해 2건 이상 칩을 볼 수 있게 한다(목 등록 B10은 B2 목록에 기록을 더하지 않아 등록으로는 만들 수 없다)

## 검증 — 단계 → 확인 방법

- 칩 상태 계산 → `recordChip.test.ts`
- 로컬 검사 4종 → `frontend`에서 `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`
- 웹 목 화면(frontend-web-mock) → 공고 상세에서
  - 기록 없음: 「+ 신청 기록」 → 이 공고가 고정된 기록 등록, 등록하고 돌아오면 칩이 진행 단계로 바뀐다
  - 진행 중 1건: 팝오버에서 단계 바꾸기, 미선정·취소·포기로 종료, 계약 완료 축하 시트
  - 종료 1건: 결과 색, 진행 단계를 골라 진행 중으로 되돌리기
  - 2건 이상: 기록 목록 시트 → 줄 칩 → 팝오버
  - 칩 글자 크로스페이드, 「동작 줄이기」면 바로 바뀌는지
- 신청 관리 진행 중 카드·종료 카드의 기존 동작이 그대로인지 → `ApplicationListScreen.test.tsx` 통과, 웹 목에서 한 번 확인

## 하지 않을 것

- 기록 삭제·삭제 확인 창(11/16 결정으로 없앰)
- 기록 목록 시트의 「+ 이 공고 신청 기록 추가」, 기록 등록 때 신청할 주택 미리 고르기(-805)
- 주택 탭 신청할 주택 바로 고르기(-841)
- 신청 상세 화면 지우기와 입구 돌리기, 신청 관리 종료 카드 → 공고 상세(-821. 11/16 결정, 머지는 -803 뒤)
- `ProgressEditMenu` 수정(-821이 고치고 있어 겹치지 않게 그대로 쓴다)

## 열린 질문

없음. 「종료 카드 → 공고 상세」는 -821에 맡기기로 했다(11/16). -803 완료 기준에서 그 줄을 지웠다.
