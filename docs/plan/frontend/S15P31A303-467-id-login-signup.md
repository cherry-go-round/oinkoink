# S15P31A303-467 — 시작 화면을 카카오·아이디 두 길로 바꾸고 아이디 로그인·가입 화면 추가

## 티켓·완료 기준

- 티켓: [S15P31A303-467](https://ssafy.atlassian.net/browse/S15P31A303-467)
- 브랜치: `feat/S15P31A303-467-id-login-signup`
- 완료 기준:
  - [ ] H0: "카카오 로그인" 버튼(카카오 공식 리소스·심볼, 일반 카카오 로그인 표준 문구)과 "아이디로 시작하기" 버튼. 시연용 아이디·비밀번호 폼 제거
  - [ ] H1 아이디 로그인: 기존 -399 로그인 API(`POST /api/auth/login`)로 로그인, 실패 문구, "아직 아이디가 없어요 · 회원가입" 링크
  - [ ] H2 약관 동의: 카카오 가입과 같은 화면을 쓰고, 아이디 가입에서는 버튼을 "동의하고 다음"으로
  - [ ] H3 아이디 가입
    - 아이디·비밀번호·비밀번호 확인 입력
    - 입력 중 아이디 중복 확인
    - 규칙 안내: 아이디는 영문 소문자+숫자 4~20자·영문 시작, 비밀번호는 8~64자·영문과 숫자 포함·공백 불가·아이디와 같으면 안 됨
    - 비밀번호를 잊으면 찾을 수 없다는 안내
  - [ ] 가입 성공 시 토큰을 저장하고 온보딩으로 이동한다. 아이디 중복·형식 오류·필수 약관 미동의 오류를 각각 문구로 보여 준다
  - [ ] BE API가 나오기 전에는 목 데이터로 화면을 만들고, API가 나오면 실 API로 확인한다
  - [ ] lint·typecheck·test 통과

## 왜 필요한가

지금 시작 화면(H0)에는 시연용 아이디·비밀번호 폼이 맨 위에 있고, 카카오는 아래 글자 링크로 밀려 있다. 그리고 아이디로는 가입할 수 없다.

Figma v3(여기어때형)대로 바꾼다. 「로그인/회원가입」 아래 두 길만 둔다.

- **카카오 로그인:** 가입·로그인을 앱이 알아서 나눈다.
- **아이디로 시작하기:** 로그인(H1)으로 먼저 가고, 계정이 없으면 회원가입 → 약관(H2) → 아이디 만들기(H3) → 온보딩.

가입 방식은 아이디·비밀번호로 정했다(11/05). BE가 정한 규칙은 위 완료 기준과 같고, BE는 아이디 중복 실시간 확인 API를 따로 둔다.

## 화면 흐름

```text
H0 시작(/start)
├─ 카카오 로그인 → 카카오 → 기존 회원: Home(온보딩 미완료면 온보딩)
│                        └ 신규 회원: H2 약관(/signup) → 가입 → 온보딩      ← 지금과 같음
└─ 아이디로 시작하기 → H1 아이디 로그인(/login) → 성공: Home/온보딩
                       └ 회원가입 → H2 약관(/signup?method=id) → H3 아이디 만들기(/id-signup) → 가입 → 온보딩
```

지금 H0의 「시작하기(약관 먼저 → 카카오)」 길은 없앤다. 카카오 신규 회원은 카카오 로그인 뒤 약관으로 가는 지금 흐름을 그대로 쓴다.

## 할 일 — 파일 단위

**화면·경로**

- `frontend/src/features/auth/screens/StartScreen.tsx`: v3 디자인으로 다시 짠다.
  - 위: 한 줄 소개 + 로고. 가운데: 「로그인/회원가입」 구분선. 아래: 버튼 두 개.
  - **카카오 로그인 버튼:** 노란 바탕 `#FEE500`, 글자 검정 85%, 카카오 심볼. 누르면 지금 「카카오로 로그인」 링크와 같은 동작을 한다.
  - **아이디로 시작하기 버튼:** 연하늘 바탕(`bgInfo`), 남색 글자. `/login`으로 간다.
  - 아이디·비밀번호 폼과 「시작하기」 버튼은 지운다. 개발용 목 시나리오 칩(`MockScenarioSwitcher`)은 둔다.
- `frontend/src/features/auth/screens/PasswordLoginScreen.tsx` (새 파일): H1. 지금 StartScreen의 로그인 폼 로직을 옮긴다.
  - TopBar 「아이디로 로그인」
  - 아이디·비밀번호 입력칸(`FieldBox`)과 로그인 버튼
  - 실패 문구: 기존 `getAuthErrorMessage`
  - 아래 「아직 아이디가 없어요 · 회원가입」 → `/signup?method=id`
- `frontend/src/features/auth/screens/SignupScreen.tsx`: `method` 파라미터를 받는다.
  - `id`이면 버튼을 「동의하고 다음」으로 바꾸고, 누르면 동의한 약관 id를 들고 `/id-signup`으로 간다.
  - 카카오 쪽 동작은 그대로다.
- `frontend/src/features/auth/screens/IdSignupScreen.tsx` (새 파일): H3.
  - 아이디·비밀번호·비밀번호 확인 입력칸과 칸마다 안내·오류 문구
  - 아이디 입력이 400ms 멈추면 중복 확인 → 「사용할 수 있는 아이디예요」 / 「이미 쓰는 아이디예요」
  - 「알아 두세요」 안내: 비밀번호를 잊으면 찾을 수 없음
  - 가입하기 버튼: 규칙을 모두 맞추고 중복이 아닐 때만 켜진다
- `frontend/src/app/(auth)/login.tsx`, `frontend/src/app/(auth)/id-signup.tsx` (새 파일): 경로 파일
- `frontend/src/app/(auth)/_layout.tsx`: `login`, `id-signup` 화면을 등록한다

**로직·API**

- `frontend/src/features/auth/credentialRules.ts` (새 파일): 아이디·비밀번호 규칙 검사 함수와 문구. BE와 같은 규칙.
- `frontend/src/features/auth/credentialRules.test.ts` (새 파일): 규칙 경계값 단위 테스트(길이, 시작 글자, 대문자, 공백, 아이디와 같은 비밀번호 등)
- `frontend/src/features/auth/api.ts`, `types.ts`
  - `signupWithPassword`(아이디 가입)와 `getLoginIdAvailability`(중복 확인)를 추가한다.
  - 경로·필드 이름은 열린 질문 1의 가정값을 쓰고, BE 계약이 오면 이 두 파일만 맞춘다.
- `frontend/src/features/auth/AuthProvider.tsx`: `signupWithPassword`를 추가한다. 가입하면 토큰을 저장하고 온보딩 대기 상태로 로그인된다(카카오 가입과 같음).
- `frontend/src/features/auth/errorMessages.ts`: 아이디 중복·형식 오류 코드의 문구를 추가한다. 필수 약관 미동의는 이미 있다.
- `frontend/src/features/auth/mocks.ts`, `frontend/src/api/mocks/index.ts`: 아이디 가입과 중복 확인 목 응답을 추가한다. `qx001`·`qx15`은 「이미 쓰는 아이디」로 응답한다.

**디자인 값·자원**

- `frontend/src/theme/colors.ts`: 카카오 버튼 색 두 개(`kakaoContainer #FEE500`, `kakaoLabel` 검정 85%)를 추가한다.
- `frontend/assets/images/brand/logo-wordmark.png`: 468과 같은 로고 파일을 추가한다. 같은 내용이라 두 MR이 모두 머지돼도 충돌하지 않는다.
- 카카오 심볼: 열린 질문 2에 따른다.

## 검증 — 단계 → 확인 방법

- 규칙 → `npm test -- credentialRules`
- 전체 검사 → `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test -- --ci`
- 흐름(mock 모드 웹 미리보기) → 아래 길을 직접 눌러 보고 스크린샷을 남긴다.
  1. H0 → 카카오 로그인(기존 회원) → Home
  2. H0 → 카카오 로그인(신규 회원) → H2 → 가입 → 온보딩
  3. H0 → 아이디로 시작하기 → H1 로그인 → Home
  4. H1 → 회원가입 → H2(「동의하고 다음」) → H3 → 가입 → 온보딩
  5. H3에서 규칙 위반 문구, `qx001` 중복 문구, 비밀번호 확인 불일치 문구
- 실 API → 기존 로그인(`POST /auth/login`)은 경로·응답이 바뀌지 않는다. 테스트 계정 비밀번호는 내가 입력하지 않으므로 이 확인은 사용자에게 맡긴다. 아이디 가입·중복 확인은 BE API가 배포되면 확인한다. 그 전까지는 결과 문서에 미확인으로 남긴다.

## 하지 않을 것

- 이메일 가입·인증, 비밀번호 찾기, 계정 삭제
- 「최근에 로그인했어요」 말풍선(v3 ②-1 시안, 티켓 완료 기준 밖)
- 스플래시(468)와 약관 본문(469)
- BE API 구현(BE 담당)
- `FieldBox`를 공통 컴포넌트로 옮기기(열린 질문 3)

## 열린 질문

1. **BE 계약 가정** (BE가 상세 계약을 공유하면 맞춘다)
   - 아이디 가입: `POST /auth/signup/password`
     - 요청 `{ loginId, password, agreedTermIds }`
     - 응답 `TokenResponse`
     - 오류 코드: `LOGIN_ID_DUPLICATED`(409), `VALIDATION_FAILED`(400), `REQUIRED_TERMS_NOT_AGREED`(400)
   - 중복 확인: `GET /auth/login-id/available?loginId=` → `{ available: boolean }`. BE가 예시로 준 경로다.
2. **카카오 심볼**: 공식 리소스는 카카오 개발자 콘솔 [도구] > [리소스 다운로드]에서 받는다.
   - 제안: 사용자가 받아 주거나, 받아도 되면 파일 이름·출처를 알린 뒤 내가 받는다.
   - 그 전까지는 v3 시안의 말풍선 SVG를 임시로 쓰고, 결과 문서에 교체가 남았다고 적는다.
3. **입력칸 컴포넌트**: Figma Input Field 모양은 `features/onboarding/components/FieldBox`에 있다. 신청 기록(`applicationRecord`)도 이미 이것을 가져다 쓴다.
   - 제안: auth도 같은 방식으로 가져다 쓰고, 공통 컴포넌트로 옮기는 일은 458(기능 간 직접 import 정리 방향)에서 함께 정한다.
   - 대안: 이번에 `src/components/FieldBox.tsx`로 옮긴다. 은진님 담당인 applicationRecord 파일 import도 함께 바뀐다.
