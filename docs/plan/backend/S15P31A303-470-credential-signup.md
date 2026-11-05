# S15P31A303-470 — [BE][COM·USR] 아이디 회원가입·중복확인 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-470
- 브랜치: `feat/S15P31A303-470-credential-signup`
- 완료 기준:
  - [ ] `POST /api/auth/register`: 아이디·비밀번호·동의 약관 id(service·privacy·sensitive)로 가입, 성공 시 Access·Refresh 토큰 반환(카카오 `signup`과 동일 `TokenResponse`)
  - [ ] 아이디 중복 409(`LOGIN_ID_DUPLICATED`), 형식 오류·비밀번호=아이디 400(`VALIDATION_FAILED`), 필수약관 미동의 400(`REQUIRED_TERMS_NOT_AGREED`)
  - [ ] `GET /api/auth/login-id/available`: 사용 가능 여부(`available` true/false) 반환
  - [ ] 아이디·비밀번호 서버 검증, 비밀번호 BCrypt 저장, 약관 동의 저장은 기존 재사용
  - [ ] 단위·통합 테스트 통과

## 왜 필요한가

FE 시작 화면 개편(H0 2분기, S15P31A303-467)으로 "아이디로 시작하기" 경로가 생긴다. 기존 아이디 로그인(-399, `POST /api/auth/login`)은 **시연용 테스트 계정 전용**이고 **아이디 가입 기능은 없다**(마이그레이션 주석에 명시). 사용자가 직접 아이디 계정을 만들 수 있는 가입 API와, 입력 중 아이디 사용 가능 여부를 알려줄 중복확인 API가 필요하다. 카카오 가입과 동일한 토큰·온보딩 분기 계약을 따른다.

## 할 일 — 파일 단위

- `backend/.../member/presentation/AuthApi.java`: `register`(POST /api/auth/register), `checkLoginIdAvailable`(GET /api/auth/login-id/available) 메서드 + Swagger `@Operation`·오류 응답 추가.
- `backend/.../member/presentation/AuthController.java`: 두 메서드를 `AuthService`에 위임.
- `backend/.../member/presentation/AuthExceptionHandler.java`: `LoginIdDuplicatedException` → 409 `LOGIN_ID_DUPLICATED` 핸들러 추가. (형식 오류·비번=아이디는 Bean Validation → 기존 전역 `VALIDATION_FAILED` 처리 재사용)
- `backend/.../member/application/dto/request/CredentialSignupRequest.java` (신규): record(loginId, password, agreedTermIds, deviceId). 아이디 `@Pattern(^[a-z][a-z0-9]{3,19}$)`, 비밀번호 `@Pattern(^(?=.*[A-Za-z])(?=.*\d)\S{8,64}$)`, 비번≠아이디 클래스레벨 `@AssertTrue`, 비밀번호 마스킹 `toString`.
- `backend/.../member/application/dto/response/LoginIdAvailabilityResponse.java` (신규): record(loginId, available).
- `backend/.../member/application/AuthService.java`: `register(...)`(중복 검사→예외, BCrypt 해시 저장, 약관 저장, 토큰 발급), `isLoginIdAvailable(...)` 추가. 토큰 발급·`TermAgreementService`·기존 가입 저장 경로 재사용. 시각은 주입 `Clock` 사용.
- `backend/.../member/application/LoginIdDuplicatedException.java` (신규): 업무 예외.
- `backend/.../member/infrastructure/persistence/MemberRepository.java`: `existsByLoginId(String)` 추가.
- `backend/.../member/domain/entity/Member.java`: 아이디 가입 회원 생성 팩터리 추가(`login_id`·`password_hash` 설정 + 합성 `kakao_subject`, 필수약관 동의). 기존 생성/매핑 계약은 유지.
- 테스트: `AuthServiceTest`(가입 성공/중복/약관 미동의/중복확인 true·false), 컨트롤러 통합 테스트(가입 2xx·409·400, 중복확인 200). 기존 `-399` 로그인 회귀 유지.

## 검증 — 단계 → 확인 방법

- 빌드·정적검사·테스트 → `./gradlew test` (Testcontainers PostgreSQL, Docker 필요). `FlywayMigrationTest`·`DependencyRulesTest`·Checkstyle·Error Prone/NullAway 포함, 신규 테스트 통과.
- 계약 확인 → `AuthApi` Swagger 문서에 두 엔드포인트·오류 코드 반영(`OpenApiDocumentationTest` 회귀).
- 수동(선택) → `./gradlew bootTestRun` 후 `register`로 가입→토큰 수신, 같은 아이디 재가입→409, 중복확인 true/false.

## 하지 않을 것

- DB 마이그레이션 추가: `login_id` UNIQUE·`ck_member__login_id_nonblank`·`ck_member__login_credentials_pair` 제약이 이미 있어 스키마 변경 없음.
- 카카오 흐름·기존 `/api/auth/signup`·`/api/auth/login`·토큰/재발급 계약 변경.
- 이메일 인증·비밀번호 찾기(차후), 계정 삭제(#248), 민감정보 선택화, 약관 본문 API화(FE 보유)는 범위 밖.
- 아이디/비번 형식 규칙을 기존 `-399` 로그인에 소급 적용(로그인은 계정 대조만).

## 열린 질문

- **아이디 가입 회원의 `kakao_subject` 합성값 규칙**: 컬럼이 NOT NULL·UNIQUE라 가입 회원도 값이 필요하다(시드는 `9292910001` 사용). 제안: `credential:<UUID>`(불투명·아이디 변경과 무관). 대안: `credential:<loginId>`. → 이 결정만 확인 필요.
- 엔드포인트명 `POST /api/auth/register`·응답 `TokenResponse`(온보딩 flag 없음)은 앞선 협의대로 확정(6-1 A·6-2 A).
