# S15P31A303-52 — 테스트 환경 구성 (application-test.yml, Testcontainers PostgreSQL)

## 티켓·완료 기준

- 티켓: [S15P31A303-52](https://ssafy.atlassian.net/browse/S15P31A303-52)
- 브랜치: `chore/S15P31A303-52-test-env`
- 완료 기준:
  - [ ] 커밋되는 application-test.yml 작성, 값마다 "왜 이 값인지" 주석
  - [ ] 비밀값은 test-only 더미 사용
  - [ ] Testcontainers로 테스트용 PostgreSQL 실행
  - [ ] 샘플 통합 테스트 1개 통과 (로컬·CI)

크기: 보통. 테스트 설정·파일 몇 개지만 이후 모든 BE 통합 테스트와 CI `be-test`가 이 위에서 돈다.

## 왜 필요한가

DB를 쓰는 테스트가 각자 PC에 설치한 DB·비밀번호에 따라 되고 안 되면, 같은 코드가 PC마다·CI에서 다르게 실패한다. 테스트마다 Testcontainers로 깨끗한 PostgreSQL을 새로 띄우고, 테스트용 설정을 저장소에 고정해 누구 PC든 CI든 같은 조건에서 돌게 한다.

## 할 일 — 파일 단위

- `backend/build.gradle`
  - **테스트 범위에만** 추가: `spring-boot-starter-jdbc`, PostgreSQL JDBC 드라이버, `spring-boot-testcontainers`, `testcontainers-postgresql`. 버전은 Boot BOM이 관리한다.
  - **앱(`implementation`)에는 넣지 않는다.** 넣으면 DB가 없는 개발 서버에서 백엔드가 뜨지 않아 자동 배포(78)가 실패한다. 앱용 DB 의존성은 S15P31A303-55에서 추가한다.
  - `test` 작업에 Spring 프로필 `test`를 기본으로 켠다 → 모든 테스트가 `application-test.yml`을 쓴다. 테스트마다 `@ActiveProfiles`를 붙이지 않아도 된다.
- `backend/src/test/resources/application-test.yml` (신규, 커밋)
  - 테스트 전용 설정. 값마다 이유 주석.
  - DB 접속 정보는 직접 쓰지 않는다 — Testcontainers가 띄운 DB의 주소·계정을 Spring이 자동으로 받는다(`@ServiceConnection`). 그래서 각자 PC의 DB·`.env`에 기대지 않는다.
  - 테스트 로그를 줄이는 설정(배너 끄기 등)과 테스트 전용임을 드러내는 앱 이름.
  - 비밀값: 지금 앱에는 외부 키(S3·TMAP·LLM 등)가 아직 없다. 생기면 이 파일에 `test-only-...` 같은 **가짜 값**을 넣는다는 규칙과 자리를 주석으로 둔다. 테스트 DB 계정도 가짜 값(`oinkoink_test` / `test-only-password`)을 쓴다.
- `backend/src/test/java/com/oinkoink/support/TestcontainersConfiguration.java` (신규)
  - `postgres:18.6`(BE 스택 버전) 컨테이너를 테스트용으로 띄우고 Spring에 연결한다. 테스트 실행 동안 한 번만 띄워 여러 테스트가 재사용한다.
- `backend/src/test/java/com/oinkoink/OinkoinkApplicationTests.java`: 위 설정을 가져오게 한 줄 추가(테스트 클래스패스에 DB 부품이 생겨 Spring이 DB를 찾기 때문).
- `backend/src/test/java/com/oinkoink/support/DatabaseConnectionTest.java` (신규) — **샘플 통합 테스트**
  - Spring을 띄우고 실제 PostgreSQL에 쿼리해서, 연결된 DB가 PostgreSQL 18이고 테스트 계정으로 접속했는지 확인한다.
- `backend/README.md`: 테스트 실행에 **Docker Desktop이 켜져 있어야 한다**는 안내와 테스트 구조 설명.

## 검증 — 단계 → 확인 방법

- 앱 영향 없음 → `./gradlew bootRun`이 지금처럼 DB 없이 뜨고 `/actuator/health` UP. `bootJar` 안에 JDBC·PostgreSQL 드라이버가 없음.
- 로컬 테스트 → Docker Desktop을 켠 상태로 `./gradlew test` 통과, 테스트 리포트에 `DatabaseConnectionTest` 통과(건너뜀 아님).
- 격리 → 로컬에 PostgreSQL을 띄우지 않은 상태(77 compose 꺼짐)에서도 통과.
- 린터 → `./gradlew checkstyleMain checkstyleTest` 통과.
- CI → push 후 `be-test`가 dind 안에서 PostgreSQL 컨테이너를 띄워 통과. job 로그에 Testcontainers가 `postgres:18.6`을 시작한 기록. (S15P31A303-75에서 넘긴 "CI Testcontainers 실행 확인"도 여기서 끝난다.)

## 하지 않을 것

- 앱용 DB 연결(JPA·Flyway·`application.yml`의 datasource): S15P31A303-55.
- JaCoCo 커버리지: 완료 기준에 없다. 필요하면 별도로.
- 테스트 DB 스키마·데이터 준비(Flyway 마이그레이션 적용): 55에서 Flyway가 들어오면 Testcontainers DB에 자동 적용된다.
- Docker 없는 PC에서 테스트를 건너뛰게 하는 처리: CI에서 실수로 건너뛰는 위험이 있어 하지 않는다. 대신 README에 Docker 필수를 적는다.

## 열린 질문

1. **로컬 테스트에 Docker 필수**: Docker Desktop이 꺼져 있으면 `./gradlew test`·`build`가 실패한다. BE 팀원 모두 Docker Desktop을 쓸 수 있는지? (77 compose도 Docker를 쓴다.) 추천: 필수로 한다.
2. **55(석호)와 순서**: 55에서 앱용 JPA·Flyway를 넣을 때 이 테스트 설정을 그대로 쓰도록 공유한다. 52를 먼저 머지하는 것을 추천.
