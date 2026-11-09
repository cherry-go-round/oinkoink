# S15P31A303-609 — [FE][COM·FUT] 카카오톡 앱 로그인(네이티브 SDK) 연동

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-609
- 브랜치: `feat/S15P31A303-609-kakao-app-login` (origin/develop `5ed70c8c`에서 분리)
- 계획서: [S15P31A303-609-kakao-app-login.md](../../plan/frontend/S15P31A303-609-kakao-app-login.md)
- 한 줄 요약: 앱(APK·개발 빌드)의 카카오 로그인을 카카오 SDK로 바꿨다. 카카오톡이 있으면 카카오톡, 없거나 실패하면 카카오계정으로 로그인하고, 받은 액세스 토큰을 BE -575의 `/auth/kakao/token-login`으로 보낸다. 웹·Expo Go·mock 모드는 지금 방식 그대로다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `frontend/package.json`, `package-lock.json` | `@react-native-kakao/core`·`@react-native-kakao/user` `^3.2.0`, `expo-build-properties` `~57.0.23` (`npx expo install`) |
| `frontend/app.json` | `@react-native-kakao/core` 플러그인(`nativeAppKey`, `android.authCodeHandlerActivity`), `expo-build-properties`(카카오 Maven 저장소), `extra.kakaoNativeAppKey` |
| `src/features/auth/kakaoAuthorization.ts` | `requestKakaoCredential`: 환경에 따라 SDK 액세스 토큰 또는 인가 코드를 `KakaoCredential`로 돌려준다. 기존 `requestKakaoAuthorizationCode`는 웹·Expo Go 전용 내부 함수가 됐다 |
| `src/features/auth/kakaoLoginError.ts`(새), `.test.ts`(새) | SDK 오류가 사용자의 취소인지 판별 |
| `src/features/auth/AuthProvider.tsx` | `loginWithKakao(credential)`가 종류에 따라 `/auth/kakao/login` 또는 `/auth/kakao/token-login`을 부른다. 결과 처리는 그대로 |
| `src/features/auth/api.ts`, `types.ts` | `loginWithKakaoAccessToken`, `KakaoTokenLoginRequest` |
| `src/features/auth/screens/StartScreen.tsx`, `SignupScreen.tsx` | 호출 함수 이름과 넘기는 값만 바뀜. 분기 그대로 |
| `frontend/README.md` | Expo Go·development build 표, 카카오 로그인 절(네이티브 앱 키·키 해시) |

## 3. 코드

### 라이브러리

`@react-native-kakao/*` 3.2.0을 골랐다(계획서 표, 사용자 결정). npm `latest` 3.2.0(2026-11-04), peer `react-native >=0.76`·`expo >=52`, New Architecture 전용, 예제가 Expo SDK 57이다. 설치 후 Android 소스로 동작을 확인했다(`RNCKakaoUserModule.kt`).

- `login()`은 카카오톡 로그인이 가능하면 카카오톡을 먼저 쓴다. 카카오톡이 취소가 아닌 이유로 실패하면 카카오계정 로그인으로 넘어간다. 카카오톡이 없으면 바로 카카오계정 로그인이다.
- 실패는 카카오 Android SDK 오류 원인 이름이 코드로 온다(`RNCKakaoUtil.kt`의 `reject(e.reason.name, …)`). 취소는 `Cancelled`(화면 닫음), 동의 거부는 `AccessDenied`다.

### 환경별 로그인

| 환경 | 판단 | 결과 |
| --- | --- | --- |
| mock 모드 | `isMockApi` | 목 시나리오 이름을 인가 코드로(그대로) |
| APK·개발 빌드 | `Platform.OS !== 'web'`이고 Expo Go가 아님 | SDK 액세스 토큰 → `/auth/kakao/token-login` |
| 웹·Expo Go | 그 밖 | 인가 코드 → `/auth/kakao/login`(그대로) |

- **SDK를 쓸 때만 불러온다.** SDK 모듈은 불러오는 순간 `TurboModuleRegistry.getEnforcing`으로 네이티브 모듈을 찾는다. Expo Go에는 이 모듈이 없어 맨 위에서 import하면 시작 화면부터 깨진다. 그래서 `await import(...)`로 로그인 때 불러오고, Expo Go(`ExecutionEnvironment.StoreClient`)는 브라우저 로그인으로 둔다. 팀이 Expo Go로 화면을 보는 흐름을 지키기 위해서다.
- **SDK 초기화**는 첫 로그인 때 한 번 한다(`kakaoSdkInitialization` Promise). 실패하면 비워서 다음 로그인 때 다시 시도한다. 앱 시작 경로(루트 레이아웃)는 건드리지 않았다.
- **카카오 액세스 토큰**은 서버로 보내기만 하고 저장하지 않는다.
- **취소**(`Cancelled`·`AccessDenied`)는 `null`로 돌려 지금 웹 로그인 취소처럼 안내 없이 끝난다. 그 밖의 SDK 오류는 화면의 기본 문구("로그인하지 못했어요…")가 된다. BE 401·503 문구는 기존 `errorMessages.ts` 그대로다.
- **콜백 페이지의 앱 복귀(`getAppReturnUrlFromState`, `isAllowedAppReturnUrl`, `+native-intent.tsx`)는 남겼다.** 이 변경 전에 설치한 APK는 계속 Custom Tab → 배포 웹 콜백 → `eodisalka://`로 로그인한다. `runtimeVersion`이 `fingerprint`라 새 네이티브 모듈이 들어간 이 코드는 예전 APK에 OTA로 가지 않는다.

