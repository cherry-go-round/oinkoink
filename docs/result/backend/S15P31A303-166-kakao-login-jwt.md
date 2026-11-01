# S15P31A303-166 — [BE][COM] 카카오 로그인·JWT 인증 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-166
- 브랜치: `feat/S15P31A303-166-kakao-login-jwt`
- 계획서: [docs/plan/backend/S15P31A303-166-kakao-login-jwt.md](../../plan/backend/S15P31A303-166-kakao-login-jwt.md)
- 한 줄 요약: 카카오 로그인(신규→가입 필요 / 기존→토큰)·토큰 재발급·로그아웃 API와 Spring Security JWT 인증 필터, 기기별 Refresh 토큰 저장소를 추가했다. `./gradlew build` 통과.

## 2. 구조

- 설정·의존성
  - `backend/build.gradle`: `spring-boot-starter-security`, `jjwt`(api/impl/jackson 0.12.6), 테스트용 `spring-boot-starter-security-test` 추가. "Security는 기능 티켓에서 추가" 주석을 Batch만 남기도록 수정.
  - `backend/src/main/resources/application.yml`: `oinkoink.auth`(JWT 비밀·만료), `oinkoink.kakao`(토큰·사용자 주소·키) 블록. 비밀값은 기본값 없이 환경 변수 주입.
  - `backend/src/test/resources/application-test.yml`: 테스트용 가짜 JWT 비밀·카카오 설정.
  - `.env.example`, `compose.yaml`: `JWT_SECRET`, `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET` 추가.
- DB
  - `backend/src/main/resources/db/migration/V202611012130__create_refresh_token.sql`: `housing.refresh_token` 생성 + `backend` 전용 GRANT.
  - `DbRolePermissionTest`에 `refresh_token` 기대 권한 추가.
- member 도메인(`com.oinkoink.domain.member`)
  - `domain/entity`: `Member`(로그인 조회·온보딩 판정), `RefreshToken`(발급·회전·폐기 규칙).
  - `infrastructure/persistence`: `MemberRepository`, `RefreshTokenRepository`.
  - `infrastructure/client`: `KakaoAuthClient`(인가 코드→회원 번호), `KakaoApiException`, `dto/KakaoTokenResponse`·`KakaoUserResponse`.
  - `infrastructure/config`: `KakaoProperties`, `KakaoClientConfig`.
  - `application`: `AuthService`, 요청·응답 DTO(`dto/request`·`dto/response`), 예외 3종.
  - `presentation`: `AuthApi`(Swagger 계약), `AuthController`, `AuthExceptionHandler`.
  - 빈 계층의 `.gitkeep` 4개 제거.
- global
  - `global/security`: `JwtProvider`, `JwtProperties`, `JwtAuthenticationFilter`, `RestAuthenticationEntryPoint`, `RestAccessDeniedHandler`, `SecurityErrorWriter`.
  - `global/config/SecurityConfig`: actuator 공개 체인 + API 인증 체인.
  - `global/error/ErrorCode`: `UNAUTHORIZED`·`TOKEN_EXPIRED`·`FORBIDDEN` 추가.
- 문서: ADR 0005 추가·목록 갱신, `domain/README.md` member 상태 갱신, `OpenApiDocumentationTest` 경로 수 갱신.

## 3. 코드

