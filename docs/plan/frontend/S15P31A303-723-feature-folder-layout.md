# S15P31A303-723 — 기능 폴더 안 배치를 README 틀에 맞추기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-723
- 브랜치: `refactor/S15P31A303-723-feature-folder-layout`
- 범위: 전부(11/12 사용자 결정). `multipleApplication` 훅 이동 + `notification` 하위 폴더 + react-query 호출 8곳을 `hooks/`로.
- 완료 기준:
  - [ ] `multipleApplication`의 훅과 컴포넌트가 `hooks/`·`components/` 아래에 있다.
  - [ ] `notification` 최상위 파일을 하위 폴더로 묶는다.
  - [ ] react-query 호출(`useQuery`·`useMutation`)을 `hooks/`로 옮긴다.
  - [ ] 틀에 없는 순수 모듈(`flow.ts`, `wording.ts` 등)을 어디에 두는지 `src/features/README.md`에 적는다.
  - [ ] 화면 동작이 바뀌지 않는다. lint·typecheck·test가 통과한다.

## 왜 필요한가

S15P31A303-588 발표에서 폴더 트리를 보여 준다. `src/features/README.md`의 틀과 실제 배치를 맞추고, 틀에 없는 파일을 두는 기준을 README에 적는다.

## 공통 원칙

- 파일 이동은 `git mv`. `.web.ts` 짝과 테스트를 같이 옮긴다.
- 서버 호출을 훅으로 옮길 때 `queryKey`·`queryFn`·`enabled`·`retry`·`staleTime`·`placeholderData`·낙관적 갱신을 글자 그대로 옮긴다. 훅은 지금 화면이 쓰는 query·mutation 객체를 그대로 돌려줘, 화면의 그 아래 코드는 바꾸지 않는다.
- 화면 상태를 바꾸는 콜백(토스트·시트 닫기·뒤로 가기)은 훅 인자로 받는다.
- 저장 뒤 다시 부를 목록을 고르는 `useQueryClient().invalidateQueries`·`removeQueries`는 화면에 남긴다(README에 기준으로 적는다).
- 기존 훅과 합치지 않는다(같은 데이터를 다른 옵션으로 부르는 곳이 있어 동작이 바뀔 수 있다).

## 할 일 — 파일 단위

### 1. `multipleApplication` (화면 4곳 import 줄만)

- `git mv hooks.ts → hooks/useMultipleApplicationNotices.ts` (훅 2개 그대로)
- `git mv evidence.tsx → hooks/useMultipleApplicationEvidenceSheet.tsx` (시트를 돌려주는 훅. 보조 함수 `getEvidenceSubject`·`openApplicationDetail`도 같이)
- import 수정: `AnnouncementDetailScreen`, `ApplicationDetailScreen`, `ApplicationListScreen`, `HomeScreen`. -727이 먼저 머지되면 그 새 훅도.

### 2. `notification` 하위 폴더

```text
notification/
├── components/ hooks/ screens/      그대로
├── push/                            푸시 수신·기기 등록
│   ├── installationId.ts (+test)
│   ├── notificationRoute.ts (+test) 알림을 눌렀을 때 갈 화면
│   ├── pushNotificationEvents.ts (+.web, +test)
│   ├── registerPushDevice.ts (+.web, +test)
│   └── remotePush.ts
├── permission/                      알림 권한·동의 시트 요청
│   ├── consentSheetRequest.ts
│   ├── notificationPermission.ts (+.web)
│   └── permissionStatus.ts (+test)
├── api.ts                           ← preferencesApi.ts(git mv) + pushDeviceApi.ts 내용을 합침(11/12 결정)
└── labels.ts(+test) mocks.ts queryKeys.ts types.ts   그대로
```

- import 수정: `notification` 안 파일들, `src/app/_layout.tsx`(1줄), `applicationRecord/screens/ApplicationRecordScreen.tsx`(1줄), `jest.mock` 경로가 있으면 같이.

### 3. react-query 호출 8곳 → `hooks/`

| 파일                                                         | 옮길 것                                        | 새 훅                                                                                           |
| ------------------------------------------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `home/screens/HomeScreen.tsx`                                | `useQuery` 3 (A20·A21·B1)                      | `home/hooks/useHomeSections.ts`: `useHomeNoticeCounts`·`useHomeSchedules`·`useHomeApplications` |
| `schedule/screens/ScheduleScreen.tsx`                        | `useQuery` 1 (월 일정, 개발용 실패 포함)       | `schedule/hooks/useMonthSchedules.ts`                                                           |
| `documentCheck/screens/DocumentChecklistScreen.tsx`          | `useQuery` 5 + 저장 `useMutation`(낙관적 갱신) | `documentCheck/hooks/useDocumentChecklist.ts`·`useDocumentCheckSave.ts`                         |
| `documentCheck/screens/DocumentDetailScreen.tsx`             | `useQuery` 4 + 준비 완료 `useMutation`         | `documentCheck/hooks/useDocumentDetail.ts`·`usePrepareDocument.ts`                              |
| `houseLike/screens/WorldCupScreen.tsx`                       | `useQuery` 1 (A14 공고 요약)                   | `announcementDetail/hooks/useNoticeSummary.ts`                                                  |
| `profile/screens/ProfileEditScreen.tsx`                      | 저장 `useMutation` 1                           | `profile/hooks/useSaveProfileSection.ts`                                                        |
| `applicationRecord/components/NoticeSearchStep.tsx`          | `useQuery` 1 (공고 검색)                       | `applicationRecord/hooks/useApplicationNoticeSearch.ts`                                         |
| `statusConfirmation/components/StatusConfirmationPrompt.tsx` | `useQuery` 1 (B18)                             | `statusConfirmation/hooks/useStatusConfirmations.ts`                                            |