### 네이티브 앱 키

- 카카오 콘솔의 네이티브 앱 키를 `app.json` 두 곳에 같은 값으로 둔다(사용자 결정 ①). 플러그인 `nativeAppKey`는 Android 매니페스트의 카카오 복귀 스킴(`kakao{키}`)과 메타데이터가 되고, `extra.kakaoNativeAppKey`는 JS의 `initializeKakaoSDK`가 `expo-constants`로 읽는다.
- 네이티브 앱 키는 APK에 그대로 들어가는 공개 값이다. 카카오는 이 키를 쓰는 앱을 패키지명·키 해시로 제한한다. 서버의 REST API 키·보안 키와 다르다.
- 값은 사용자가 콘솔에서 확인해 넣었다.

### 가독성 검토

- 화면 두 곳은 "결과를 받는다 → 없으면 끝 → 로그인"이라는 기존 3단 흐름을 그대로 유지하고, 결과가 인가 코드인지 토큰인지는 `KakaoCredential` 한 타입에 담았다. 화면이 환경 분기를 알 필요가 없다.
- 취소 판별은 네이티브 모듈 없이 테스트하려고 별도 파일로 뺐다(README: 순수 함수만 테스트).
- 한계: `kakaoAuthorization.ts`라는 파일 이름은 이제 SDK 토큰 로그인도 담는다. 파일을 옮기면 import 경로가 넓게 바뀌어 머리 주석으로 설명만 고쳤다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 통과(exit 0) |
| `npm run typecheck` | 통과(exit 0) |
| `npm run format:check` | 통과 |
| `npm test` | 44개 파일, 593개 통과. 새 `kakaoLoginError.test.ts` 3개 포함 |
| `npx expo config --type prebuild` | 통과(exit 0). 키 자리 `NATIVE_APP_KEY_HERE`가 0개 남음 |
| `CI=1 npx expo prebuild --platform android --no-install`(확인 후 `android/` 삭제) | `AndroidManifest.xml`에 `com.kakao.sdk.auth.AuthCodeHandlerActivity`와 `android:scheme="kakao{네이티브 앱 키}"`·`host="oauth"`, `gradle.properties`에 카카오 Maven 저장소가 들어감. prebuild가 `package.json`의 `android` 스크립트를 `expo run:android`로 바꿔 원래 값으로 되돌렸다 |

- 생략·실행 불가 항목과 이유
  - **실기기 확인(카카오톡 설치·미설치, 취소)**: 하지 않았다. EAS `preview` 빌드와 카카오 콘솔 키 해시 등록이 먼저 필요하다. 빌드는 승인을 받고 돌린다.
  - **웹 로그인 화면 확인**: 웹 로그인 코드 경로(`requestKakaoAuthorizationCode`)는 내용이 바뀌지 않았고 타입·테스트만 통과했다. 브라우저로 직접 확인하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`이 `d4818341`로 바뀌었다. 바뀐 frontend 파일은 일정 탭·공통 컴포넌트 등이고 이 작업이 고친 파일(`package*.json`, `app.json`, `README.md`, `src/features/auth`, `src/api`)과 겹치지 않는다. 커밋 뒤 MR 전에 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - **키 해시 등록**: 카카오 콘솔 → 플랫폼 → Android에 패키지명 `kr.oinkoink.app`과 EAS `preview` 서명 키의 키 해시를 등록해야 한다. 등록 전에는 SDK 로그인이 카카오에서 거부된다. 어느 서명 키인지(EAS `preview` 키스토어 SHA-1)를 등록 뒤 여기에 적는다.
  - **실기기 확인**: 카카오톡 설치·미설치·취소 세 경우를 `preview` APK로 확인해야 한다.
- 남은 작업·위험
  - 새 APK를 다시 설치해야 반영된다(네이티브 모듈 추가, OTA 불가). 예전 APK는 지금처럼 웹 로그인으로 계속 동작한다.
  - Play 스토어에 올리면 Play 앱 서명 키의 키 해시도 따로 등록해야 한다(계획서 열린 질문 3).
  - `development` 프로필 APK를 쓰려면 그 서명 키 해시도 필요하다(지금은 `preview`만).
- 전달 상태: 커밋·push·MR 전.