- **API 계약**(FE·-167이 따를 초안): `POST /api/auth/kakao/login`(인가 코드 → 신규 `SIGNUP_REQUIRED`+`signupToken` / 기존 `AUTHENTICATED`+`accessToken`·`refreshToken`·`onboardingCompleted`), `POST /api/auth/token/refresh`, `POST /api/auth/logout`. 응답은 ADR 0002대로 Controller가 `ApiResponse`로 명시 래핑.
- **토큰 설계**(ADR 0005): Access는 상태 없는 JWT(HS256), `type` claim으로 가입용 임시 토큰과 구분. Refresh는 불투명 난수(32바이트)를 발급하고 DB에는 SHA-256 해시만 저장. 기기마다 별도 행이라 다기기 동시 로그인이 자연히 되고, 로그아웃은 해당 행 폐기, 재발급은 이전 행 폐기 후 새 행으로 회전한다.
- **온보딩 완료 판정**: `Member.isOnboardingCompleted()` = `profile_completed_at`(기존 스키마) 존재 여부. 신규 가입·프로필 저장은 -167·-168 소관이라 `Member`는 로그인에 필요한 필드만 매핑했다(Hibernate `validate`는 매핑한 컬럼만 검사).
- **공통 오류 경계**: 인증 필터 단계의 401/403은 `GlobalExceptionHandler`(@RestControllerAdvice)가 닿지 않으므로, `RestAuthenticationEntryPoint`·`RestAccessDeniedHandler`가 `SecurityErrorWriter`로 같은 `success/error` 형식과 `ApiErrorLogger` 로깅을 재사용한다. 만료 토큰은 필터가 요청 속성으로 표시해 `TOKEN_EXPIRED` 코드로 내린다(FE 재발급 유도).
- **공개/보호 경로**: `SecurityConfig`가 두 개의 `SecurityFilterChain`을 둔다. actuator는 `EndpointRequest.toAnyEndpoint()` 공개(관리 포트·Prometheus 수집 유지, -289). API 체인은 `/api/auth/**`·Swagger·`/api/notices/**`를 공개하고 나머지 `/api/**`는 인증. 판정 API는 아직 임시 `X-User-Id`를 쓰므로 공개로 두고 JWT 전환은 후속 티켓으로 미뤘다(계획 열린 질문 2, 승인됨).
- **카카오 호출**: 인가 코드를 토큰으로 교환한 뒤 사용자 정보에서 회원 번호를 읽는다(서버가 `client_secret` 보관). 4xx(인가 코드 오류)는 로그인 실패(401), 연결·그 밖의 오류는 일시적 장애(503)로 구분한다. 테스트는 클라이언트를 모킹한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (= compileJava[NullAway] + checkstyleMain/Test + test + assemble) | 성공. 143개 테스트 통과 |
| `JwtProviderTest` | 발급·검증 라운드트립, 가입용 토큰 거부, 만료·위조 처리 통과 |
| `AuthServiceTest` | 신규/기존 분기, 토큰 회전, 로그아웃 후(폐기) 재발급 실패, 만료·미존재 토큰 거부, 카카오 실패 분류 통과 |
| `AuthControllerTest` | 응답 JSON·입력 검증(빈 코드 400)·업무 예외 매핑(401) 통과 |
| `SecurityConfigTest`(전체 컨텍스트) | 보호 경로 토큰 없음 401(UNAUTHORIZED)·유효 토큰 통과(404)·만료 토큰 401(TOKEN_EXPIRED)·공개 문서 200 통과 |
| `DbRolePermissionTest`·`FlywayMigrationTest` | 새 `refresh_token` 테이블·권한·마이그레이션 반영 통과 |
| `OinkoinkApplicationTests` | Security 추가 후에도 actuator `/actuator/health` 200·원형 응답 유지 확인 |

- 생략·실행 불가 항목과 이유: 없음. 카카오 실호출은 모킹으로 대체(요구사항). FE H1 실연동은 -193(FE 미구현)에서 확인.
- 최신 기준 브랜치 반영 여부: 미반영. 커밋 직전(확인 지점 2 이후) `git fetch origin && git rebase origin/develop`로 반영하고 영향받는 검사를 다시 수행할 예정.
- 로컬 Docker는 Colima를 사용해 Testcontainers 실행에 `DOCKER_HOST=unix://~/.colima/default/docker.sock`, `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`을 지정했다. CI는 자체 Docker를 사용한다.

## 5. 남은 것·위험

- 미충족 완료 기준: "FE H1 화면이 실 API로 동작"은 FE(-193)가 미구현이라 이 티켓에서 확인 불가. 이 티켓은 계약·Swagger 문서·테스트까지 책임지고 화면 연동 확인은 -193에 넘긴다. 그 외 완료 기준(로그인·재발급·로그아웃·인증 필터·공통 오류·비밀값 주입·테스트)은 충족.
- 남은 작업·위험:
  - 판정 API(`/api/notices/**`)는 아직 공개(임시 `X-User-Id`). JWT 전환은 후속 티켓 필요(ADR 0005).
  - 만료·폐기된 `refresh_token` 행의 주기적 정리(배치 삭제)는 후속 과제.
  - `-167`(가입)이 `Member` 생성 시 스키마의 나머지 NOT NULL 컬럼을 채워야 한다. 현재 `Member` 엔티티는 로그인 조회용 부분 매핑이다.
- 전달 상태: 로컬 커밋·push·MR·머지 모두 미수행. 커밋은 확인 지점 2에서 별도 허락을 받는다. DB 스키마·공용 코드(Security) 변경이라 머지 시 **담당자 승인 대상**이다(사람이 머지).
