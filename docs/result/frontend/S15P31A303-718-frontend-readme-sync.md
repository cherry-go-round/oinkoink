# S15P31A303-718 — 폴더 안내 문서를 실제 구조와 맞추기

## 1. 머리말

- 티켓: [S15P31A303-718](https://ssafy.atlassian.net/browse/S15P31A303-718)
- 브랜치: `docs/S15P31A303-718-frontend-readme-sync` (`origin/develop` d469cc17에서 만들고 7eeeb1e2로 rebase)
- 계획서: [S15P31A303-718-frontend-readme-sync.md](../../plan/frontend/S15P31A303-718-frontend-readme-sync.md)
- 한 줄 요약: `frontend/README.md`와 `frontend/src/` 폴더 README 7개를 실제 폴더·파일·함수 이름에 맞추고, 코드가 없던 `src/stores/`의 안내를 `docs/conventions/frontend/state-management.md`로 옮겼다.

## 2. 구조

- 옮김: `frontend/src/stores/README.md` → `docs/conventions/frontend/state-management.md`. `frontend/src/stores/` 폴더는 없어졌다.
- 고침: `frontend/README.md`(「폴더 구조」·「관련 문서」), `frontend/src/{app,components,features,api,hooks,utils,theme}/README.md`, `docs/README.md`(컨벤션 표 한 줄).
- 코드 변경은 없다.

## 3. 코드

문서 전용 작업이다. 11/12 점검(커밋 82ec70a1) 목록을 d469cc17에서 다시 대조한 뒤 고쳤다.

- `src/features/README.md`
  - 기능 폴더 표에 `multipleApplication`·`commute`·`notification`을 더해 17개로 맞췄다.
  - 「기능 사이 import」에 실제로 쓰고 있는 두 가지를 더했다: 다른 기능의 훅, 기능 폴더 맨 위의 순수 모듈. d469cc17에서 세면 허용 목록 밖 import가 72건(훅 11건, 맨 위 순수 모듈 61건)이었고, 다른 기능의 화면(`screens/`)을 가져오는 곳은 없었다. 건수는 바뀌는 값이라 README에 적지 않았다.
  - 「그 기능을 고칠 때 옮긴다」를 -719(입력 칸 → `components/`)·-720(`receipt.ts`·`dates.ts` → `utils/`)으로 바꿨다. `evidence/routeParams.ts`는 -720에서 옮길지 판단하기로 돼 있어 예로만 적었다.
  - 폴더 예시에 맨 위 순수 모듈(`receipt.ts`) 한 줄을 더했다.
- `src/api/README.md`: 파일 표에 `apiError.ts`·`queryClient.ts`·`queryState.ts`를 더했다. 함수 이름 예는 실제 있는 `getAnnouncementSummary`·`listNotices`로 바꿨다. 표는 Prettier가 칸 너비를 다시 맞춰 모든 줄이 바뀐 것으로 보인다(내용이 바뀐 줄은 새 3줄뿐).
- `frontend/README.md` 「폴더 구조」: `api/` 설명에서 없는 「OpenAPI 타입」을 빼고, `stores/` 줄을 뺐다. `assets/` 설명을 실제 내용으로 바꾸고 `plugins/`·`public/`·`scripts/`를 더했다. 「코드 규칙」 절은 -721 범위라 건드리지 않았다.
- 예시 이름: `Card` → `TopBar`(components), `useDebounce`·`useKeyboardHeight`·`useAppState` → `useRefetchOnFocus`·`useAppStateFocus`·`useReduceMotion`(hooks), `formatPrice`·`parseDateInput`·`calculateDistance` → `formatYearMonth`·`getDayDiff`·`getRegionLabel`(utils). `parseDateInput`은 실제로 있지만 `features/onboarding/dates.ts`에 있어 `utils` 예에서 뺐다.
- `src/app/README.md`: 화면이 아닌 `+native-intent.tsx`를 둘 것에 적었다. `src/hooks/README.md`: 훅이 읽는 저장 모듈(`interestRegionStorage.ts`)을 적었다.
- `src/theme/README.md`: 색상 규칙의 예외를 지도 마커(`complexMap.ts`)·안내 그림(`HouseholdScopeGuide.tsx`)으로만 적었다(11/12 사용자 결정: 좁게 적기).
- `src/stores/` 처리(11/12 사용자 결정): 안내를 `docs/conventions/frontend/state-management.md`로 옮기고 폴더를 지웠다. 규칙 내용은 그대로 두고 세 군데만 고쳤다.
  - 제목과 폴더를 가리키던 문장 두 곳, 경로 기준(`frontend/src/`) 한 줄.
  - 없는 경로 `features/applications/queryKeys.ts`가 든 B4 예시를 지금 코드대로 고쳤다. `useApplicationStatusEditor`는 `applicationKeys.all`과 `documentCheckKeys.all`을 무효화하고, 홈(`homeKeys.applications()`)은 직접 무효화하지 않는다(홈은 탭 복귀 때 다시 부른다).
  - `frontend/README.md` 「관련 문서」, `src/api/README.md`의 `queryClient.ts` 줄, `docs/README.md` 컨벤션 표에서 새 위치로 링크했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| README 8개와 옮긴 문서에 백틱으로 적힌 경로·이름, 상대 링크를 스크립트로 뽑아 `frontend/`의 실제 파일·코드와 대조(181개) | 없는 것 11개가 나왔고 모두 확인함. 환경 변수·CI 변수(`ANDROID_HOME`, `EXPO_TOKEN`), 쓰지 말라고 적은 이름(`versionCode`, `src/stores/`), 접두사(`use`, `can`), 폴더 없이 적은 실제 파일(`receipt.test.ts`, `index.tsx`, `./config`, `screens/`), git에 없는 로컬 파일(`frontend/.env`). 고칠 것 없음 |
| 스크립트가 건너뛴 명령·설정 값(`fe-check`, `fe-ota-update`, `appVersionSource`, `runtimeVersion` 정책, `npm` 스크립트 이름, 버전 표 등) | `.gitlab-ci.yml`·`eas.json`·`app.json`·`package.json`과 직접 대조. 어긋남 없음 |
| 기능 폴더 표의 이름과 `ls frontend/src/features` 비교(`diff`) | 17개로 같음 |
| `prettier --check`(3.9.10)로 `frontend/` 아래 바꾼 README 8개 검사 | 통과. worktree에 `node_modules`가 없어 주 체크아웃의 prettier를 썼다(`package.json`의 `^3.9.10`과 같은 버전) |

- 생략·실행 불가 항목과 이유: 문서 전용 티켓이라 `npm run lint`·`npm run typecheck`·`npm test`는 실행하지 않았다. `npm run format:check` 전체 실행 대신 바꾼 파일만 검사했다. `docs/` 아래 문서는 Prettier 검사 대상이 아니다.
- 최신 기준 브랜치 반영 여부: README 커밋 뒤 `origin/develop` 7eeeb1e2(작업 시작 뒤 11커밋 앞섬)로 rebase했다. 충돌은 없었다. 그 사이 `frontend/`에서 추가·삭제된 파일(`hooks/useBottomNavigationInset.ts` 추가, 아이콘 SVG 2개 삭제)은 README에 적힌 이름과 겹치지 않는다. rebase 뒤 위 세 가지(경로·이름 대조, 기능 폴더 표, `prettier --check`)를 다시 실행했고 결과가 같았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - 색상 코드를 직접 쓴 곳이 예외 밖에 4곳 남아 있다. `theme/`로 옮길 후보이고 티켓은 만들지 않았다: 시트 손잡이 `#D9DEE5`(`onboarding/components/BottomSheet.tsx`, `notification/components/NotificationConsentSheet.tsx`), 최종 확인 목록 테두리 2색(`onboarding/components/ReviewSummary.tsx`), 출퇴근 도보 막대 `#C5CAD1`(`commute/commuteDisplay.ts`). `BottomSheet.tsx`는 -719의 옮길 후보다.
  - 「기능 사이 import」에 훅과 맨 위 순수 모듈을 허용한다고 적었다. -721의 ESLint 경계 규칙이 이보다 좁으면 둘 중 하나를 맞춰야 한다. -721 세션의 결정은 확인하지 못했다.
  - `docs/plan`·`docs/result`의 옛 문서 11개에 `src/stores` 언급이 남아 있다. 작업 기록이라 고치지 않았다.
  - `frontend/README.md`는 -721도 고친다(「코드 규칙」 절). 고친 절이 달라 충돌은 예상하지 않지만 나중에 머지하는 쪽에서 확인한다.
- 전달 상태: 커밋함(README 변경, 계획서·결과 문서 두 커밋). push는 사용자 승인을 받았고, MR은 사용자가 만든다. 머지 전.
