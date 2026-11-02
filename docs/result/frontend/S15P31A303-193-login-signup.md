# S15P31A303-193 — [FE][COM] 로그인·회원가입 구현

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-193
- 브랜치: `feat/S15P31A303-193-login-signup`
- 계획서: [docs/plan/frontend/S15P31A303-193-login-signup.md](../../plan/frontend/S15P31A303-193-login-signup.md)
- 한 줄 요약: 시작(H0)·회원가입 약관 동의(H2) 화면, 시작 화면에서 바로 하는 카카오 로그인, 로그인 상태에 따른 화면 보호·로그인 유지·로그아웃을 만들었다. 서버는 부르지 않고 백엔드 응답 모양의 목으로 동작하며, 실제 API 연동은 [S15P31A303-322](https://ssafy.atlassian.net/browse/S15P31A303-322)에서 `features/auth/api.ts`·`kakaoAuthorization.ts`만 바꾸면 된다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/package.json`, `package-lock.json`, `app.json` | `expo-secure-store ~57.0.4` 추가(`npx expo install`). 설정 플러그인이 `app.json`에 자동 등록됨 |
| `frontend/src/api/authToken.ts` | Access 토큰(메모리)에 더해 Refresh 토큰 기기 저장 `get`·`set`·`deleteRefreshToken` |
| `frontend/src/api/tokenStorage.ts`, `tokenStorage.web.ts` | 새 파일. 네이티브 SecureStore / 웹 localStorage 래퍼(플랫폼 확장자로 분리) |
| `frontend/src/api/README.md` | `authToken.ts` 설명 갱신 |
| `frontend/src/features/auth/` | 새 도메인. `types.ts`(백엔드 DTO 이름), `api.ts`(목 응답, -322 교체 자리), `kakaoAuthorization.ts`(인가 단계 자리), `mocks.ts`(목 시나리오 3종), `terms.ts`(약관 3개·필수 동의 판정), `AuthProvider.tsx`, `hooks/useAuth.ts` |
| `frontend/src/features/auth/screens/` | `StartScreen`(H0, 카카오로 로그인 포함), `SignupScreen`(H2), `OnboardingEntryScreen`(온보딩 자리) |
| `frontend/src/features/auth/components/` | `TermAgreementList`(전체 동의·체크박스), `LogoutButton`, `MockScenarioSwitcher`(개발용) |
| `frontend/src/app/_layout.tsx` | `AuthProvider`로 감싸고, 저장된 로그인 정보 확인까지 스플래시 유지, `Stack.Protected`로 화면 묶음 나눔 |
| `frontend/src/app/(auth)/` | 새 라우트: `_layout.tsx`, `start.tsx`, `signup.tsx`, `terms/[termId].tsx`(약관 본문 자리) |
| `frontend/src/app/onboarding/index.tsx` | 새 라우트: 온보딩 첫 화면 자리(-329) |
| `frontend/src/app/(tabs)/profile.tsx` | 내 정보 자리 화면에 로그아웃 버튼 |
| `frontend/src/components/PlaceholderScreen.tsx` | 안내 문구 아래 버튼을 둘 수 있게 `children` 추가 |
| `frontend/assets/images/mascot/pig-welcome.png` | Figma "환영 · 시작" 포즈(`157:83`) 내보내기 |

## 3. 코드

- **화면 흐름은 상태로 정한다.** 루트 `Stack`에 `Stack.Protected` 세 묶음을 둔다: 로그인 전 `(auth)`, 로그인 직후 온보딩 대기 `onboarding/index`, 로그인 `(tabs)`·공고 상세·주택 상세·원문 뷰어. 로그인·가입·로그아웃은 `AuthProvider` 상태만 바꾸고, 지금 화면이 닫히면 Expo Router가 열 수 있는 첫 화면으로 옮긴다. 그래서 화면 코드는 신규 회원 → `/signup` 이동 하나만 직접 한다. `dev/evidence`는 보호하지 않았다.
- **시작 화면 분기(결정 4·5).** "시작하기" → H2 약관 동의 → "동의하고 가입하기" → 카카오 로그인 → 가입. "이미 계정이 있어요 · 카카오로 로그인" → 바로 카카오 로그인. 결과가 고른 버튼과 다르면 다음처럼 처리한다.
  - H2에서 기존 회원이면 동의는 쓰지 않고 그냥 로그인한다.
  - '카카오로 로그인'에서 신규 회원이면 가입용 토큰을 보관한 채 H2로 보내 카카오 단계 없이 가입한다. H2에서 뒤로 가면 가입용 토큰을 버린다.
- **로그인 화면(H1)을 두지 않은 이유.** 처음에는 초안대로 H1을 만들었으나, 화면을 확인해 보니 카카오 버튼 하나만 누르는 중간 화면이라 흐름이 부자연스러웠다(사용자 피드백). 시작 화면에서 바로 카카오 로그인을 하도록 바꾸고, 문구를 '로그인' → '카카오로 로그인'으로 바꿔 누르면 카카오로 넘어간다는 것을 드러냈다. 처리 중에는 링크 자리에 로딩 표시를 두고 "시작하기"를 막는다. H1에 쓰던 안내 카드·카카오 공식 버튼 이미지·`guidanceGradient`는 함께 지웠다.
- **회원가입 API가 없는 상태의 처리.** 가입 API(-167)는 아직 없어 `api.ts`의 `signup`이 서버 대신 목 토큰을 돌려준다. 요청 모양 `SignupRequest { signupToken, agreedTermIds }` → 응답 `TokenResponse`는 -167 계약 전 임시값이라 `types.ts`에 표시했다. 화면·`AuthProvider`는 이 함수만 부르므로 -167 계약이 나오면 -322에서 이 함수와 타입만 맞추면 된다.
- **로그인 유지.** 로그인·가입하면 Refresh 토큰을 기기에 저장한다. 앱을 켜면 `AuthProvider`가 저장된 토큰으로 재발급(`refreshTokens`, 지금은 목)을 해 로그인 상태를 되살리고, 실패하면 토큰을 지우고 H0로 보낸다. 재발급 응답에는 온보딩 여부가 없어 다시 켠 뒤에는 Home으로 간다.
- **가입용 토큰을 ref에도 둔다.** H2는 버튼 한 번에 로그인 → 가입을 이어서 부르는데, state는 다음 렌더에야 바뀌어 `signup`이 방금 받은 토큰을 못 읽었다(브라우저 확인 중 발견). `pendingSignupTokenRef`를 같이 갱신해 해결했다.
- **목 시나리오.** 개발 중(`__DEV__`)에만 H0·H2에 "기존 회원 / 온보딩 미완료 / 신규 회원" 칩이 보인다. 목에서는 인가 코드가 시나리오 이름이라 `api.ts`의 `loginWithKakao`가 그 응답을 돌려준다. 배포 웹·APK에서는 칩이 숨고 기본값(H0 기존 회원, H2 신규 회원)으로 동작한다.
- **Figma 초안과 다른 점.** H1 없음, 시작 화면 링크 문구('카카오로 로그인'), H2 버튼 문구('동의하고 가입하기'), 상단 바는 초안의 온보딩 상단 바 대신 기존 `TopBar`, H0 소개 문구 가운데 정렬. 초안이 4/8 그리드 밖 값을 쓴 곳(H0 세로 간격 18, H2 본문 위 여백 26)은 화면 파일에 이름 붙인 상수로 뒀다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend`) | 성공 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공(All matched files use Prettier code style) |
| 브라우저(웹, `npx expo start` 미리보기, 375×812) — 처음 진입 | 저장된 정보 없음 → `/` 진입 시 `/start`(H0) |
| H0 "카카오로 로그인", 기존 회원 | 처리 중 로딩 표시·"시작하기" 비활성 → Home(`/`), `localStorage['auth.refreshToken']` 저장 |
| H0 "카카오로 로그인", 온보딩 미완료 | `/onboarding` → "홈으로" → Home |
| H0 "카카오로 로그인", 신규 회원 | `/signup`, 목 칩 숨김 → 전체 동의 → 가입 → `/onboarding` |
| H0 "시작하기" → H2, 기존 회원 / 신규 회원 | 동의 → 가입하기 → Home / `/onboarding` |
| H2 약관 | 전체 동의 → 4개 체크, 민감정보 하나 해제 → 전체 동의 해제·버튼 비활성, 다시 체크 → 활성. "보기" → `/terms/sensitive` 자리 화면 → 뒤로 시 체크 유지 |
| 로그인 유지·로그아웃 | 새로고침 후 Home 그대로. 내 정보 → 로그아웃 → `/start`, 저장 토큰 삭제. 이후 `/announcements` 직접 진입 → `/start` |
| 로그인 전 `dev/evidence` | 열림 |
| 지운 `/login` 주소 | 다른 없는 주소와 같은 기본 "Unmatched Route" 화면 |
| 콘솔 오류 | 없음 |

- 생략·실행 불가 항목과 이유:
  - Android 기기(Expo Go)에서 SecureStore 저장·앱 재시작 유지는 확인하지 못했다(이 환경에 기기 없음). 웹에서 같은 흐름을 localStorage로 확인했다.
  - 실서버 API는 이 티켓 범위가 아니다(-322).
- 최신 기준 브랜치 반영 여부: 브랜치는 `origin/develop` `f772628`에서 만들었다. 그 뒤 develop에 -355(`04beb0d`, 백엔드·문서만)가 머지되어 frontend 파일은 겹치지 않는다. 커밋 후 `git rebase origin/develop`을 하고 프런트 검사를 다시 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(티켓 범위인 화면·상태 기준). 실제 카카오 로그인·가입은 -322·-167 이후 확인한다.
- 남은 작업·위험:
  - **새 preview APK 필요**: `expo-secure-store`는 네이티브 모듈이라 `fingerprint`가 바뀐다. 이 변경이 master에 릴리스되면 기존 preview APK는 OTA를 받지 못하므로 새 APK를 빌드·배포해야 한다.
  - **-322가 할 일**: `api.ts`를 실제 호출로, `kakaoAuthorization.ts`를 인가 주소 → `WebBrowser.openAuthSessionAsync` → 웹 콜백(`/auth/kakao/callback`) 흐름으로 바꾸고, 목 시나리오(`mocks.ts`·`MockScenarioSwitcher`)를 지운다. `client.ts`의 401 재발급 재시도, 가입용 토큰 만료 처리, 가입 API(-167) 계약에 맞춘 `signup`·`SignupRequest` 수정도 -322에서 한다.
  - **카카오 디자인 가이드**: 카카오 로그인을 공식 버튼이 아닌 글자 버튼으로 시작한다. 카카오 문서상 심사는 개인정보 동의항목을 추가할 때만 하고 검토 항목에 디자인 가이드는 없으며, 이 서비스는 회원번호만 쓴다. 콘솔 동의항목 화면에서 최종 확인이 필요하다.
  - develop의 -355가 `/api/notices/**` 공개를 닫았다고 한다. 지금 FE는 목이라 영향이 없지만, 실서버로 전환하면 공고 API에도 로그인 토큰이 필요해진다(-322와 함께 확인).
  - 약관 본문·내 정보 화면·로그아웃 확인 창은 후속 티켓.
- 전달 상태: 이 문서를 포함한 커밋 3개(chore·feat·docs)를 사용자 허락을 받아 push한다. MR 생성·머지는 사람이 한다. 의존성(`package.json`)·공용 컴포넌트(`PlaceholderScreen`) 변경이 있어 MR 때 확인이 필요하다.
