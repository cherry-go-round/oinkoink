# S15P31A303-52 — 테스트 환경 구성 (application-test.yml, Testcontainers PostgreSQL)

## 1. 머리말

- 티켓: [S15P31A303-52](https://ssafy.atlassian.net/browse/S15P31A303-52)
- 브랜치: `chore/S15P31A303-52-test-env`
- 계획서: [S15P31A303-52-test-env.md](../../plan/backend/S15P31A303-52-test-env.md)
- 한 줄 요약: 모든 테스트가 커밋된 `application-test.yml`(test 프로필)을 쓰고, DB가 필요한 테스트는 Testcontainers로 띄운 PostgreSQL 18.6에 붙게 했다. 샘플 통합 테스트가 로컬에서 통과했고, 앱 jar에는 DB 부품이 들어가지 않는다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `backend/build.gradle` | 테스트 범위에 `spring-boot-starter-jdbc`·`spring-boot-testcontainers`·`testcontainers-postgresql`·PostgreSQL 드라이버 추가, `test` 작업에 `spring.profiles.active=test` |
| `backend/src/test/resources/application-test.yml` | 신규. 테스트 전용 설정, 값마다 이유 주석, 테스트 DB 가짜 계정 |
| `backend/src/test/java/com/oinkoink/support/TestcontainersConfiguration.java` | 신규. 테스트용 PostgreSQL 컨테이너 + `@ServiceConnection` |
| `backend/src/test/java/com/oinkoink/support/DatabaseConnectionTest.java` | 신규. 샘플 통합 테스트 |
| `backend/src/test/java/com/oinkoink/OinkoinkApplicationTests.java` | `@Import(TestcontainersConfiguration.class)` 추가 |
| `backend/README.md` | "테스트" 절 추가 (Docker 필수, 파일 구조, 규칙) |

## 3. 코드

- **테스트 범위에만 DB 부품**: 앱(`implementation`)에 JDBC를 넣으면 DataSource 자동 설정이 켜져 DB가 없는 개발 서버에서 백엔드가 뜨지 않고 자동 배포(78)가 되돌려진다. 그래서 `testImplementation`·`testRuntimeOnly`에만 넣었다. 앱용 DB 의존성은 S15P31A303-55.
- **test 프로필 기본 적용**: `build.gradle`의 `test` 작업이 `spring.profiles.active=test`를 켠다. 테스트마다 `@ActiveProfiles`를 붙이다 빠뜨려 실제 설정으로 돌아가는 일을 막는다.
- **`application-test.yml`**: 앱 이름 `backend-test`(로그 구분), 배너 끔(로그 정리), DB 접속 정보는 쓰지 않음(`@ServiceConnection`이 컨테이너 주소를 넣음 → 각자 PC DB·`.env`에 기대지 않음). 테스트 DB 이미지·DB 이름·계정·**가짜 비밀번호 `test-only-password`**를 `oinkoink.test.postgres.*`로 두고 이유를 주석으로 달았다. 외부 서비스 키가 생기면 같은 파일에 `test-only-...` 가짜 값을 넣는 규칙도 적었다.
- **TestcontainersConfiguration**: 위 설정값으로 `PostgreSQLContainer`를 만들고 `@ServiceConnection`으로 `spring.datasource.*`를 자동 연결한다. 같은 설정을 쓰는 테스트는 Spring 컨텍스트 캐시로 컨테이너를 재사용한다(두 번째 테스트 0.44초).
- **DatabaseConnectionTest**: `JdbcClient`로 `show server_version`, `select current_user`를 실행해 PostgreSQL 18과 테스트 계정 `oinkoink_test`로 붙었는지 확인한다. 로컬 DB가 아니라 테스트 컨테이너에 붙었다는 증거다.
- **OinkoinkApplicationTests**: 테스트 클래스패스에 JDBC가 생겨 컨텍스트가 DB를 찾으므로 같은 설정을 가져온다.
- **Docker 없을 때 건너뛰지 않음**: CI에서 Docker 설정이 깨졌을 때 "건너뜀"으로 통과해 버리는 것을 막기 위해 실패하게 두고, README에 Docker 필수를 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 실행 전 `docker ps` (로컬 `oinkoink-local-postgres`) | 없음 — 로컬 DB 없이 시험 |
| `./gradlew checkstyleMain checkstyleTest test` (Docker Desktop 켬) | `BUILD SUCCESSFUL` 약 37초 |
| 테스트 리포트 | `OinkoinkApplicationTests` 1개 통과(24.5초, 이미지 다운로드 포함), `DatabaseConnectionTest` 1개 통과(0.44초), 건너뜀 0 |
| 테스트 로그 | `Creating container for image: postgres:18.6`, `Container postgres:18.6 started in PT1.98S` |
| 테스트 후 `docker ps -a --filter ancestor=postgres:18.6` | 0개 (컨테이너 정리됨) |
| `./gradlew bootJar` 후 jar 안 `postgresql`·`spring-jdbc`·`testcontainers`·`HikariCP` | 0개 (앱에 DB 부품 없음) |
| `./gradlew bootRun --args='--server.port=18082'` → `/actuator/health` | `UP`, Java 25.0.4.1, DataSource·Hikari 로그 없음 |
| CRLF 검사 | 없음 |

- 생략·실행 불가 항목과 이유:
  - **CI 실행**: push 전. push 후 `be-test`가 dind 안에서 PostgreSQL을 띄워 통과하는지 확인해야 한다(S15P31A303-75에서 넘긴 "CI Testcontainers 실행 확인" 포함).
  - **Docker가 꺼진 상태의 실패 메시지**: 로컬 Docker Desktop에 다른 프로젝트 컨테이너가 돌고 있어 끄지 않았다.
  - 로컬 PATH의 `java`가 21이라 `java -jar`로는 앱 jar(Java 25)를 실행할 수 없어 `bootRun`(toolchain Java 25)으로 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(AI 43·50 머지 포함)에서 분기.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - "샘플 통합 테스트 1개 통과 (로컬·CI)": 로컬 통과, **CI는 push 후 확인**.
- 남은 작업·위험:
  - BE 팀원 PC에 Docker Desktop이 꺼져 있으면 `./gradlew test`·`build`가 실패한다(README에 명시). 팀 공유 필요.
  - S15P31A303-55(석호)에서 앱용 JPA·Flyway를 넣을 때 이 설정(`TestcontainersConfiguration`, `application-test.yml`)을 그대로 쓰도록 공유한다. Flyway가 들어오면 테스트 DB에도 마이그레이션이 자동 적용된다.
  - `be-test`가 job마다 `postgres:18.6`(약 150MB)을 새로 받는다. 시간이 늘면 timeout(20분)을 확인한다.
- 전달 상태: 미커밋·미push·MR 없음.
