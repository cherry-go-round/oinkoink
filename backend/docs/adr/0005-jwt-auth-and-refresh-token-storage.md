# ADR 0005: JWT Access 토큰과 DB 저장 Refresh 토큰(기기별)으로 인증

- 상태: Accepted
- 날짜: 2026-11-01
- 관련 티켓: [S15P31A303-166](https://ssafy.atlassian.net/browse/S15P31A303-166)
- 대체 관계: 없음. ADR 0002의 공통 응답 계약을 인증 오류에도 적용한다.

## 배경

카카오 로그인(1종)으로 회원을 식별하고 이후 보호 API가 쓸 인증을 처음 도입한다(COM-01, 결정 21·44). 요구사항은 자동 로그인 유지, 다기기 동시 로그인, 로그아웃 시 해당 기기의 재발급 차단이다. 토큰 저장 방식과 상태 관리를 정해야 한다. Security 의존성은 지금까지 의도적으로 빼 두었고(넣으면 전면 차단 자동 설정이 켜짐), 기존 판정 API는 인증 도입 전 임시 헤더 `X-User-Id`를 쓴다.

## 결정

- **Access 토큰은 상태 없는 JWT(HS256 대칭키)**로 발급·검증한다. subject는 내부 회원 번호, `type` claim으로 용도(access/signup)를 구분한다. 서명 비밀값은 환경 변수로만 주입한다.
- **Refresh 토큰은 불투명 난수**로 발급하고 **DB(`housing.refresh_token`)에 SHA-256 해시만 저장**한다. 원문은 발급 응답으로만 전달하고 저장하지 않는다. 기기마다 별도 행이라 다기기 동시 로그인을 자연히 허용하고, 로그아웃은 해당 행을 폐기(`revoked_at`)하며, 재발급은 이전 행을 폐기하고 새 행으로 회전한다.
- **인증은 Spring Security `SecurityFilterChain` + 커스텀 JWT 필터**로 적용한다. 공개 경로(로그인·가입·재발급·health·Swagger)만 열고 그 밖의 `/api/**`는 인증을 요구한다. 인증·인가 실패는 `AuthenticationEntryPoint`·`AccessDeniedHandler`에서 공통 응답(-53)으로 내린다(필터 경계는 `@RestControllerAdvice`가 닿지 않기 때문).
- **기존 판정 API(`/api/notices/**`)는 당분간 공개 경로**로 두고, JWT 전환은 후속 티켓으로 미룬다. 지금 전환하면 임시 `X-User-Id` 계약을 함께 바꿔야 해 범위가 커진다.

## 검토한 대안과 이유

| 대안 | 검토 결과 |
| --- | --- |
| Refresh 토큰도 JWT(상태 없음) | 발급은 단순하지만 로그아웃·기기별 폐기를 서버에서 보장할 수 없다. "로그아웃 후 재발급 실패" 요구를 못 지켜 제외했다. |
| Refresh 토큰을 Redis 등 별도 저장소 | 폐기·회전에 적합하지만 현재 스택에 없는 인프라를 도입해야 한다. 이미 쓰는 PostgreSQL로 충분해 제외했다. |
| Refresh 토큰 원문 DB 저장 | 조회는 쉽지만 DB 유출 시 그대로 재사용된다. 해시만 저장하고 제시된 토큰을 해시해 비교한다. |
| 세션 기반(JSESSIONID) | 서버 세션 상태·확장성 부담이 있고 모바일/다기기 토큰 모델과 맞지 않아 제외했다. |
| actuator까지 인증 적용 | 관리 포트는 서버 안에서만 열리고 Prometheus 수집(-289)이 그대로 동작해야 한다. actuator 전용 체인으로 공개를 유지했다. |

## 결과

- 보호 API는 상태 없는 JWT로 검증되어 수평 확장이 쉽고, Refresh 토큰은 DB 행 단위로 폐기·회전·다기기를 다룬다. 인증 오류도 다른 API와 같은 `success/error` 형식으로 내려 FE 분기가 일관된다. 만료 토큰은 `TOKEN_EXPIRED`로 구분해 FE가 재발급하도록 한다.
- 비용: Refresh 토큰 발급·재발급마다 DB 쓰기가 생긴다. `refresh_token`은 DB 스키마 변경이라 마이그레이션·권한(backend 전용)과 담당자 승인이 필요하다. 만료·폐기된 토큰 행의 정리(배치 삭제)는 후속 과제로 남는다.
- 판정 API가 공개로 남아 있어, 인증 적용 완료는 판정 API의 JWT 전환 티켓까지 이어진다.

## 재검토 조건

- 토큰 폐기 목록이 커져 DB 조회·정리 비용이 문제가 되거나, 다중 인스턴스에서 토큰 상태 공유에 더 빠른 저장소가 필요해진다.
- 소셜 로그인이 1종을 넘어 공급자별 처리·클레임이 늘어난다.
- 판정 API를 포함한 모든 보호 API의 인증 방식을 통일해 공개 경로 예외를 없앨 때.

## 참고 자료

- [Spring Security — Architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html): SecurityFilterChain과 필터 경계의 예외 처리를 참고했다.
- [OWASP — JSON Web Token for Java Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html): 대칭키 서명·만료·저장 위험을 참고했다.
