# S15P31A303-718 — 폴더 안내 문서를 실제 구조와 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-718](https://ssafy.atlassian.net/browse/S15P31A303-718)
- 브랜치: `docs/S15P31A303-718-frontend-readme-sync` (`origin/develop` d469cc17 기준)
- 완료 기준:
  - [ ] 티켓의 「고칠 곳」을 모두 고치고, README에 적힌 경로·파일 이름이 실제로 존재한다.
  - [ ] 기능 폴더 표가 `src/features/`의 폴더 17개와 일치한다.
  - [ ] `src/stores/` 처리 방식을 정해 반영한다.
  - [ ] 기능 폴더 이름은 지금 이름으로 적는다(이름 변경은 -730).

## 왜 필요한가

`frontend/README.md`와 `frontend/src/*/README.md`는 패키지 구조를 보는 사람이 가장 먼저 읽는 문서다(-588 발표 자료에도 쓴다). 11/12 점검(커밋 82ec70a1)에서 실제 구조와 다른 곳이 나왔고, d469cc17에서 다시 대조했다.

- 점검 목록은 그대로 맞다. 기능 폴더는 17개, 표에는 14개다.
- 기능 사이 import 중 README 허용 목록 밖은 지금 72건이다(점검 때 68건). 다른 기능의 훅 11건, 기능 폴더 맨 위 순수 모듈 61건이고, 다른 기능의 화면(`screens/`)을 가져오는 곳은 없다.
- 점검 목록에 없던 것:
  - `src/utils/README.md`의 예 `parseDateInput`은 `utils/`가 아니라 `features/onboarding/dates.ts`에 있다.
  - `frontend/README.md` 폴더 구조에 `plugins/`·`public/`·`scripts/`가 없고, `assets/`는 「아이콘·스플래시」라고 적혀 있지만 실제로는 `fonts`·`icons`·`images`·`mock`이다.
  - `src/app/README.md`는 「모든 파일이 라우트」라고 하지만 `+native-intent.tsx`는 화면이 아니다(딥링크 주소 변환).
  - `src/hooks/`에는 훅이 읽는 저장 모듈(`interestRegionStorage.ts`)도 있다.

## 할 일 — 파일 단위

- `frontend/README.md` 「폴더 구조」 절만:
  - `api/` 설명을 `HTTP 클라이언트·로그인 토큰·react-query 설정·mock`으로 바꾼다.
  - `assets/` 설명을 `글꼴·아이콘·이미지`로 바꾸고, `plugins/`(Expo config plugin)·`public/`(웹 정적 파일)·`scripts/`(지역 데이터 생성)를 한 줄씩 더한다.
  - `stores/` 줄을 뺀다.
- `frontend/README.md` 「관련 문서」 절: 상태 관리 안내 링크를 한 줄 더한다.
- `frontend/src/features/README.md`:
  - 폴더 예시에 맨 위 순수 모듈 한 줄을 더한다(`receipt.ts`와 `receipt.test.ts`).
  - 기능 폴더 표에 3줄을 더한다. `commute`(주택에서 내 장소까지 출퇴근 경로·내 장소 등록, `houseLike` 아래), `multipleApplication`(중복신청 안내, `statusConfirmation` 아래), `notification`(알림 동의 시트·푸시 기기 등록·알림 설정, 맨 아래).
  - 「기능 사이 import」의 가져와도 되는 것에 두 가지를 더한다.
    - 그 기능의 데이터를 읽거나 바꾸는 훅. 예: `auth`의 `useAuth`, `notification`의 `useNotificationConsentSheet`.
    - 기능 폴더 맨 위의 순수 모듈(화면을 그리지 않는 계산·변환). 예: `announcements/receipt.ts`, `onboarding/dates.ts`, `evidence/routeParams.ts`.
  - 끼워 쓰는 컴포넌트 예에 `multipleApplication`의 안내 줄, `commute`의 출퇴근 패널을 더한다.
  - 마지막 문단의 「그 기능을 고칠 때 옮긴다」를 「`onboarding/components`의 입력 칸은 -719에서 `components/`로, `receipt.ts`·`dates.ts` 같은 공용 순수 모듈은 -720에서 `utils/`로 옮긴다」로 바꾼다. 건수는 README에 적지 않는다.
- `frontend/src/api/README.md`:
  - 파일 표에 `apiError.ts`(`ApiError` 클래스), `queryClient.ts`(앱 전체 `QueryClient` 하나와 다시 보내기 규칙), `queryState.ts`(`getRequestState`)를 더한다.
  - 함수 이름 예 `getAnnouncement`, `listAnnouncements`를 실제 있는 `getAnnouncementSummary`, `listNotices`로 바꾼다.
