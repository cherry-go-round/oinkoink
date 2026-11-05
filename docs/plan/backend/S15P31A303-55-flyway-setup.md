# S15P31A303-55 — DB 마이그레이션(Flyway) 설정 및 스키마 검증

## 티켓·완료 기준

- 티켓: [S15P31A303-55](https://ssafy.atlassian.net/browse/S15P31A303-55)
- 브랜치: `chore/S15P31A303-55-flyway-setup`
- 완료 기준 (티켓 원문):
  - [ ] Flyway 설정, ERD 기반 첫 마이그레이션 작성
  - [ ] 첫 마이그레이션에 DDL 범위 포함 (ai 스키마는 S15P31A303-228 DDL 반영)
  - [ ] 테스트에서 `ddl-auto=validate`로 엔티티·스키마 불일치 검출
  - [ ] CI에서 마이그레이션 적용·검증 실행
- 이번 MR 범위: 티켓의 10/29 메모대로 **Flyway 설정만 먼저 작게** develop에 올린다. 테이블은 -228(ai 스키마), -236(판정 기록), 회원·세대구성원 티켓이 각자 마이그레이션 파일로 추가한다. 그래서 이 MR이 머지돼도 위 1·2번은 테이블이 들어올 때까지 미충족으로 남는다(열린 질문 1).

## 왜 필요한가

-228이 ai 스키마 DDL을 Flyway로 올려야 하는데 백엔드에 아직 DB 의존성이 없다(`build.gradle` 주석: "앱용 DB 의존성(JPA·Flyway·드라이버)은 S15P31A303-55에서 추가한다"). Flyway·JPA·드라이버를 넣고, 앱이 뜰 때 마이그레이션을 적용하고 엔티티와 스키마가 어긋나면 시작에 실패하도록 해 두면 이후 티켓은 SQL 파일과 엔티티만 추가하면 된다.

## 할 일 — 파일 단위

- `backend/build.gradle`
  - 앱 의존성 추가: `spring-boot-starter-data-jpa`, `spring-boot-starter-flyway`, `org.flywaydb:flyway-database-postgresql`(Flyway 10+는 PostgreSQL 지원이 별도 모듈), `runtimeOnly org.postgresql:postgresql`.
  - 테스트에만 있던 `spring-boot-starter-jdbc`·`postgresql`은 위 앱 의존성에 포함되므로 제거하고, 주석을 "DB 없이 뜨는 최소 구성" → 현재 상태로 고친다.
  - 정확한 아티팩트 이름은 Spring Boot 4.1.2 BOM에서 확인하고 버전은 BOM에 맡긴다.
- `backend/src/main/resources/application.yml`
  - `spring.jpa.hibernate.ddl-auto: validate` (Hibernate가 테이블을 만들거나 고치지 않고 검사만 한다. 개발 서버도 같음).
  - `spring.jpa.open-in-view: false` (기본값 true면 시작 시 경고가 나고, 요청 끝까지 DB 연결을 잡는다). — 열린 질문 3
  - (구현 중 추가) `spring.flyway.validate-migration-naming: true`: 기본값은 이름이 틀린 SQL 파일을 말없이 건너뛰어 테스트가 이를 잡지 못한다.
  - 접속 정보는 쓰지 않는다. 서버는 `backend.env`의 `SPRING_DATASOURCE_*`, 테스트는 Testcontainers(`@ServiceConnection`)가 넣는다.
- `backend/src/main/resources/db/migration/` (Flyway 기본 위치)
  - 이번 MR에서는 빈 폴더 유지용 `README.md`만 둔다: 파일 이름 규칙, 한 번 머지된 파일은 고치지 않는다는 규칙, 스키마(ai 등)는 각 티켓이 정한다는 안내. — 열린 질문 1·2
- `backend/src/test/java/com/oinkoink/support/FlywayMigrationTest.java` (신규)
  - 테스트 PostgreSQL에서 앱 컨텍스트를 띄워 Flyway가 실행됐고 남은(pending) 마이그레이션이 없는지 확인한다. (구현 중 변경) 테스트 DB는 매번 새로 만들어져 체크섬 검사(`validate()`)는 의미가 없어 뺐다. 머지된 파일 수정은 개발 서버 배포에서 드러난다. Hibernate `validate`는 같은 컨텍스트 시작 과정에서 실행되므로, 엔티티·스키마가 어긋나면 이 테스트(와 `OinkoinkApplicationTests`)가 시작 단계에서 실패한다.
- 로컬 실행용 (열린 질문 4, 권장안 기준)
  - `backend/src/test/java/com/oinkoink/TestOinkoinkApplication.java` (신규): `SpringApplication.from(OinkoinkApplication::main).with(TestcontainersConfiguration.class)`. `./gradlew bootTestRun`으로 테스트용 PostgreSQL을 붙여 로컬 서버를 띄운다.
- `backend/README.md`: "DB 없이 뜨는 최소 구성" 문구 갱신, 로컬 실행(`bootTestRun`), 마이그레이션 추가 방법 요약.
- `infra/db/README.md`: "백엔드가 연결할 때" 절에서 55 머지 전에 `backend.env`를 먼저 채워야 한다는 순서만 보강.
- `docs/result/backend/S15P31A303-55-flyway-setup.md`: 결과 문서.

CI(`.gitlab-ci.yml`)는 바꾸지 않는다. `be-test`가 이미 dind + Testcontainers로 `./gradlew test`를 돌리므로, 위 테스트가 CI에서 마이그레이션 적용·검증을 수행한다.

## 검증 — 단계 → 확인 방법

- 의존성 → `./gradlew dependencies --configuration runtimeClasspath`에서 flyway-core·flyway-database-postgresql·postgresql·hibernate 확인
- 마이그레이션 적용·검증 → `./gradlew test` (Docker Desktop 필요). `FlywayMigrationTest`·`OinkoinkApplicationTests`·`DatabaseConnectionTest` 통과
- validate가 실제로 잡는지 → 임시로 테스트 전용 엔티티(테이블 없음)를 만들어 컨텍스트 시작이 `Schema-validation: missing table`로 실패하는 것을 확인한 뒤 지운다. 결과 문서에 기록하고 커밋하지 않는다.
- 마이그레이션이 실제 적용되는지 → 임시 `V..__tmp.sql`로 테이블 하나를 만들어 테스트에서 `flyway_schema_history`에 기록되는지 확인 후 지운다. 커밋하지 않는다.
- lint·build → `./gradlew checkstyleMain checkstyleTest`, `./gradlew assemble`
- 로컬 실행 → `./gradlew bootTestRun` 후 `/actuator/health`가 `UP`이고 `components.db`가 보이는지
- Docker 이미지 → `docker build -t oinkoink-backend:local backend` 성공. DB 없이 `docker run`하면 시작 실패하는 것이 정상임을 결과 문서에 적는다.
- 최신화 → `git fetch origin`, `git rebase origin/develop` 후 위 검사

## 하지 않을 것

- 테이블 DDL(ai 스키마·판정 기록·회원·세대구성원)과 엔티티 작성: -228·-236·회원·세대구성원 티켓 범위.
- ai 스키마 읽기 전용 뷰·권한(-158), `spring.flyway.schemas` 등 스키마별 설정: 스키마를 실제로 만드는 티켓에서 정한다.
- 개발 서버 `backend.env`에 `SPRING_DATASOURCE_*` 넣기: 서버 파일이라 사람이 한다(아래 "머지 전 필요한 서버 작업").
- CI 설정 변경, 별도 `flyway migrate` job 추가.
- 이전 프로젝트의 `migrate diff --exit-code` 방식(스키마 diff) 도입: Hibernate `validate`로 대체한다.

## 머지 전 필요한 서버 작업 (사람)

이 MR이 머지되면 백엔드가 DB 없이는 뜨지 않는다. develop 머지 → `deploy-backend`가 새 이미지를 띄우고 health가 실패하면 이전 버전으로 되돌리고 job이 실패한다. 그래서 **머지 전에** 개발 서버에서:

1. `oinkoink-postgres`가 `healthy`인지 확인 (`infra/db/README.md`)
2. `/opt/oinkoink/env/backend.env`에 `SPRING_DATASOURCE_URL=jdbc:postgresql://postgres:5432/oinkoink`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` 추가 (권한 `ubuntu:gitlab-runner 640` 유지)

## 열린 질문

(10/30 결정) 1~4 모두 권장안으로 진행한다.

1. **이번 MR에 V1 마이그레이션을 넣을지**: (권장) 넣지 않고 빈 위치만 만든다. 첫 테이블은 -228이 올린다. 이 경우 55의 완료 기준 1·2는 테이블 티켓이 머지된 뒤 확인하고 55는 그때까지 `진행 중`으로 둔다. 다른 안: 회원·세대구성원 테이블을 이 티켓에서 이어서 만든다(ERD -57 확정 필요).
2. **마이그레이션 파일 버전 규칙**: 여러 티켓이 동시에 파일을 추가하므로 `V1`, `V2` 순번은 충돌하기 쉽다. (권장) `V<yyyyMMddHHmm>__<설명>.sql` (예: `V202610301500__create_ai_schema.sql`). 다른 안: 순번 `V1__…`을 쓰고 나중에 머지하는 사람이 번호를 올린다.
3. **`open-in-view: false`를 지금 넣을지**: (권장) 넣는다. 기능 코드가 없을 때 정하는 편이 바꾸기 쉽다. 원하지 않으면 빼고 기본값을 둔다.
4. **로컬 `bootRun` 방법**: JPA가 들어오면 DB 없이 `bootRun`이 실패한다. (권장) `bootTestRun` + Testcontainers(로컬 설치·compose 불필요, 끄면 데이터 사라짐). 다른 안: 로컬 compose로 PostgreSQL을 띄우고 `localhost:5432`에 붙는 기본값을 둔다(데이터 유지, 파일 추가 필요).
