# S15P31A303-166 — [BE][COM] 카카오 로그인·JWT 인증 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-166
- 브랜치: `feat/S15P31A303-166-kakao-login-jwt`
- 완료 기준:
  - [ ] 카카오 로그인 API (신규 → 가입 필요 / 기존 → 토큰 + 온보딩 완료 여부)
  - [ ] 토큰 재발급·로그아웃 API, 다기기 동시 로그인 동작
  - [ ] 인증 필터와 공통 오류 응답(-53) 적용
  - [ ] 비밀값 환경 변수 주입(카카오 키·JWT 비밀값)
  - [ ] 테스트 작성·통과(신규/기존 분기, 토큰 만료·재발급, 로그아웃 후 재발급 실패, 카카오 호출 모킹)
  - [ ] FE H1 화면이 실 API로 동작 — FE(-193)는 아직 미구현이므로 이 티켓에서는 계약 확정·Swagger 문서·테스트까지 책임지고, 실제 화면 연동 확인은 -193에 넘긴다(결과 문서에 명시)

## 왜 필요한가

COM-01 사용자 식별의 진입점. 카카오 로그인(1종)으로 회원을 식별하고, 이후 모든 보호 API가 쓸 JWT 인증 토큰을 발급·검증한다. 현재 Security 의존성 자체가 없고(의도적으로 기능 티켓에서 추가, `build.gradle` 주석), 판정 API는 인증 도입 전 임시 헤더 `X-User-Id`로 동작한다. 이 티켓이 실제 인증 체계와 공개/보호 경로 정책을 처음 세운다.

## 전제·확인한 사실

- DB: `housing.member` 테이블은 이미 존재한다(`V202610301025`). 식별자는 `kakao_subject`(카카오 회원 번호), 온보딩 완료 여부는 `profile_completed_at IS NOT NULL`. **Refresh 토큰 저장 테이블은 없다.**
- DB 권한: `backend` 계정은 회원 테이블 7개에 SELECT·INSERT·UPDATE·DELETE. 새 테이블을 만들면 같은 마이그레이션에서 GRANT를 함께 쓰고 `DbRolePermissionTest`가 검증한다(`V202610301100` 주석).
- 공통 응답/오류: `ApiResponse<T>`(Controller가 명시적으로 래핑, ADR 0002), `ApiError(code,message,errors)`, `ErrorCode`(기술 코드), `GlobalExceptionHandler`(@RestControllerAdvice). **Security 필터 단계의 401/403은 이 advice가 아니라 `AuthenticationEntryPoint`/`AccessDeniedHandler`에서 같은 형식으로 내려야 한다.**
- 기존 판정 API(`/api/notices/{v}/judgment`)는 `X-User-Id` 헤더를 쓴다. 이 티켓에서 JWT로 바꾸지 않는다(아래 열린 질문 2).
- Null 계약: 새 Java 패키지마다 `package-info.java`에 `@NullMarked` 선언(JSpecify), NullAway 컴파일로 검증.

## 할 일 — 파일 단위

### 1. 의존성·설정

- `backend/build.gradle`: `spring-boot-starter-security` + 테스트용 `spring-boot-starter-security-test` 추가. JWT 라이브러리 `io.jsonwebtoken:jjwt-api/jjwt-impl/jjwt-jackson`(HS256 대칭키) 추가. 카카오 호출은 Spring 내장 `RestClient` 사용(새 의존성 없음).
- `backend/src/main/resources/application.yml`: `oinkoink.auth`(JWT 비밀·만료, 카카오 base-url·client-id)와 `oinkoink.kakao` 설정 블록. 값은 환경 변수 주입(`${...}`), 비밀은 기본값 없이.
- `.env.example`, `compose.yaml`: `JWT_SECRET`, `KAKAO_CLIENT_ID`(및 필요 시 `KAKAO_CLIENT_SECRET`) 자리 추가(실제 값은 비움).

