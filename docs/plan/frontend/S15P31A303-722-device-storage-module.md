# S15P31A303-722 — 기기 저장 모듈 하나로 합치기

## 티켓·완료 기준

- 티켓: [S15P31A303-722](https://ssafy.atlassian.net/browse/S15P31A303-722)
- 브랜치: `refactor/S15P31A303-722-device-storage-module` (`origin/develop` 346842c7 기준)
- 완료 기준:
  - [ ] `expo-secure-store`와 `window.localStorage`를 직접 부르는 곳이 공통 저장 모듈 한 쌍(앱용 + `.web.ts`)뿐이다.
  - [ ] 저장 키 문자열은 그대로다. 이미 저장된 값이 그대로 읽힌다.
  - [ ] `src/hooks/`에는 훅만 남는다.
  - [ ] 로컬 웹에서 관심 지역 저장, 최근 검색어, 알림 동의 시트 한 번만 뜨기, 새로고침 뒤 로그인 유지가 그대로 동작한다. 앱(SecureStore)에서 확인하지 못한 것은 결과 문서에 따로 적는다.
  - [ ] `docs/conventions/frontend/state-management.md`의 「기기에 저장하는 값」 줄, `src/api/README.md`·`src/hooks/README.md`의 관련 문장이 실제와 맞다.

## 왜 필요한가

346842c7 기준으로 SecureStore·localStorage를 직접 부르는 저장 모듈이 4쌍(파일 8개)이다. 내용은 거의 같고 위치가 `api`·`hooks`·기능 폴더 2곳에 흩어져 있다. 패키지 구조를 외부에 보여 줄 예정(S15P31A303-588)이라 한 쌍으로 모은다.

| 파일 쌍 | 키 | 쓰는 곳 | 웹에서 localStorage가 막혔을 때 |
| --- | --- | --- | --- |
| `api/tokenStorage.ts`·`.web.ts` | 받는 대로(`auth.refreshToken`, `notification.installation-id.v1`) | `api/authToken.ts`, `features/notification/installationId.ts`(+ 테스트 mock) | 오류를 삼킨다(읽기 `null`, 쓰기·삭제 무시) |
| `hooks/interestRegionStorage.ts`·`.web.ts` | `home.interest-regions.v1` | `hooks/useInterestRegions.ts` | 오류를 던진다 → 「불러올 수 없어요」 안내 |
| `features/notification/consentSheetStorage.ts`·`.web.ts` | `notification.consent-sheet-shown.v1`, 값 `'true'` | `features/notification/hooks/useNotificationConsentSheet.ts` | 오류를 던진다 → 시트를 띄우지 않음 |
| `features/announcements/recentSearchStorage.ts`·`.web.ts` | `announcements.recent-searches.v1`, 값 JSON | `features/announcements/hooks/useRecentSearches.ts` | 오류를 던진다 → 훅이 무시(빈 목록) |

앱(SecureStore)은 네 쌍 모두 실패하면 오류를 던진다. 다른 저장 모듈(`AsyncStorage`·`sessionStorage` 등)은 없다.

## 할 일 — 파일 단위

11/12 사용자가 열린 질문을 1-C, 2-나, 3-다로 정했다. 아래는 그 기준이다.

- `frontend/src/storage/deviceStorage.ts`·`deviceStorage.web.ts`(새 파일, `git mv api/tokenStorage*`): 공통 저장 모듈. 함수 이름 `getStoredValue`·`setStoredValue`·`deleteStoredValue`는 그대로 둔다. 실패하면 앱·웹 모두 오류를 던진다(웹의 `try/catch` 제거, 열린 질문 3). SecureStore 키 제약 주석은 유지한다.
- `frontend/src/storage/README.md`(새 파일): 둘 것(기기 저장 한 쌍), 두지 말 것(키·값 해석, 훅, `features` import), 키 규칙(영문·숫자·`.`·`-`·`_`, 바꾸면 기존 값을 못 읽음).
- `frontend/src/api/authToken.ts`: import를 `@/storage/deviceStorage`로. 웹에서만 저장 실패를 삼키는 지금 동작을 이 파일에 옮긴다(`Platform.OS === 'web'`일 때 읽기 `null`, 쓰기·삭제 무시). 앱 동작은 그대로다.
- `frontend/src/features/notification/installationId.ts`·`installationId.test.ts`: import와 `jest.mock` 경로만 `@/storage/deviceStorage`로.
- `frontend/src/hooks/useInterestRegions.ts`: 키 상수를 이 파일에 두고 공통 모듈을 부른다. `hooks/interestRegionStorage.ts`·`.web.ts` 삭제.
- `frontend/src/features/announcements/hooks/useRecentSearches.ts`: 같은 방식. `features/announcements/recentSearchStorage.ts`·`.web.ts` 삭제. `recentSearches.ts` 첫 줄 주석의 `recentSearchStorage`를 고친다.
- `frontend/src/features/notification/hooks/useNotificationConsentSheet.ts`: 같은 방식. `'true'` 비교·기록도 이 파일에 둔다. `features/notification/consentSheetStorage.ts`·`.web.ts` 삭제.
- `frontend/eslint.config.js`: 공통 폴더 경계(`features` import 금지)의 대상에 `./src/storage`를 더하고 메시지를 맞춘다.
- `frontend/README.md`: 폴더 구조에 `storage/` 한 줄, 「코드 규칙」 import 경계 문장의 공통 폴더 목록에 `storage`를 더한다. 152줄(관심 지역 저장 설명)은 사실과 맞아 그대로 둔다.
- `frontend/src/api/README.md`: `authToken.ts` 줄의 저장 위치를 `storage/deviceStorage.ts`로.
- `frontend/src/hooks/README.md`: 「훅이 읽는 기기 저장 모듈은 그 훅 옆에 둔다」를 지우고 기기 저장은 `src/storage`를 쓴다고 적는다.
- `docs/conventions/frontend/state-management.md`: 「기기에 저장하는 값」 줄을 「공통 저장 모듈(`storage/deviceStorage.ts`)과 키를 가진 모듈·훅」으로, 예를 Refresh 토큰(`api/authToken.ts`)·관심 지역(`hooks/useInterestRegions.ts`)으로.
- `docs/result/frontend/S15P31A303-722-device-storage-module.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 직접 호출이 한 쌍뿐 → `git grep -n -E "expo-secure-store|SecureStore|localStorage" frontend/src`가 `storage/deviceStorage*`와 문서·주석만 보인다.
- 키 그대로 → 지우는 파일과 새 코드의 키 문자열 4개(+ `auth.refreshToken`, `notification.installation-id.v1`)를 diff로 대조한다.
- `src/hooks/`에 훅만 → 파일 목록이 `use*.ts`와 `README.md`뿐이다.
- 자동 검사 → `frontend`에서 `npm ci` 뒤 `npm run lint -- --no-cache`, `npm run typecheck`, `npm run format:check`, `npm test`.
- 경계 규칙 → 임시로 `src/storage`에서 `features`를 import해 lint가 실패하는지 본다(임시 파일은 지우고 `git status`로 확인).
- 로컬 웹(mock 모드, `npx expo start --web`) → 바꾸기 전(develop)에 저장해 둔 값이 바꾼 뒤에도 읽히는지 같은 브라우저에서 본다.
  - 관심 지역: 홈에서 지역을 고르고 새로고침 → 그대로. localStorage에 `home.interest-regions.v1`.
  - 최근 검색어: 검색 → 새로고침 → 목록 유지. 하나 지우기·전체 지우기.
  - 알림 동의 시트: 신청 기록을 처음 등록한 뒤 한 번 뜨고, 다시 등록해도 안 뜬다. 키 값 `'true'`.
  - 로그인 유지: 로그인 → 새로고침 → 로그인 상태 유지, 로그아웃 → 키 삭제.
- 앱(SecureStore) → 이번에는 기기·에뮬레이터 확인을 하지 않을 예정이다. 앱 쪽 코드는 import 경로만 바뀌는지 diff로 확인하고, 실기기 확인은 결과 문서의 남은 것에 적는다(가능하면 확인).

## 하지 않을 것

- 저장 키 이름 변경, 값 형식 변경, 이전 키 옮기기(migration).
- 저장하는 값의 종류를 늘리거나 줄이기, 새 의존성.
- `-719`·`-724`·`-725`·`-729`가 맡은 파일(`src/app`, `features/onboarding` 입력 칸, `MockScenarioSwitcher`, `ScheduleLegend`, `src/components/README.md`, `src/features/README.md`).
- `src/api` → `features` import 정리(S15P31A303-728).

## 열린 질문

11/12 사용자 결정: 1-C(새 폴더 `src/storage`), 2-나(쓰는 쪽에 키·해석), 3-다(토큰만 웹에서 실패 무시). 리팩터링만 하고 동작은 바꾸지 않는다.

1. **공통 저장 모듈의 위치·이름**
   - A. `src/api/tokenStorage.ts` 그대로: 변경이 가장 적다. 이름이 「토큰」이라 관심 지역·검색어 저장이 토큰 저장소를 쓰는 것처럼 읽히고, `api`(백엔드 통신)와 맞지 않는다.
   - B. `src/api/deviceStorage.ts`로 이름만 바꾸기: 이름은 맞지만 위치가 `api`다. `api`에는 아직 import 경계가 없다(-728).
   - **C. 새 폴더 `src/storage/deviceStorage.ts`(추천)**: 역할과 위치가 맞고 외부에 보여 주기 쉽다. 새 최상위 폴더라 README·lint 경계·`frontend/README.md` 폴더 구조를 같이 고친다.
   - (`src/utils`는 README가 순수 함수만 두라고 해서, `src/hooks`는 훅만 두라고 해서 뺐다.)
2. **키와 값 해석을 어디에 둘지**
   - 가. 기능마다 얇은 모듈 한 파일씩 남기기(`.web` 없이 `readConsentSheetShown` 등이 공통 모듈을 부름): 훅은 그대로지만 파일 3개가 남고, `hooks/`에서는 관심 지역 모듈을 다른 곳으로 옮겨야 한다.
   - **나. 쓰는 훅·모듈에 키 상수와 값 해석을 두기(추천)**: 지금 `authToken.ts`·`installationId.ts`가 쓰는 방식과 같다. 파일 6개가 없어진다. JSON 해석은 이미 `utils/region/interestRegions.ts`·`recentSearches.ts`에 있다.
   - 다. 공통 모듈에 키·해석을 모으기: 공통 모듈이 기능을 알게 되어 뺐다.
3. **웹에서 localStorage가 막혔을 때(사생활 보호·사이트 데이터 차단)의 동작**: 지금 토큰 쪽은 오류를 삼키고 나머지 셋은 던진다. 한 쌍으로 모으면 한쪽으로 맞춰야 한다.
   - 가. 공통 모듈이 던지고 끝: 막힌 브라우저에서 로그인 자체가 실패하게 바뀐다(지금은 새로고침 전까지 로그인 유지).
   - 나. 공통 모듈이 삼키기: 관심 지역 「불러올 수 없어요」 안내 대신 전국으로 보이고 저장이 성공한 것처럼 보인다. 동의 시트가 신청 기록을 등록할 때마다 뜰 수 있다.
   - **다. 공통 모듈은 던지고, 토큰만 `authToken.ts`에서 웹일 때 삼키기(추천)**: 지금 동작이 그대로다. `authToken.ts`에 `Platform.OS === 'web'` 분기가 하나 생긴다.
