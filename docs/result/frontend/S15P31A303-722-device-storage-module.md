# S15P31A303-722 — [FE] 기기 저장 모듈 하나로 합치기

## 1. 머리말

- 티켓: [S15P31A303-722](https://ssafy.atlassian.net/browse/S15P31A303-722)
- 브랜치: `refactor/S15P31A303-722-device-storage-module`
- 계획서: [S15P31A303-722-device-storage-module.md](../../plan/frontend/S15P31A303-722-device-storage-module.md)
- 한 줄 요약: 4쌍(파일 8개)이던 기기 저장 모듈을 `src/storage/deviceStorage.ts`·`.web.ts` 한 쌍으로 합쳤다. 키와 값 해석은 쓰는 쪽이 갖고, 동작과 저장 키는 그대로다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/storage/deviceStorage.ts`·`.web.ts` | 새 공통 저장 모듈. `api/tokenStorage.ts`·`.web.ts`를 옮긴 것이다. 함수 이름(`getStoredValue`·`setStoredValue`·`deleteStoredValue`)은 그대로다 |
| `frontend/src/storage/README.md` | 새 폴더 안내(둘 것, 두지 말 것, 키 규칙, 실패 처리) |
| `frontend/src/api/tokenStorage.ts`·`.web.ts` | 삭제(위로 옮김) |
| `frontend/src/hooks/interestRegionStorage.ts`·`.web.ts` | 삭제. 키는 `hooks/useInterestRegions.ts`로 |
| `frontend/src/features/announcements/recentSearchStorage.ts`·`.web.ts` | 삭제. 키는 `features/announcements/hooks/useRecentSearches.ts`로 |
| `frontend/src/features/notification/consentSheetStorage.ts`·`.web.ts` | 삭제. 키와 `'true'` 비교는 `features/notification/hooks/useNotificationConsentSheet.ts`로 |
| `frontend/src/api/authToken.ts` | 공통 모듈 사용. 웹에서만 저장 실패를 무시하는 처리를 이 파일로 옮김 |
| `frontend/src/features/notification/installationId.ts`·`.test.ts` | import·`jest.mock` 경로만 바꿈 |
| `frontend/src/features/announcements/recentSearches.ts` | 첫 줄 주석의 옛 파일 이름 |
| `frontend/eslint.config.js` | 공통 폴더 경계(`features` import 금지)에 `./src/storage` 추가 |
| `frontend/README.md` | 폴더 구조에 `storage/`, 「코드 규칙」 import 경계 문장에 `storage` |
| `frontend/src/api/README.md`, `frontend/src/hooks/README.md` | 저장 위치 문장을 실제에 맞춤 |
| `docs/conventions/frontend/state-management.md` | 「기기에 저장하는 값」 줄. Prettier가 표 열 너비를 다시 맞춰 다른 줄도 공백만 바뀌었다 |

`expo-secure-store`와 `window.localStorage`를 직접 부르는 곳은 이제 `src/storage/deviceStorage.ts`·`.web.ts`뿐이다. 이 저장 용도 밖에서 직접 부르는 곳은 없었다. `src/hooks/`에는 `use*.ts`와 `README.md`만 남았다.

## 3. 코드

- **공통 모듈은 실패하면 오류를 던진다(결정 3-다).** 전에는 웹 토큰 저장(`tokenStorage.web.ts`)만 `try/catch`로 실패를 삼켰고, 나머지 셋과 앱(SecureStore)은 모두 오류를 던졌다. 공통 모듈은 다수 쪽에 맞췄다. 웹 토큰의 「막혀도 메모리 토큰으로 동작」은 `api/authToken.ts`의 `ignoreWebStorageError`로 옮겼다. `Platform.OS === 'web'`일 때만 읽기는 `null`, 쓰기·삭제는 무시한다. 앱 쪽은 전과 같이 오류가 그대로 올라간다.
- **키와 값 해석은 쓰는 쪽에 둔다(결정 2-나).** `authToken.ts`·`installationId.ts`가 이미 이렇게 쓰고 있어 방식을 하나로 맞췄다. 키 문자열 5개(`auth.refreshToken`, `notification.installation-id.v1`, `home.interest-regions.v1`, `announcements.recent-searches.v1`, `notification.consent-sheet-shown.v1`)는 바꾸지 않았다. 동의 시트는 전처럼 `'true'`를 쓰고 `=== 'true'`로 읽는다.
- **`installationId.ts`의 웹 동작:** 전에는 토큰과 같은 모듈이라 웹에서 실패를 삼켰지만, 이제는 공통 모듈을 그대로 써서 오류를 던진다. 이 함수는 `registerPushDevice`가 웹이면 먼저 돌아간 뒤에만 불리므로(`Platform.OS`가 `android`·`ios`가 아니면 `false`) 웹에서는 호출되지 않는다. 그래서 실제 동작은 같다.
- **폴더 위치(결정 1-C):** `src/utils`(순수 함수만), `src/hooks`(훅만), `src/api`(백엔드 통신) 모두 역할이 맞지 않아 `src/storage`를 새로 만들었다. 공통 폴더이므로 `features`를 import하지 못하게 lint 경계에 넣었다.

## 4. 검증 결과

`origin/develop` 346842c7 기준 작업 트리에서 `frontend/`의 `npm ci` 뒤 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint -- --no-cache` | 성공(오류·경고 0) |
| `npm run typecheck` | 성공 |
| `npm run format:check` | 처음에는 `installationId.test.ts` 한 곳 실패(`jest.mock` 줄이 길어짐). `prettier --write` 뒤 성공 |
| `npm test` | 76개 스위트, 896개 테스트 통과 |
| `src/storage/tmpBoundaryCheck.ts`에 `@/features/...`(별칭)·`../features/...`(상대, `import type`) import 후 `npx eslint --no-cache` | 2건 모두 `import/no-restricted-paths` 오류. 임시 파일은 지웠고 `git status`에 남지 않았다 |
| `grep -rn -E "expo-secure-store\|SecureStore\.\|localStorage" src` | `storage/deviceStorage*`와 `authToken.ts`의 주석 한 줄뿐 |
| 옛 이름 grep(`tokenStorage`, `interestRegionStorage`, `readConsentSheetShown` 등) | `src`·`docs/conventions`에 0건 |

**로컬 웹(mock 모드, `expo start --web --port 8097`, 앱 내장 브라우저):** 같은 주소(같은 localStorage)에서 **바꾸기 전 코드로 값을 저장**한 뒤 코드를 바꾸고 다시 읽었다. 새로고침 뒤 번들에 `src/storage/deviceStorage.web.ts`가 있고 옛 모듈은 없는 것을 확인했다.

| 확인 | 결과 |
| --- | --- |
| 로그인 유지 | 옛 코드로 로그인(`auth.refreshToken`) → 새 코드로 새로고침 → 로그인 상태로 홈 진입. 로그아웃하면 키가 지워지고 `/start`로 |
| 관심 지역 | 옛 코드로 저장한 `v1\|11680`(서울 강남구)을 새 코드가 읽어 시트에 선택된 상태로 보임. 마포구를 더해 `v1\|11680,11440`으로 저장, 새로고침 뒤 유지 |
| 최근 검색어 | 옛 코드로 저장한 `["청년","행복주택"]`이 목록에 보임. 하나 지우기·새 검색어 추가·새로고침 뒤 유지·전체 삭제(`[]`) 모두 저장값에 반영 |
| 알림 동의 시트 | 키가 없을 때 신청 기록을 처음 등록하면 시트가 뜨고 `notification.consent-sheet-shown.v1 = 'true'`. 「나중에」로 닫은 뒤 다시 등록하면 뜨지 않음 |
| 저장이 막힌 브라우저(결정 3-다) | 페이지에서 `Storage.prototype`의 읽기·쓰기·삭제가 `SecurityError`를 던지게 바꾼 뒤 로그인 → 로그인됨(메모리 토큰), 홈에 「저장된 관심 지역을 불러올 수 없어요」 안내. 새로고침하면 로그아웃 상태. 바꾸기 전과 같은 동작이다 |

- 생략·실행 불가 항목과 이유: 앱(SecureStore)은 기기·에뮬레이터에서 확인하지 않았다. 앱 쪽은 SecureStore 호출 코드가 옮겨졌을 뿐 내용이 같고(`deviceStorage.ts` = 옛 `tokenStorage.ts` + 주석), 키 문자열도 diff로 대조했다.
- 최신 기준 브랜치 반영 여부: 검사는 346842c7 기준이다. 그 뒤 `origin/develop`이 1a96c341로 올라갔지만 바뀐 파일은 AI 파트(-545)뿐이라 이 작업과 겹치지 않는다. 커밋 뒤 rebase하고 필요한 검사를 다시 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「앱과 웹에서 … 그대로 동작한다」 중 **앱(SecureStore) 실기기 확인**이 남았다. 웹은 위 표대로 확인했다.
- 남은 작업·위험:
  - 앱 확인 방법: 이 브랜치를 Expo Go(또는 preview APK)로 띄우기 전에 develop 빌드로 로그인·관심 지역·최근 검색어를 저장해 두고, 이 브랜치로 바꿔 그대로 읽히는지 본다. 네이티브 모듈 변경이 없어 새 APK는 필요 없다.
  - 진행 중인 다른 티켓이 `@/api/tokenStorage`, `hooks/interestRegionStorage`, `consentSheetStorage`, `recentSearchStorage`를 새로 import하면 이 브랜치가 머지된 뒤 경로가 깨진다. 11/12 기준 같은 묶음의 -719·-724·-725·-729 브랜치와 작업 트리는 이 작업의 파일을 고치지 않고 옛 모듈을 새로 import하지도 않는다(diff로 확인).
- 전달 상태: 미커밋·미push·MR 없음.