- `frontend/src/components/README.md`: 예에서 `Card`를 `TopBar`로 바꾼다.
- `frontend/src/hooks/README.md`: 예를 `useRefetchOnFocus`, `useAppStateFocus`, `useReduceMotion`으로 바꾸고, 둘 것에 훅이 읽는 저장 모듈(`interestRegionStorage.ts`)을 적는다.
- `frontend/src/utils/README.md`: 예를 `formatYearMonth`, `getDayDiff`, `getRegionLabel`로 바꾼다.
- `frontend/src/app/README.md`: 둘 것에 `+native-intent.tsx`를 적는다.
- `frontend/src/theme/README.md`: 색상 규칙 아래에 예외 한 줄을 더한다. 지도 마커(`features/announcementDetail/complexMap.ts`)와 안내 그림(`features/onboarding/components/HouseholdScopeGuide.tsx`)처럼 그 파일에서만 쓰는 그림 색은 파일 안 상수로 둔다.
- `frontend/src/stores/README.md` → `docs/conventions/frontend/state-management.md`: 파일을 옮기고 `src/stores/` 폴더를 지운다(11/12 사용자 결정). 규칙 내용은 그대로 두고 다음만 고친다.
  - 제목과 폴더를 가리키는 문장(「지금 이 폴더에는 코드가 없다」, 「이 폴더에 스토어를 만들지 않는다」).
  - 경로 기준 한 줄(「경로는 `frontend/src/` 기준」).
  - 없는 경로 `features/applications/queryKeys.ts`가 든 문장을 지금 코드대로 고친다(B4 성공 → `features/application/queryKeys.ts`의 `applicationKeys.all`).
- `docs/README.md`: 컨벤션 표에 상태 관리 안내를 한 줄 더한다.
- `frontend/src/api/README.md`: `queryClient.ts` 줄에서 상태 관리 안내로 링크한다.
- `docs/result/frontend/S15P31A303-718-frontend-readme-sync.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 경로·이름 대조 → README 9개에 백틱으로 적힌 경로·파일·함수·컴포넌트 이름을 다시 뽑아 `frontend/`의 실제 파일·export와 대조한다. 없는 이름이 0건이어야 한다.
- 기능 폴더 표 → 표의 폴더 이름과 `ls frontend/src/features`가 17개로 같다.
- 링크 → 바꾼 README의 상대 링크가 열리는지 확인한다.
- 형식 → 바꾼 md 파일만 `prettier --check`로 본다. 이 worktree에는 `node_modules`가 없어 주 체크아웃(`frontend/node_modules`)의 prettier를 쓴다.
- 문서 전용 티켓이라 `npm run lint`·`npm run typecheck`·`npm test`는 생략하고 결과 문서에 이유를 적는다.

## 하지 않을 것

- 코드 변경. 색상 코드를 `theme/`로 옮기는 것도 하지 않는다.
- `frontend/README.md`의 「코드 규칙」 절(-721), 라우트 파일 정리(-725), 로그인 가드(-729).
- 기능 폴더·식별자 이름 변경과 FE 기능 폴더–백엔드 도메인 대응표(-730).
- 입력 칸·순수 함수 옮기기(-719·-720). 옮길 대상이라는 점만 적는다.
- `docs/plan`·`docs/result`에 남아 있는 옛 `src/stores` 언급(11개 파일)은 작업 기록이라 고치지 않는다.

## 열린 질문

1. (결정됨, 11/12) `src/stores/`는 안내를 `docs/conventions/frontend/state-management.md`로 옮기고 폴더를 지운다. 그대로 두는 안과 `api`·`features` README로 나눠 옮기는 안은 택하지 않았다.
2. (결정됨, 11/12) `theme` 색상 예외는 지도 마커·안내 그림만 적는다. 그 밖에 색상 코드를 직접 쓴 4곳은 예외로 넣지 않고, `theme/`로 옮길 후보로 결과 문서에 남긴다(티켓은 만들지 않음): 시트 손잡이 `#D9DEE5`(`onboarding/components/BottomSheet.tsx`, `notification/components/NotificationConsentSheet.tsx`), 최종 확인 목록 테두리 2색(`onboarding/components/ReviewSummary.tsx`), 출퇴근 도보 막대 `#C5CAD1`(`commute/commuteDisplay.ts`).
