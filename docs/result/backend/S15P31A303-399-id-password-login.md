# S15P31A303-399 — 아이디·비밀번호 로그인과 테스트 계정 추가

## 1. 머리말

- 티켓: [S15P31A303-399](https://ssafy.atlassian.net/browse/S15P31A303-399)
- 브랜치: `feat/S15P31A303-399-id-password-login`
- 계획서: [S15P31A303-399-id-password-login.md](../../plan/backend/S15P31A303-399-id-password-login.md)
- 한 줄 요약: 시작 화면(H0)에서 아이디·비밀번호로 로그인할 수 있게 했다. 회원가입은 없고, Flyway가 넣은 시연용 테스트 계정(`qx001`)으로만 로그인한다.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `backend/.../db/migration/V202611040840__add_member_login_credentials.sql` | `member.login_id`(UNIQUE)·`password_hash` 추가, 테스트 계정·약관 동의 3건 INSERT |
| `backend/.../db/migration/V202611041030__seed_qa_test_accounts.sql` | QA용 계정 `qx15`~`qx12`과 각 약관 동의 3건 INSERT(추가 요청) |
| `backend/.../db/migration/README.md` | 테스트 계정 11개의 아이디·비밀번호 표 |
| `domain/member/domain/entity/Member.java` | `loginId`·`passwordHash` 매핑 |
| `domain/member/infrastructure/persistence/MemberRepository.java` | `findByLoginId` |
| `domain/member/application/AuthService.java` | `passwordLogin` |
| `domain/member/application/PasswordLoginFailedException.java`, `dto/request/PasswordLoginRequest.java` | 신규 |
| `domain/member/presentation/AuthApi.java`·`AuthController.java`·`AuthExceptionHandler.java` | `POST /api/auth/login`, 401 `LOGIN_FAILED` |
| `global/config/SecurityConfig.java` | `PasswordEncoder`(BCrypt) 빈 |
| `domain/README.md` | 회원 모듈 구현 현황에 -399 추가 |
| `frontend/src/features/auth/{types,api,AuthProvider,errorMessages}.ts(x)` | 아이디 로그인 요청·응답 타입, API, `loginWithPassword`, 오류 문구 |
| `frontend/src/features/auth/screens/StartScreen.tsx` | 아이디·비밀번호 입력칸과 로그인 버튼 |
| `frontend/src/api/mocks/index.ts` | mock 모드의 `/auth/login` 응답 |

## 3. 코드

- **DB**: 기존 카카오 회원이 영향받지 않게 두 컬럼 모두 NULL을 허용하고, `ck_member__login_credentials_pair`로 둘이 함께 있거나 함께 없게 했다. `kakao_subject`가 NOT NULL·UNIQUE라 테스트 계정에는 `9292910001`을 넣었다. 가입한 회원과 같은 상태가 되도록 민감정보 동의 컬럼과 약관 동의 3건(2026-11-01)도 넣고, 온보딩은 미완료로 두었다(계획서 열린 질문 1 결정). QA 계정 10개는 추가 요청으로 같은 방식의 새 파일에 넣었고, 계정마다 비밀번호를 따로 두었다. 첫 파일은 로컬 DB에 이미 적용되어 고치지 않았다.
- **비밀번호**: 원문은 저장하지 않고 BCrypt(cost 10) 해시만 넣었다. 해시는 프로젝트가 쓰는 `spring-security-crypto` 7.1.2로 만들었고, 앱도 같은 `BCryptPasswordEncoder`로 확인한다. 새 의존성은 없다. 원문은 결정에 따라 migration README에 적었다(시연용, 개인정보 없음).
- **API**: 응답은 카카오 로그인 기존 회원 응답(`KakaoLoginResponse.authenticated`)을 그대로 써서, FE가 토큰 저장·온보딩 분기를 같은 코드(`completeLogin`)로 처리한다. 아이디가 없을 때와 비밀번호가 틀렸을 때 같은 예외·문구를 내 어느 쪽이 틀렸는지 알리지 않는다. `/api/auth/**`라 보안 설정 변경 없이 공개 경로다. `PasswordLoginRequest.toString()`은 비밀번호를 가린다.
- **FE**: 시작 화면 하단에 입력칸 2개와 "로그인"(light) 버튼을 넣고, 기존 "시작하기"(dark)·카카오 링크는 그대로 두었다. 아이디·비밀번호가 비었거나 요청 중이면 버튼을 비활성화한다. 입력칸 스타일은 `InterestRegionSheet`의 검색창과 같은 토큰을 쓴다. iOS 키보드가 입력칸을 가리지 않게 `KeyboardAvoidingView`로 감쌌다.
- **가독성 검토**: `AuthService.passwordLogin`은 조회 → 비밀번호 확인 → 기존 응답 조립의 3단계를 한 체인으로 두어 카카오 로그인(`kakaoLogin`)과 같은 모양으로 읽힌다. FE `AuthProvider`는 카카오·아이디 로그인이 공유하던 4줄을 `completeLogin`으로 묶어 중복을 없앴다. 새 타입은 요청 DTO 하나·예외 하나뿐이다. 남은 한계: 응답 타입 이름이 `KakaoLoginResponse`라 아이디 로그인에서 읽을 때 어색하지만, 기존 공개 계약 이름이라 바꾸지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (backend) | 성공. checkstyle·NullAway 컴파일·테스트 397건 통과. 첫 실행에서 `OpenApiDocumentationTest`가 경로 수(26→27)로 실패해 기대값과 `/api/auth/login` 요약 검사를 더한 뒤 재실행해 통과 |
| `AuthServiceTest`·`AuthControllerTest`·`PasswordLoginIntegrationTest` | 각 20·16·2건 통과. 통합 테스트는 Testcontainers DB에 마이그레이션을 적용한 뒤 테스트 계정으로 로그인 성공·틀린 비밀번호 401 확인 |
| `npm run typecheck`·`lint`·`format:check`·`test` (frontend) | 모두 성공(테스트 3 suite, 54건). `npm ci`로 lock 파일대로 의존성을 다시 설치한 뒤 실행 |
| 로컬 Docker(postgres·backend, 검증 전용 프로젝트)로 실제 API 호출 | 테스트 계정 로그인 200·`onboardingCompleted=false`, 틀린 비밀번호 401 `LOGIN_FAILED`, 없는 아이디 401, 받은 Access 토큰으로 `/api/members/me/term-agreements` 200 |
| Expo 웹(mock 모드, `localhost:8082`)에서 시작 화면 확인 | 입력칸·로그인 버튼 표시, 입력 후 로그인 → Home 이동 확인 |
| Expo 웹(실 API 모드) → 로컬 CORS 프록시(저장소 밖 임시 스크립트) → 로컬 BE 컨테이너 | `qx001` 틀린 비밀번호 → "아이디 또는 비밀번호가 맞지 않아요.", 맞는 비밀번호 → 온보딩 화면 이동 |
| QA 계정 추가 후 `./gradlew build`, 로컬 BE 재기동 | 통합 테스트에 `qx15`·`qx12` 로그인 추가. 로컬 DB에 `qa*` 10행 적용, `qx15`·`qx03`·`qx12` 로그인 200 |

- 생략·실행 불가 항목과 이유: 저장소에 CORS 설정이 없어 웹은 저장소 밖 임시 프록시를 거쳐 확인했다. 앱(Android) 확인은 이 PC에 Android SDK가 없어 하지 않았다.
- 최신 기준 브랜치 반영 여부: 작업 시작 시 origin/develop `88e2c88`에서 분기. 커밋 전 다시 fetch·rebase가 필요하다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다만 개발 서버(앱·웹)에서의 동작은 배포 후 확인해야 한다.
- 남은 작업·위험:
  - 테스트 계정은 개발 서버 DB에도 들어가고 비밀번호가 저장소에 공개되어 있어, 저장소를 볼 수 있는 사람은 누구나 이 계정으로 로그인할 수 있다(사용자 결정). 실제 사용자 데이터를 이 계정에 넣지 않는다.
  - 로그인 시도 횟수 제한은 없다.
  - 마이그레이션 버전 `V202611040840`보다 늦은 파일이 먼저 develop에 머지되면 rebase 후 버전을 올려야 한다(db/migration/README.md).
- 전달 상태: 미커밋·미push. DB 마이그레이션이 포함되어 머지 전 DB 담당자 승인이 필요하다.