- 훅 이름은 [함수 네이밍](../../conventions/frontend/function-naming.md)을 따르고, 구현 중 더 맞는 이름이 있으면 결과 문서에 적는다.

### 4. `src/features/README.md`

기존 구조(트리 → 기능 폴더 표 → 기능 사이 import → 범용 문단)와 분량을 유지하고 짧게 더한다.

- 트리: `hooks/`에 「서버 호출(`useQuery`·`useMutation`)은 여기서만」, 한 파일에 같은 데이터의 훅 여럿 가능. 순수 모듈 줄에 `.web.ts` 짝.
- 「틀에 없는 파일」: 화면을 그리지 않는 모듈(`flow.ts`·`wording.ts`·`sectionScroll.ts` 등)은 기능 폴더 최상위에 역할 이름으로. 한 기능 안에 그런 파일이 한 가지 일로 여럿 모이면 하위 폴더로 묶는다(`notification/push/`·`permission/`). 기능 전체를 감싸는 Provider(`auth/AuthProvider.tsx`)는 최상위.
- 「react-query」: 화면·컴포넌트는 `hooks/`의 훅만 부른다. 저장 뒤 `invalidateQueries`·`removeQueries`로 다시 부를 목록을 고르는 것만 화면에서 한다.

## 검증 — 단계 → 확인 방법

- 옛 경로가 남지 않음 → `git grep`으로 옮긴 파일 이름 검색
- 정적 검사 → `npm run lint -- --no-cache`, `npm run typecheck`, `npm run format:check`, `npm test`
- 로컬 웹(mock 모드)에서 직접 확인:
  - 중복신청: 홈·신청 목록·신청 상세·공고 상세의 안내 줄, 「제한 내용 확인 ›」 근거 시트, 상태 등록 줄 → 신청 상세 이동
  - 홈: 공고 건수·일정(주 넘기기)·내 공고, 당겨서 새로고침
  - 일정 탭: 월 일정, 개발용 불러오기 실패
  - 서류 체크: 목록·진행률·다음 단계 미리 보기, 체크 저장, 개발용 저장 실패 → 되돌림 토스트
  - 서류 상세: 상세·「준비 완료」 저장 뒤 뒤로 가기, 다음 단계 서류 읽기 전용
  - 월드컵: 공고 이름 표시
  - 내 정보 수정: 저장 → 내 정보로 돌아감, 저장 실패 문구
  - 신청 기록 등록: 공고 검색
  - 결과 확인 시트: 홈 진입 때 뜸
  - 알림 설정 화면, 알림 동의 시트
- 웹에서 볼 수 없는 것(푸시 수신·기기 등록·알림 눌러 이동·알림 권한 요청)은 결과 문서에 「확인하지 못함」으로 적는다. 정적 검사와 테스트(`pushNotificationEvents`·`registerPushDevice`·`notificationRoute` 테스트)로만 확인한다.
- push 전 → 최신 `origin/develop` rebase, `git merge-tree`로 -727과 시험 병합

## 하지 않을 것

- 함수 본문·화면 동작 변경, 이름 변경(`announcement` → `notice` 등, S15P31A303-730)
- 기존 훅과 새 훅 합치기, `useAnnouncementDetail`의 A14 호출 정리
- 다른 기능의 최상위 순수 모듈 이동
- `StatusConfirmationPrompt`의 저장 API 직접 호출(`useMutation`이 아닌 `await`)을 훅으로 바꾸기

## 위험

- 휴대폰에서만 도는 푸시 경로(`_layout.tsx`가 앱 시작 때 부름)를 옮긴다. 웹·테스트로만 확인하고, master 반영 전 실기기 확인은 사용자 판단으로 남긴다.
- 다른 팀원이 오늘 같은 화면을 고치면 rebase 충돌. 더 나중에 머지하는 쪽이 푼다.

## 열린 질문

없음. 11/12 결정: 하위 폴더 `push/`·`permission/`, API 두 파일을 `api.ts` 하나로 합침, 월드컵의 A14 요약은 `announcementDetail/hooks/useNoticeSummary.ts`.
