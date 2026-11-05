# S15P31A303-471 — [BE][USR] 카카오 로그인 트랜잭션 내 외부 호출로 DB 커넥션 선점 수정

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-471
- 브랜치: `fix/S15P31A303-471-kakao-login-transaction` (develop 기준)
- 완료 기준:
  - [ ] `kakaoLogin`에서 카카오 외부 호출이 트랜잭션 밖에서 실행된다(DB 작업만 트랜잭션 경계 안).
  - [ ] 카카오 호출 구간 동안 활성 트랜잭션/커넥션이 없음을 테스트로 검증한다.
  - [ ] 기존 동작·응답 계약(신규→가입필요, 기존→토큰 발급, 예외 매핑)에 회귀가 없다.
  - [ ] 기존 테스트가 통과한다.

## 왜 필요한가

`AuthService.kakaoLogin`은 `@Transactional`이라 메서드 진입 시 Hikari 커넥션을 선점한다. 그런데 첫 동작은 DB를 쓰지 않는 카카오 서버 호출(토큰 교환·사용자 조회, 각 connect 2s·read 5s)이다. 카카오 응답을 기다리는 동안(최악 ~14초) 커넥션 1개를 붙잡는다.

Hikari 풀 크기를 정하지 않아 기본값 10개이므로, 카카오 지연 중 동시 로그인이 몰리면 로그인과 무관한 API까지 커넥션을 대기한다. 원인은 Hibernate 7.4.13이 `provider_disables_autocommit` 미설정 기본값에서 트랜잭션 시작 시 `setAutoCommit(false)`를 위해 커넥션을 먼저 획득하기 때문이다.

같은 클래스의 `signup`/`register`는 이미 `@Transactional` 없이 "읽기 → repository 단위 저장"만 하고, 회원 저장 같은 다중 쓰기만 `MemberSignupWriter`(별도 `@Transactional` 빈)에 위임한다. `kakaoLogin`도 같은 방식으로 맞춘다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/member/application/AuthService.java`
  - `kakaoLogin`의 `@Transactional`을 제거한다.
  - 근거: 메서드의 DB 작업은 `refreshTokenRepository.save(...)` 단일 쓰기뿐이다(기존 회원 경로). 이 `save`는 Spring Data repository 자체 트랜잭션으로 짧게 커넥션을 획득·반납한다. 신규 회원 경로는 DB 쓰기가 없다. 따라서 메서드 수준 트랜잭션이 없어도 로그인 의미(읽기+단일 쓰기의 원자성 불필요)가 유지되고, 카카오 호출 구간에는 커넥션을 잡지 않는다.
  - `authenticatedResponse`/`issueRefreshToken` 등 호출 흐름과 응답 계약은 그대로 둔다.

- `backend/src/test/java/com/oinkoink/domain/member/application/AuthServiceTest.java` (또는 신규 테스트)
  - 카카오 클라이언트 호출 시점에 활성 트랜잭션이 없음을 검증하는 테스트를 추가한다.
  - 방식: `KakaoAuthClient`를 스텁/스파이로 두고, `fetchKakaoSubject` 호출 시점에 `TransactionSynchronizationManager.isActualTransactionActive()`가 `false`임을 단언한다. (가벼운 단위 검증. 무거운 Hikari 활성 커넥션 카운트 측정은 열린 질문 참고.)

## 검증 — 단계 → 확인 방법

- 최신 develop 반영 → `git fetch origin`, `git rebase origin/develop`
- 백엔드 로컬 검사 1회 실행 → `backend/README.md`의 검사 명령 확인 후 실행(Gradle 테스트/빌드/정적 검사). 실제 명령은 README·Gradle 설정에서 확인하고 지어내지 않는다.
- 새 테스트가 카카오 호출 시점 트랜잭션 비활성을 검증 → 테스트 통과
- 기존 `AuthServiceTest` 회귀 없음 → 테스트 통과

## 하지 않을 것

- `signup`/`register`/`passwordLogin`/`refresh`/`logout` 등 다른 메서드의 트랜잭션 경계 변경.
- 전역 설정 변경(`hibernate.connection.provider_disables_autocommit`, Hikari 풀 크기·auto-commit 등). 이번 범위는 `kakaoLogin` 구조 변경에 한정한다.
- 카카오 클라이언트의 타임아웃·재시도·계약 DTO 변경.
- 응답 JSON·상태 코드·예외 매핑 변경.

## 열린 질문

- **브랜치 처리(블로킹):** 현재 `feat/S15P31A303-470-credential-signup` 브랜치에 미커밋 470 작업(AuthService.java 포함 8개 파일)이 있다. 이 상태로 전환하면 471 브랜치에 470 변경이 섞인다. 470 작업을 먼저 커밋/stash한 뒤 develop에서 471 브랜치를 따야 한다. 어떻게 처리할지 결정 필요.
- **커넥션 검증 수준:** 위 "트랜잭션 비활성 단언"(가벼움)으로 충분한지, 아니면 제보에서처럼 Testcontainers + HikariPoolMXBean로 호출 중 활성 커넥션 0개를 실측하는 테스트(무거움, 신규 인프라)까지 넣을지.