### 2. DB — Refresh 토큰 저장소 (신규 마이그레이션, 담당자 승인 대상)

- `backend/src/main/resources/db/migration/V<ts>__create_refresh_token.sql`: `housing.refresh_token` 생성. 컬럼: `refresh_token_id`(PK, IDENTITY), `member_id`(FK → member), `token_hash`(SHA-256, UNIQUE), `device_id`(nullable, 관찰용), `expires_at`, `revoked_at`(nullable), `created_at`. 같은 파일에서 `GRANT SELECT,INSERT,UPDATE,DELETE ... TO backend`.
- `AGENTS.md`/`V202610301100` 표의 "회원 테이블" 개수 주석과 어긋나지 않게, 새 테이블 GRANT는 신규 마이그레이션에만 둔다(기존 머지된 파일은 수정 금지).
- `DbRolePermissionTest`에 `refresh_token` 기대 권한 추가.

### 3. member 도메인 — 인증 업무

- `domain/member/domain/entity/Member.java`: `housing.member` 매핑 엔티티(읽기+필요한 필드). 신규 가입은 -167 소관이므로 여기서는 조회·온보딩 완료 판정 중심. `package-info.java`(@NullMarked).
- `domain/member/domain/entity/RefreshToken.java`: `housing.refresh_token` 매핑 엔티티. 발급·회전·폐기 상태 규칙(만료/폐기 검사)을 도메인에 둔다.
- `domain/member/infrastructure/persistence/MemberRepository.java`: `findByKakaoSubject`.
- `domain/member/infrastructure/persistence/RefreshTokenRepository.java`: `findByTokenHash`, 회전/폐기용 메서드.
- `domain/member/infrastructure/client/`: `KakaoAuthClient`(인가 코드/액세스 토큰 → 카카오 회원 번호 조회). 계약 DTO는 infrastructure에, 카카오 호출 실패는 전용 예외로.
- `domain/member/infrastructure/config/`: 카카오·RestClient 전용 설정(`global`이 아니라 모듈 설정).

### 4. 토큰 발급·검증 (application + 전용 컴포넌트)

- `domain/member/application/AuthService.java`: 사용 사례 조율 — 카카오 로그인(신규 분기=가입용 임시 토큰 발급, 기존 분기=Access+Refresh 발급 + 온보딩 여부), 재발급(회전), 로그아웃(폐기).
- JWT 발급·파싱 컴포넌트(Access 토큰, 가입용 임시 토큰). 가입용 임시 토큰은 "가입만 허용"하는 짧은 수명 토큰(용도 claim 구분).
- Refresh 토큰은 불투명 난수(저장은 해시). 기기별 별도 행 → 다기기 동시 로그인·개별 로그아웃 자연 지원.
- application dto(request/response): 로그인/재발급/로그아웃 요청·응답. `package-info.java`(@NullMarked).

### 5. Spring Security 설정 + 공통 오류

- `global/config/SecurityConfig.java`: `SecurityFilterChain`. 공개 경로 = 로그인·재발급·가입(-167)·health·Swagger/api-docs. 그 외 `/api/**`는 인증 필요. 세션 STATELESS, CSRF off(토큰 기반).
- `global/security/JwtAuthenticationFilter.java`: `Authorization: Bearer` 검증 → `SecurityContext`에 member 식별자 설정. 만료/위조는 통과시키되 EntryPoint가 응답.
- `global/security/`(또는 global/error 연계) `AuthenticationEntryPoint`(401)·`AccessDeniedHandler`(403): `ApiResponse.failure(ApiError...)` JSON으로 -53 형식 유지.
- `global/error/ErrorCode.java`: `UNAUTHORIZED`(401), `TOKEN_EXPIRED`(401 또는 코드 구분), `FORBIDDEN`(403) 추가. 카카오/가입필요 등 업무 상태는 오류가 아닌 성공 응답 data로 표현.
- 관리 포트(8090) actuator/health가 Security 추가 후에도 그대로 열리는지 확인(별도 management context).

