# S15P31A303-609 — [FE][COM·FUT] 카카오톡 앱 로그인(네이티브 SDK) 연동

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-609
- 브랜치: `feat/S15P31A303-609-kakao-app-login` (origin/develop `5ed70c8c`, -575 머지 포함, worktree `.claude/worktrees/S15P31A303-609`)
- 크기: 큼. 네이티브 의존성·Expo 설정·빌드가 바뀌고 새 APK 배포가 필요하다
- 완료 기준:
  - [ ] 카카오 로그인 SDK 의존성과 Expo config plugin을 추가한다. 라이브러리 선택 이유를 기록한다
  - [ ] 앱(Android)에서 카카오톡이 설치돼 있으면 카카오톡으로, 없으면 카카오계정으로 로그인한다
  - [ ] SDK 액세스 토큰으로 -575 API를 호출하고, 응답에 따라 기존 가입·로그인·온보딩 분기를 그대로 따른다
  - [ ] 사용자가 로그인을 취소하거나 실패하면 기존 오류 안내 규칙을 따른다
  - [ ] 웹 로그인(인가 코드 + 콜백 페이지)이 그대로 동작한다
  - [ ] 카카오 개발자 콘솔에 Android 플랫폼(패키지명 `kr.oinkoink.app`)과 키 해시를 등록한다. 등록한 키 해시가 어느 서명 키의 것인지 기록한다
  - [ ] 개발 빌드(실기기)에서 카카오톡 설치·미설치 두 경우를 확인한다. lint·typecheck·test를 통과한다
- 관련: BE -575(`POST /api/auth/kakao/token-login`, 머지됨), -166, -467

## 왜 필요한가

앱의 카카오 로그인은 `kakaoAuthorization.ts`가 Custom Tab으로 카카오계정 웹 화면을 연다. 사용자는 카카오톡에 이미 로그인돼 있어도 아이디·비밀번호를 다시 넣어야 한다. 네이티브 SDK를 쓰면 카카오톡 앱에서 동의 한 번으로 로그인한다. SDK는 인가 코드 대신 액세스 토큰을 주므로, -575의 새 API로 보낸다.

## 설계

### 라이브러리 — `@react-native-kakao/core` + `@react-native-kakao/user` 3.2.0 (제안)

