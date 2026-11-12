# S15P31A303-723 — 기능 폴더 안 배치를 README 틀에 맞추기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-723
- 브랜치: `refactor/S15P31A303-723-feature-folder-layout`
- 계획서: [S15P31A303-723-feature-folder-layout.md](../../plan/frontend/S15P31A303-723-feature-folder-layout.md)
- 한 줄 요약: 중복신청 훅을 `hooks/`로, 알림 최상위 파일을 `push/`·`permission/`으로 옮기고, 화면·컴포넌트 8곳의 react-query 호출을 `hooks/`의 훅으로 뺐다. 기능 폴더 README에 서버 호출 위치와 틀에 없는 파일의 자리를 적었다. 화면 동작은 바꾸지 않았다.

## 2. 구조

```text
features/
├── multipleApplication/hooks/
│   ├── useMultipleApplicationNotices.ts       ← hooks.ts
│   └── useMultipleApplicationEvidenceSheet.tsx ← evidence.tsx
├── notification/
│   ├── api.ts                ← preferencesApi.ts + pushDeviceApi.ts(합침)
│   ├── push/                 installationId·notificationRoute·pushNotificationEvents(+web)·registerPushDevice(+web)·remotePush·receivedNotifications·receivedNotificationStore(-732) (+테스트)
│   └── permission/           consentSheetRequest·notificationPermission(+web)·permissionStatus (+테스트)
├── home/hooks/useHomeSections.ts                  새 훅 3개(A20·A21·B1)
├── schedule/hooks/useMonthSchedules.ts            새 훅
├── documentCheck/hooks/
│   ├── useApplicationDocuments.ts                 B20 지금 단계·다른 단계(서류 체크·상세가 같이 씀)
│   ├── useDocumentChecklist.ts                    서류 체크 조회 묶음
│   ├── useDocumentCheckSave.ts                    체크 저장(낙관적 갱신)
│   ├── useDocumentDetail.ts                       서류 상세 조회 묶음
│   └── usePrepareDocument.ts                      「준비 완료로 표시」
├── announcementDetail/hooks/useNoticeSummary.ts   A14 요약(월드컵이 씀)
├── profile/hooks/useSaveProfileSection.ts         내 정보 영역 저장
├── applicationRecord/hooks/useApplicationNoticeSearch.ts
├── statusConfirmation/hooks/useStatusConfirmations.ts
└── README.md                                      서버 호출 위치·틀에 없는 파일 기준
```

import 줄만 바뀐 곳: `src/app/_layout.tsx`, `applicationRecord/screens/ApplicationRecordScreen.tsx`, `announcementDetail/hooks/useNoticeMultipleApplication.tsx`(-727이 만든 훅), `application/screens/ApplicationDetailScreen.tsx`·`ApplicationListScreen.tsx`, `application/screens/ApplicationListScreen.test.tsx`(-717이 만든 테스트의 `jest.mock` 경로), `notification` 안의 컴포넌트·훅·화면.

본문(서버 호출 부분)이 바뀐 곳: `HomeScreen`, `ScheduleScreen`, `DocumentChecklistScreen`, `DocumentDetailScreen`, `WorldCupScreen`, `ProfileEditScreen`, `NoticeSearchStep`, `StatusConfirmationPrompt`.

## 3. 코드

- **옮기기**: 모두 `git mv`로 옮겨 이력을 잇는다. `.web.ts` 짝과 테스트를 같은 폴더로 같이 옮겼다. 테스트의 `jest.mock('./pushDeviceApi')`는 `jest.mock('../api')`로 바꿨다.
- **알림 API 합치기**: 다른 기능처럼 `api.ts` 하나에 둔다(11/12 결정). `preferencesApi.ts`를 `api.ts`로 옮기고 `pushDeviceApi.ts`의 `replacePushDevice`를 붙였다. 함수 본문은 그대로다.
- **서버 호출 → 훅**: `queryKey`·`queryFn`·`enabled`·`retry`·`staleTime`·`placeholderData`·낙관적 갱신(`onMutate`·`onError` 되돌리기)·`onSettled`/`onSuccess`의 다시 받기를 글자 그대로 옮겼다. 훅은 화면이 쓰던 query·mutation 객체를 그대로 돌려줘, 화면의 그 아래 코드는 바꾸지 않았다.
  - 화면 상태를 바꾸는 일(토스트, 확인 시트 닫기, 뒤로 가기)은 훅 인자 콜백(`onSaveFailed`·`onSaved`·`onError`·`onPrepared`)으로 받는다.
  - `ProfileEditScreen`은 저장 본문을 `mutate(request)`로 넘기게 바꿨다. 본문은 전처럼 「저장」을 누른 시점의 값으로 만든다.
  - 서류 체크·서류 상세가 똑같이 부르던 B20(지금 단계·다른 단계 목록)은 같은 훅 `useApplicationDocuments`·`useStageDocuments`를 쓴다. 키·함수·조건이 원래 같았다.
  - 기존 훅(`useApplicationDetail` 등)과는 합치지 않았다. 같은 데이터라도 함께 부르는 호출이 달라 동작이 바뀔 수 있다.
