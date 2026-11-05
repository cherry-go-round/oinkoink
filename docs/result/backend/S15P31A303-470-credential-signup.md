# S15P31A303-470 — [BE][COM·USR] 아이디 회원가입·중복확인 API

## 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-470
- 브랜치: `feat/S15P31A303-470-credential-signup`
- 계획서: [S15P31A303-470-credential-signup.md](../../plan/backend/S15P31A303-470-credential-signup.md)
- 한 줄 요약: 아이디·비밀번호로 직접 가입하는 `POST /api/auth/register`와 입력 중 아이디 사용 가능 여부를 알려주는 `GET /api/auth/login-id/available`를 member 모듈에 추가했다. 카카오 가입과 동일한 토큰 응답 계약을 따른다.

## 구조

- 신규
  - `member/application/dto/request/CredentialSignupRequest.java`: 가입 요청(아이디·비밀번호·동의 약관·기기). 형식·교차 검증을 담는다.
  - `member/application/dto/response/LoginIdAvailabilityResponse.java`: 중복확인 응답(loginId·available).
  - `member/application/LoginIdDuplicatedException.java`: 아이디 중복 업무 예외.
  - `test/.../member/application/CredentialSignupIntegrationTest.java`: 가입·중복확인 통합 테스트 8케이스.
- 수정
  - `member/presentation/AuthApi.java`: `register`·`checkLoginIdAvailable` 계약·Swagger·오류 응답.
  - `member/presentation/AuthController.java`: 두 메서드를 AuthService에 위임.
  - `member/presentation/AuthExceptionHandler.java`: 중복 예외 → 409 `LOGIN_ID_DUPLICATED`.
  - `member/application/AuthService.java`: `register`·`checkLoginIdAvailability`와 합성 식별자 생성 helper.
  - `member/application/MemberSignupWriter.java`: `createCredentialMember`(회원+약관 저장).
  - `member/domain/entity/Member.java`: `withCredentials` 팩터리, `getLoginId`.
  - `member/infrastructure/persistence/MemberRepository.java`: `existsByLoginId`.
  - `test/.../global/config/OpenApiDocumentationTest.java`: 공개 경로 수 43→45, 새 엔드포인트 2개 단언 추가.

## 코드

- 엔드포인트: `POST /api/auth/register`, `GET /api/auth/login-id/available`. 카카오 `/api/auth/signup`은 가입용 임시 토큰 기반이라 재사용하지 않고 별도 경로로 신설했다. 성공 응답은 카카오 가입과 동일한 `TokenResponse`이며, 가입 직후 온보딩은 항상 미완료라 별도 플래그를 두지 않았다.
- 검증 규칙(서버 확정): 아이디 `^[a-z][a-z0-9]{3,19}$`, 비밀번호 `^(?=.*[A-Za-z])(?=.*\d)\S{8,64}$`. 비밀번호가 아이디와 같으면 `@AssertTrue`로 막고, null 안전을 위해 `Objects.equals`를 썼다. 중복확인 GET은 `@RequestParam @Pattern`으로 같은 규칙을 검사한다.
- 오류 코드: 아이디 중복 **409 `LOGIN_ID_DUPLICATED`**(신규), 형식 오류·비밀번호=아이디 **400 `VALIDATION_FAILED`**(전역 핸들러), 필수약관 미동의 **400 `REQUIRED_TERMS_NOT_AGREED`**·모르는 약관 id **400 `VALIDATION_FAILED`**(기존 재사용).
- 합성 식별자: `member.kakao_subject`가 NOT NULL·UNIQUE라 가입 회원도 값이 필요해 `credential:<UUID>`를 넣는다(결정 A). 사전 `existsByLoginId` 확인에 더해, 동시 요청으로 UNIQUE 제약이 깨지면 `DataIntegrityViolationException`을 중복 예외로 바꾼다.
- 비밀번호는 기존 `PasswordEncoder`(BCrypt)로 해시만 저장하고, 약관 동의 저장은 기존 `MemberSignupWriter`/`TermAgreementService` 경로를 그대로 쓴다. 시각은 주입 `Clock`으로 구한다.

## 검증 결과

- `./gradlew build`(Checkstyle + assemble + test) 성공. 전체 1015개 테스트 통과, 실패 0.
  - `compileJava`의 Error Prone/NullAway, `JavaTimeDefaultTimeZone`(now 금지) 통과.
  - `CredentialSignupIntegrationTest` 8케이스(가입 성공·토큰·DB 반영, 가입 후 비밀번호 로그인, 중복 409, 필수약관 400, 형식 400, 비번=아이디 400, 중복확인 true/false, 형식 400) 통과.
  - `OpenApiDocumentationTest`(경로 수·새 엔드포인트 단언) 통과.
- 중간에 로컬에 있던 `... 2.*` 미추적 복제본(2026-11-01 동기화 충돌 잔재)이 빌드를 깨 사용자가 삭제했고, 빌드 산출물의 잔재는 `clean`으로 제거했다. 이는 본 작업 코드와 무관하다.

## 남은 것·위험

- DB 마이그레이션 없음: `login_id` UNIQUE·`ck_member__login_id_nonblank`·`ck_member__login_credentials_pair` 제약이 이미 있어 스키마 변경이 필요 없다.
- 미충족 완료 기준: 없음(계획서 완료 기준 전부 충족).
- 전달 상태: **미커밋·미push·미머지.** 커밋·push·MR·머지는 사용자 승인 후 진행한다.
- 범위 밖(해당 티켓 아님): 이메일 인증·비밀번호 찾기, 계정 삭제(#248), 민감정보 선택화, 약관 본문 API화. FE 연동(#467)은 별도 티켓.