| | `@react-native-kakao/*` 3.2.0 | `@react-native-seoul/kakao-login` 6.0.4 |
| --- | --- | --- |
| npm latest·갱신 | 3.2.0, 2026-11-04 | 6.0.4, 2026-08-05 |
| 지원 범위(peer) | `react-native >=0.76`, `expo >=52` | RN 0.61+만 명시 |
| New Architecture | 3.0.0부터 New Architecture 전용 | 문서에 언급 없음(확인 못 함) |
| Expo SDK 57 | 예제 앱이 Expo SDK 57 | 명시 없음. README 예시 SDK 버전이 오래됨 |
| Expo config plugin | 있음(`nativeAppKey`, `android.authCodeHandlerActivity`) | 있음(`kakaoAppKey`) |
| 로그인 결과 | `login()` → `accessToken`·`refreshToken`·`idToken?` 타입 문서화 | 필드 이름 문서에서 확인 못 함 |
| 카카오톡 → 계정 대체 | 기본이 카카오톡 우선, 실패 시 계정 로그인(3.0.0 #119) | `login()`이 카카오톡 우선, 실패 시 웹 |

우리 앱은 Expo SDK 57·RN 0.86·New Architecture다. 지원 범위가 명시되고 Expo 57에서 도는 예제가 있는 `@react-native-kakao/*`를 쓴다. 출처: 각 GitHub README·Releases, rnkakao.mjstudio.net 문서, `npm view`(2026-11-09 조회).

### 로그인 흐름

| 환경 | 지금 | 바꾼 뒤 |
| --- | --- | --- |
| 앱(Android, 실 API) | Custom Tab → 인가 코드 → `/auth/kakao/login` | SDK `login()` → 액세스 토큰 → `/auth/kakao/token-login` |
| 웹 | 팝업 → 인가 코드 → `/auth/kakao/login` | 그대로 |
| mock 모드 | 목 시나리오 이름을 인가 코드로 | 그대로(SDK를 부르지 않는다) |

- `kakaoAuthorization.ts`가 환경에 따라 인가 코드 또는 액세스 토큰을 돌려준다(`{ type: 'authorizationCode' | 'accessToken', value }` 형태, 이름은 네이밍 문서에 맞춘다). 취소면 `null`로 지금과 같다.
- `AuthProvider.loginWithKakao`가 이 값을 받아 맞는 API를 부른다. 결과 처리(`SIGNUP_REQUIRED`면 가입용 토큰 보관, 아니면 `completeLogin`)는 지금 코드를 그대로 쓴다. 그래서 `StartScreen`·`SignupScreen`의 분기는 바뀌지 않는다.
- SDK가 준 카카오 액세스 토큰은 서버로 보내기만 하고 기기에 저장하지 않는다. 우리 서비스 토큰은 지금처럼 BE가 발급한다.
- 앱 SDK 초기화(`initializeKakaoSDK`)는 앱 시작 때 한 번 한다(루트 레이아웃 또는 로그인 직전, 구현 때 정한다).

### 취소·오류

- 사용자가 카카오톡·계정 화면에서 취소 → SDK 오류 중 취소 코드면 `null`(아무 안내 없이 버튼만 다시 누를 수 있게). 실제 오류 코드 이름은 SDK 타입·문서로 확인한다.
- BE 401 `KAKAO_LOGIN_FAILED`·503은 기존 `errorMessages.ts` 문구를 그대로 쓴다.
- 그 밖의 SDK 오류(초기화 실패, 키 해시 불일치 등)는 기존 기본 문구 "로그인하지 못했어요…"로 둔다.

### 앱 키와 설정

- 카카오 **네이티브 앱 키**를 `app.json` 플러그인 설정(`nativeAppKey`)과 JS 초기화에 쓴다. 네이티브 앱 키는 APK 안에 그대로 들어가는 공개 값이라 비밀값이 아니다(서버의 REST API 키·보안 키와 다르다). 저장 위치는 열린 질문 2.
- 카카오 Maven 저장소를 `expo-build-properties`의 `android.extraMavenRepos`로 추가한다(SDK 문서의 Expo 설치 방법).

### 키 해시(카카오 콘솔)

1. EAS가 관리하는 Android 서명 키의 SHA-1을 `eas credentials`(Android → 해당 빌드 프로필 → Keystore)에서 확인한다.
2. SHA-1을 키 해시(base64)로 바꾼다. 바꾸는 명령은 결과 문서에 적는다.
3. 카카오 콘솔 → 앱 → 플랫폼 → Android에 패키지명 `kr.oinkoink.app`과 키 해시를 등록한다(콘솔 권한자가 한다).
4. Play 스토어 배포(앱 서명)를 하게 되면 Play의 앱 서명 키 해시도 따로 등록해야 한다. 지금은 내부 배포 APK라 범위 밖(열린 질문 3).

## 할 일 — 파일 단위

- `frontend/package.json`, `package-lock.json`: `npx expo install @react-native-kakao/core @react-native-kakao/user expo-build-properties`
- `frontend/app.json`: 플러그인 `@react-native-kakao/core`(`nativeAppKey`, `android.authCodeHandlerActivity: true`), `expo-build-properties`(`android.extraMavenRepos`)
- `frontend/src/features/auth/kakaoAuthorization.ts`: 앱이면 SDK 로그인으로 액세스 토큰을, 웹은 지금 방식으로 인가 코드를 돌려준다. 파일 머리 설명 갱신
- `frontend/src/features/auth/api.ts`: `loginWithKakaoAccessToken`(`POST /auth/kakao/token-login`) 추가
- `frontend/src/features/auth/types.ts`: `KakaoTokenLoginRequest` 추가. 응답은 `KakaoLoginResponse` 그대로
- `frontend/src/features/auth/AuthProvider.tsx`: `loginWithKakao`가 인가 코드·액세스 토큰을 모두 받게 바꾼다
- `frontend/src/features/auth/screens/StartScreen.tsx`, `SignupScreen.tsx`: 바뀐 반환값을 그대로 넘기기만(분기 변경 없음)
- `frontend/src/api/mocks/index.ts`: 새 경로 목 응답 추가(mock 모드는 SDK를 부르지 않지만 경로 목록을 맞춘다). 필요 없으면 넣지 않는다
- 테스트 `frontend/src/features/auth/*.test.ts`: SDK 결과·취소를 로그인 요청으로 바꾸는 순수 함수를 따로 두면 그 함수를 테스트한다. 화면은 테스트하지 않는다(README 규칙)
- `frontend/README.md`: 카카오 앱 로그인은 개발 빌드·APK에서만 동작(Expo Go 불가), 키 해시 등록 안내
- 결과 문서 `docs/result/frontend/S15P31A303-609-kakao-app-login.md`

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`(frontend README)
- 설정 → `npx expo config --type prebuild`로 플러그인이 들어간 설정이 만들어지는지
- 웹 로그인 그대로 → `npx expo start --web`에서 카카오 로그인 팝업·콜백(로컬 확인용 Redirect URI)
- 실기기 → EAS `preview` 프로필 APK(실 API `https://oinkoink.kr/api`)를 설치해 확인
  - 카카오톡 설치 기기: 카카오톡 동의 → 기존 회원 Home / 신규 회원 약관 동의 → 가입
  - 카카오톡 미설치(또는 삭제) 기기: 카카오계정 로그인 → 같은 분기
  - 취소: 아무 안내 없이 시작 화면에 남는다
  - EAS 빌드는 사용자 승인을 받고 돌린다(빌드 크레딧·시간). 실기기 확인은 사용자가 하고 결과를 결과 문서에 적는다

## 하지 않을 것

- iOS 설정(app.json에 iOS 설정이 없다)
- 웹 로그인 방식 변경, BE 변경
- 카카오 액세스 토큰 저장, 카카오 로그아웃·연결 끊기
- `expo-dev-client` 추가(개발 빌드용). `preview` APK로 확인한다
- Play 스토어 배포·앱 서명 키 등록(열린 질문 3)

## 열린 질문

1. ~~라이브러리~~ → **결정(사용자 확인): `@react-native-kakao/core`·`user` 3.2.0.**
2. ~~네이티브 앱 키 위치~~ → **결정(사용자 확인): ① `app.json`에 값을 적고 JS는 `expo-constants`로 같은 값을 읽는다.**
3. ~~키 해시 범위~~ → **결정(사용자 확인): EAS `preview` 서명 키만 등록한다.** Play 스토어 배포 때 Play 앱 서명 키를 따로 등록한다.
4. 카카오 콘솔 작업(네이티브 앱 키 확인, 키 해시 등록)은 사용자가 한다. 네이티브 앱 키 값은 구현 중에 받는다.