- **화면에 남긴 것**: 저장·새로고침 뒤 캐시를 다시 받게 하는 `queryClient.invalidateQueries`·`refetchQueries`·`resetQueries`·`removeQueries`. README에 기준으로 적었다.
- **README**: 기존 구조(트리 → 기능 폴더 표 → 기능 사이 import → 범용 문단)는 그대로 두고 트리 아래에 두 항목을 더했다.
  - 서버 호출은 `hooks/`에서만 한다.
  - 틀에 없는 순수 모듈·`.web.ts`·하위 폴더·Provider를 어디에 두는지 적었다.
  - react-query 없이 API 함수를 바로 부르는 곳(공고 상세·근거 시트의 파일 열기, 추가 질문 시트의 자녀·세대원 저장, 결과 확인 시트의 저장)은 그대로 남아 있다. README에 「옮길 대상」으로 적었다.
  - 기능 폴더 표는 맡는 일이 바뀌지 않아 고치지 않았다.

## 4. 검증 결과

| 명령·확인 방법                                                                             | 결과                                                                                                                              |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                                                                   | 성공                                                                                                                              |
| `npm run typecheck`                                                                        | 성공                                                                                                                              |
| `npm run lint -- --no-cache`                                                               | 성공(경고·오류 없음, `import/no-cycle` 포함)                                                                                      |
| `npm run format:check`                                                                     | 성공                                                                                                                              |
| `npm test`                                                                                 | 82개 묶음, 920개 통과                                                                                                             |
| 옛 경로 검색(`git grep`으로 `multipleApplication/hooks'`·`/evidence'`·옮긴 알림 파일 이름) | 남은 곳 없음                                                                                                                      |
| 로컬 웹(mock 모드) 홈                                                                      | 공고 건수 5·12·3, 공고 일정, 내 공고, 중복신청 줄, 결과 확인 시트(07-5) 뜸, 「제한 내용 확인」 → 근거 시트 「중복신청 제한」 열림 |
| 신청 목록                                                                                  | 중복신청 줄 3개, 「상태 등록하기」 → 신청 상세로 이동                                                                             |
| 신청 상세                                                                                  | 중복신청 줄, 「제한 내용 확인」 → 근거 시트 열림                                                                                  |
| 공고 상세(`sh-youth-purchase-waitlist`)                                                    | 중복신청 줄 2개, 「제한 내용 확인」 → 근거 시트 열림                                                                              |
| 일정 탭                                                                                    | 10월 달력 일정, 「개발용 · 불러오기 실패 보기」 → 오류 화면                                                                       |
| 서류 체크(`mock-record-1`)                                                                 | 목록·진행률 2/5·마감 D-7·다음 단계 미리 보기, 체크 → 3/5, 개발용 저장 실패 → 「저장하지 못했어요. 체크를 되돌렸어요.」 토스트     |
| 서류 상세                                                                                  | 「준비 완료로 표시」 → 목록으로 돌아가 4/5, 다음 단계 서류(임대차계약서)는 체크 없이 안내만                                       |
| 월드컵                                                                                     | 저장 확인 화면에 공고 이름(A14) 표시                                                                                              |
| 내 정보 수정(기본 정보)                                                                    | 세대원 → 세대주 바꾸고 저장 → 확인 시트 → 내 정보로 돌아가 「세대주」 반영                                                        |
| 신청 기록 등록                                                                             | 공고 검색 「청년」 3건, 「대구」 검색 → 상태 → 등록하기                                                                           |
| 알림 설정                                                                                  | 설정 불러옴, 토글 → 「신청 일정 알림을 켰어요.」 저장                                                                             |
| 알림 동의 시트                                                                             | 신청 기록 등록 뒤 신청 관리 탭에서 시트 뜸, 「나중에」로 닫힘                                                                     |

- 확인하지 못함:
  - 웹에서 볼 수 없는 것: 푸시 수신, 푸시 기기 등록(`registerPushDevice`), 앱이 켜져 있을 때 알림 표시, 알림을 눌러 이동, 휴대폰 알림 권한 요청. `.web.ts`가 대신 돌아 웹에서는 동작하지 않는다. 정적 검사와 단위 테스트(`push/registerPushDevice`·`push/pushNotificationEvents`·`push/notificationRoute`·`push/installationId`·`permission/permissionStatus`)로만 확인했다. master 반영 전 실기기 확인은 사용자 판단으로 남긴다.
  - 내 정보 수정의 저장 실패 문구: mock에 실패 전환이 없어 보지 못했다(코드는 `onError`를 그대로 넘긴다).