### 6. presentation

- `domain/member/presentation/AuthController.java` + `AuthApi.java`(Swagger 계약): `POST /api/auth/kakao/login`, `POST /api/auth/token/refresh`, `POST /api/auth/logout`. 응답은 `ApiResponse`로 래핑(ADR 0002). `package-info.java`.
- 로그인 성공(기존) 응답: `accessToken`, `refreshToken`, `onboardingCompleted`. 신규: `status=SIGNUP_REQUIRED` + `signupToken`.

### 7. 테스트

- `AuthService`/토큰 컴포넌트 단위 테스트: 신규/기존 분기, 토큰 만료·재발급(회전), 로그아웃 후 재발급 실패, 카카오 클라이언트 모킹.
- Security 통합 테스트(webmvc-test + security-test): 공개 경로 허용, 보호 경로 401(공통 형식), 만료 토큰 401.
- `DbRolePermissionTest`·`FlywayMigrationTest`에 새 테이블 반영.

## 검증 — 단계 → 확인 방법

- 최신 반영: `git fetch origin && git rebase origin/develop`.
- 전체 로컬 검사 1회(Testcontainers로 PostgreSQL 필요): `backend/`에서 `./gradlew check`(= NullAway 포함 compileJava + checkstyle(maxWarnings=0) + test). 실제 태스크명은 `backend/README.md` 검사 명령에서 재확인 후 실행.
- Swagger(`/api/**` 포함)에 auth 3개 API가 계약대로 노출되는지 확인.
- 카카오 실호출은 모킹(실제 카카오 키 없이 테스트 통과).

## 하지 않을 것

- 회원가입·약관·민감정보 동의 저장(-167), 온보딩 프로필 저장/조회(-168), 계정 삭제(-248)·개인정보 내보내기(-245) 구현.
- 기존 판정 API의 `X-User-Id` → JWT 전환(열린 질문 2 참고).
- FE H1 화면 구현(-193).
- Redis 등 새 인프라 도입(토큰 저장은 기존 PostgreSQL 사용).

## 열린 질문

1. **Refresh 토큰 저장 방식**: PostgreSQL에 `housing.refresh_token` 신규 테이블(마이그레이션 + GRANT + DB 담당자 승인)로 진행하는 것을 제안한다. "로그아웃 후 재발급 실패"·기기별 폐기를 서버 상태 없이 만들 수 없어 저장소가 필요하다. 이 방향으로 괜찮은지(= DB 스키마 변경을 이 티켓에 포함) 확인 필요.
2. **기존 판정 API 처리**: 판정 API는 아직 `X-User-Id`(임시) 기반이다. 이번엔 `/api/notices/**`를 당분간 공개 경로로 두어 깨지지 않게 하고(또는 `X-User-Id` 유지한 채 인증 예외 처리), JWT 전환은 후속 티켓으로 둘지 확인 필요. 제안: 당분간 화이트리스트로 두고 후속에서 전환.
3. **JWT 라이브러리**: `jjwt`(HS256 대칭키) 제안. `spring-boot-starter-oauth2-resource-server`(Nimbus)를 팀 표준으로 쓰는 선호가 있으면 알려달라.
4. **카카오 입력 형태**: FE에서 인가 코드(authorization code)를 받아 서버가 토큰 교환까지 할지, 액세스 토큰을 받아 사용자 정보만 조회할지. 제안: 인가 코드 교환(서버가 `KAKAO_CLIENT_SECRET` 보관). FE(-193) 합의 필요.
5. **API 경로·필드 네이밍**: `-125`는 완료지만 실제 계약 JSON이 레포에 없고 FE 인증 코드도 없다. 위 제안 경로/필드로 확정해도 되는지(이후 -193·-167이 이를 따름) 확인 필요.
