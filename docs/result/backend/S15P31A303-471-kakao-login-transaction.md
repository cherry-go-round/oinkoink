# S15P31A303-471 — [BE][USR] 카카오 로그인 트랜잭션 내 외부 호출로 DB 커넥션 선점 수정

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-471
- 브랜치: `fix/S15P31A303-471-kakao-login-transaction` (develop 기준)
- 계획서: [docs/plan/backend/S15P31A303-471-kakao-login-transaction.md](../../plan/backend/S15P31A303-471-kakao-login-transaction.md)
- 한 줄 요약: `AuthService.kakaoLogin`에서 `@Transactional`을 제거해, DB를 쓰지 않는 카카오 외부 호출 구간에 DB 커넥션을 선점하지 않도록 했다.

## 구조

- 변경: `backend/src/main/java/com/oinkoink/domain/member/application/AuthService.java` — `kakaoLogin`의 메서드 트랜잭션 제거 및 사유 Javadoc 추가.
- 추가: `backend/src/test/java/com/oinkoink/domain/member/application/KakaoLoginTransactionBoundaryTest.java` — 카카오 호출 시점의 트랜잭션 비활성을 검증하는 통합 테스트.

## 코드

- `kakaoLogin`에서 `@Transactional`을 제거했다. 메서드 트랜잭션이 있으면 Spring 프록시가 메서드 시작에 트랜잭션을 열고, 이때 Hibernate(7.4.13, `provider_disables_autocommit` 미설정)가 `setAutoCommit(false)`를 위해 커넥션을 선점한다. 그 결과 DB를 쓰지 않는 첫 동작(카카오 토큰 교환·사용자 조회, 각 connect 2s·read 5s)을 기다리는 동안 커넥션 1개를 붙잡는다.
- 제거해도 안전한 근거: 메서드의 DB 작업은 기존 회원 경로의 Refresh 토큰 `save` 단일 쓰기뿐이고, 이 `save`는 Spring Data repository 자체 트랜잭션으로 짧게 처리된다. 신규 회원 경로는 DB 쓰기가 없다. 읽기(`findByKakaoSubject`)와 단일 쓰기 사이의 원자성은 로그인 의미상 필요하지 않다. 응답에 쓰는 `member.getMemberId()`·`member.isOnboardingCompleted()`는 지연 로딩이 아닌 단순 필드 접근이라 영속 컨텍스트 밖에서도 안전하다. 같은 클래스의 `signup`과 동일한 방식이다.
- 다른 `@Transactional` 메서드(`passwordLogin`, `signup` 계열 writer, `refresh`, `logout`)는 그대로 두었고, 애너테이션 import도 그대로 쓰인다.
- 테스트는 프록시된 실제 빈이 필요하므로 `@SpringBootTest` 통합 테스트로 작성했다. 순수 단위 테스트(`AuthServiceTest`)는 Spring 프록시가 없어 트랜잭션 자체가 없고, 이 경계를 검증할 수 없다. 테스트는 `KakaoAuthClient`를 `@MockitoBean`으로 대체해 `fetchKakaoSubject` 호출 시점의 `TransactionSynchronizationManager.isActualTransactionActive()`를 캡처하고 `false`임을 단언한다. (수정 전 코드에서는 `true`가 되어 실패하므로 회귀를 잡는다.)

## 검증 결과

- `./gradlew build` (lint `checkstyleMain/Test` + NullAway `compileJava` + `test` + `assemble`): **BUILD SUCCESSFUL in 1m 4s** (exit 0). develop(`488e4d2`) 최신 반영 상태에서 실행.
- 신규 테스트 `KakaoLoginTransactionBoundaryTest.kakaoCallRunsOutsideTransaction()`: 실행됨(tests=1, skipped=0, failures=0). 카카오 호출 시점 트랜잭션 비활성(`isActualTransactionActive() == false`) 단언 통과.
- 기존 `AuthServiceTest` 및 member 통합 테스트 회귀 없음(전체 `test` 태스크 통과).

## 남은 것·위험

- 전역 설정(`hibernate.connection.provider_disables_autocommit`, Hikari 풀 크기·auto-commit)은 이번 범위에서 바꾸지 않았다. 커넥션 선점 자체는 `kakaoLogin`에서만 해소된다.
- 커넥션 검증 수준은 "트랜잭션 비활성 단언"으로 두었다. Testcontainers + HikariPoolMXBean로 호출 중 활성 커넥션 0개를 실측하는 테스트는 넣지 않았다(필요 시 후속).
- 개발 서버 `backend.env`의 `SPRING_DATASOURCE_HIKARI_*` 설정 여부는 저장소에서 확인 불가(`.env` 커밋 금지).
- 전달 상태: 미커밋·미push·미머지. 머지는 사람이 한다.