- 최신 기준 브랜치 반영 여부: 880b1ddc(-728 머지) 위에서 작업·검증한 뒤, 커밋하고 `origin/develop` 936dd356(-731·-717·-727 머지)으로 rebase했다.
  - 충돌은 `AnnouncementDetailScreen.tsx` 하나였다. -727 쪽 내용을 그대로 받았다(중복신청 import가 화면에서 빠졌다).
  - -727의 새 훅 `useNoticeMultipleApplication.tsx`와 -717의 새 테스트 `ApplicationListScreen.test.tsx`의 옛 경로를 새 위치로 고쳤다.
  - -731이 `evidence.tsx`에서 바꾼 문구(「공고문 안내 보기」, 시트 제목 「다른 공고 신청 제한」)는 옮긴 파일 `hooks/useMultipleApplicationEvidenceSheet.tsx`에 그대로 들어왔다.
  - rebase 뒤 다시 실행: `npm run typecheck`·`npm run format:check`·`npm run lint -- --no-cache` 성공, `npm test` 83개 묶음·928개 통과. 옛 경로 검색 결과 없음.
  - 로컬 웹에서 다시 확인: 홈·신청 목록·신청 상세·공고 상세의 중복신청 줄과 근거 시트(「다른 공고 신청 제한」) 열림, 신청 목록 「상태 등록하기」 → 신청 상세 이동. 위 표의 다른 화면은 rebase 전 확인이다. rebase로 들어온 변경이 그 화면들의 서버 호출 코드를 바꾸지 않았다.
- push 뒤 MR에서 충돌이 나 `origin/develop` 48d4ff8d(-732 받은 알림 목록 머지)로 한 번 더 rebase했다.
  - 충돌: `src/app/_layout.tsx`의 import 줄, `notification/push/pushNotificationEvents.web.ts`의 import 줄. 두 쪽을 합쳤다(-732의 `useReceivedNotificationCollector`·`ReceivedNotification` import는 남기고, 경로는 새 위치로).
  - -732가 `pushNotificationEvents.ts`에 더한 `addReceivedNotificationListener`는 옮긴 파일 `push/pushNotificationEvents.ts`에 그대로 들어왔다.
  - -732가 알림 폴더 맨 위에 만든 받은 알림 모듈 `receivedNotifications.ts`(+테스트)·`receivedNotificationStore.ts`는 받은 푸시를 다루므로 `push/`로 `git mv`했다. 이 파일들을 쓰는 `hooks/useReceivedNotifications.ts`·`screens/NotificationListScreen.tsx`의 import 경로만 고쳤다.
  - 로컬 `.expo/types/router.d.ts`(git이 추적하지 않는 라우트 타입 캐시)가 -732의 새 라우트 `/notifications`를 몰라 타입 오류가 나서 지우고 다시 검사했다. CI에는 이 파일이 없다.
  - 다시 실행: `npm run typecheck`·`npm run format:check`·`npm run lint -- --no-cache` 성공, `npm test` 84개 묶음·938개 통과. 로컬 웹에서 홈 종 아이콘 → 알림 목록(`/notifications`)이 빈 목록 안내와 함께 열리는 것을 확인했다.
- push 직전 `origin/develop` e9b38f9c(-733 내 정보 메뉴 새 시안 머지)로 다시 rebase했다. 충돌은 없었다. -733이 고친 알림 설정 화면은 새 경로(`permission/notificationPermission`)를 그대로 쓴다. `npm run typecheck`·`npm run format:check`·`npm run lint -- --no-cache` 성공, `npm test` 84개 묶음·934개 통과(-733이 알림 문구 테스트를 줄임).

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 완료 기준의 react-query 이동 범위는 `useQuery`·`useMutation` 호출이다. react-query 없이 API를 바로 부르는 곳은 이 티켓 범위 밖이라, README에 「옮길 대상」으로 적었다.
- -727·-732와 겹치던 곳은 rebase하면서 정리했다(4장).
- -726(안 쓰는 export 정리)은 11/12 확인 때 계획서만 있었다. 이 티켓이 옮긴 파일(`multipleApplication/hooks/`, `notification/push/`·`permission/`·`api.ts`)을 -726이 고치면 경로를 맞춰야 한다.
- 오늘 다른 팀원이 같은 화면(홈·서류 체크·내 정보 수정 등)을 고치면 rebase 충돌이 날 수 있다.
- 웹에서 볼 수 없는 푸시 경로(앱 시작 때 부르는 `_layout.tsx` 포함)의 실기기 확인은 남아 있다.
- 전달 상태: 커밋 2개, push·MR은 사용자 허락(11/12)에 따라 진행. 머지는 사람이 한다.
