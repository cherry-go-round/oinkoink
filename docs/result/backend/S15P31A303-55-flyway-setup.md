# S15P31A303-55 — DB 마이그레이션(Flyway) 설정 및 스키마 검증

## 1. 머리말

- 티켓: [S15P31A303-55](https://ssafy.atlassian.net/browse/S15P31A303-55)
- 브랜치: `chore/S15P31A303-55-flyway-setup`
- 계획서: [S15P31A303-55-flyway-setup.md](../../plan/backend/S15P31A303-55-flyway-setup.md)
- 한 줄 요약: 백엔드에 JPA·Flyway·PostgreSQL 드라이버를 넣었다. 앱이 시작할 때 마이그레이션을 적용하고, 엔티티·테이블 불일치와 이름이 틀린 SQL 파일은 시작 실패로 드러나게 했다. 테이블 DDL은 아직 없다(각 티켓이 추가).

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `backend/build.gradle` | 앱 의존성 `spring-boot-starter-data-jpa`, `spring-boot-starter-flyway`, `flyway-database-postgresql`, `runtimeOnly postgresql` 추가. 테스트 의존성 `spring-boot-starter-data-jpa-test`, `spring-boot-starter-flyway-test` 추가. 테스트에만 있던 `spring-boot-starter-jdbc`·`postgresql` 제거(앱 의존성에 포함) |
| `backend/src/main/resources/application.yml` | `spring.jpa.hibernate.ddl-auto: validate`, `spring.jpa.open-in-view: false`, `spring.flyway.validate-migration-naming: true` |
| `backend/src/main/resources/db/migration/README.md` | 신규. Flyway 기본 위치. 파일 이름·수정 금지·버전 충돌·스키마 규칙 |
| `backend/src/test/java/com/oinkoink/support/FlywayMigrationTest.java` | 신규. 테스트 DB에 마이그레이션이 모두 적용됐는지(pending 없음) 확인 |
| `backend/src/test/java/com/oinkoink/TestOinkoinkApplication.java` | 신규. `./gradlew bootTestRun` 진입점. Testcontainers PostgreSQL을 붙여 앱 실행 |
| `backend/README.md` | 로컬 실행을 `bootTestRun`으로 변경, "DB 마이그레이션" 절 추가, 테스트 파일 표 갱신, DB 없이 `docker run`하면 실패한다는 안내 |
| `infra/db/README.md` | "백엔드가 연결할 때"에 55 머지 **전에** `backend.env`를 채워야 한다는 순서 추가 |

CI(`.gitlab-ci.yml`)는 바꾸지 않았다. `be-test`가 이미 dind + Testcontainers로 `./gradlew test`를 돌려, 마이그레이션 적용과 엔티티 검사가 CI에서 실행된다.

## 3. 코드

- **버전 관리**: 모든 버전은 Spring Boot 4.1.2 BOM에 맡겼다(Flyway 12.4.0, Hibernate 7.4.13, PostgreSQL 드라이버 42.7.14). Flyway 10부터 PostgreSQL 지원이 `flyway-database-postgresql`로 분리돼 따로 넣었다. 테스트 starter(`-data-jpa-test`, `-flyway-test`)는 기존 `webmvc-test` 등과 같은 Boot 4의 짝 구성을 따랐다.
- **`ddl-auto: validate`를 main 설정에**: 테스트뿐 아니라 개발 서버도 엔티티와 테이블이 어긋나면 시작하지 않는다. 배포 스크립트가 health 실패 시 이전 버전으로 되돌리므로 서비스가 깨진 채 남지 않는다.
- **`validate-migration-naming: true`**: 계획서에는 없었다. Flyway 기본값은 `V..._bad.sql`처럼 이름이 틀린 파일을 말없이 건너뛰어, 테이블이 안 만들어진 채로 테스트를 통과할 수 있다(엔티티가 없는 경우). 임시 파일로 확인하고 켰다. 같은 폴더의 `README.md`는 `.sql`이 아니라 무시된다.
- **`FlywayMigrationTest`는 pending만 확인**: 처음에는 `validateWithResult()`(체크섬)도 확인했으나, 테스트 DB는 매번 비어 있어 머지된 파일을 고쳐도 테스트에서는 잡히지 않는다. 오해를 줄 수 있어 뺐고, 이 한계를 테스트 Javadoc과 migration README에 적었다. SQL 오류·이름 오류·엔티티 불일치는 컨텍스트 시작 단계에서 실패하므로 이 테스트와 `OinkoinkApplicationTests`가 함께 실패한다.
- **파일 이름 `V<yyyyMMddHHmm>__<설명>.sql`** (열린 질문 2 결정): -228·-236·회원·세대구성원 티켓이 동시에 파일을 추가해도 순번 충돌이 없다. develop에 더 늦은 버전이 먼저 머지되면 rebase 후 내 파일 버전을 올리라고 README에 적었다(`outOfOrder` 꺼짐).
- **`bootTestRun`** (열린 질문 4 결정): DB 컨테이너 설정이 `application-test.yml`에 있어 `test` 프로필을 켠다. 그래서 판정 API 주소가 테스트용 가짜 주소가 되며, 실제로 붙이려면 `--args='--oinkoink.judgment.base-url=...'`을 쓰도록 README·Javadoc에 적었다.
- **V1 마이그레이션 없음** (열린 질문 1 결정): Flyway는 빈 위치에서 `No migrations found` 경고만 내고 `flyway_schema_history` 테이블을 만든 뒤 정상 시작한다.

## 4. 검증 결과

로컬(Windows, Docker Desktop 29.6.1)에서 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew dependencies --configuration runtimeClasspath` | flyway-core 12.4.0, flyway-database-postgresql 12.4.0, postgresql 42.7.14, hibernate-core 7.4.13.Final 확인 |
| `./gradlew test checkstyleMain checkstyleTest assemble` (최종 상태) | BUILD SUCCESSFUL. 테스트 6클래스 39개, 실패·오류 0 (`FlywayMigrationTest` 포함) |
| 임시 `V202610300900__tmp_probe.sql`(테이블) + 맞는 임시 엔티티 → `FlywayMigrationTest` | 통과. 로그 `Successfully applied 1 migration to schema "public", now at version v202610300900` |
| 위 엔티티에 DB에 없는 필드 `extra` 추가 → 같은 테스트 | 실패: `Schema validation: missing column [extra] in table [tmp_probe]` |
| 임시 `V202610300901_bad_name.sql`(밑줄 1개), 이름 검사 없이 | 통과(말없이 건너뜀) → `validate-migration-naming` 추가 근거 |
| 같은 파일, `validate-migration-naming: true` | 실패: `Invalid versioned migration name format: V202610300901_bad_name.sql` |
| 임시 파일 3개 삭제 후 `git status` | 임시 파일 없음 확인 |
| `./gradlew bootTestRun` → `curl localhost:8080/actuator/health` | `{"status":"UP"}`. 로그 `Successfully validated 0 migrations`, `No migrations found` 경고, `Started OinkoinkApplication`. 확인 후 프로세스 종료 |
| `docker build` 후 DB 정보 없이 `docker run` | `APPLICATION FAILED TO START` — `Failed to configure a DataSource: 'url' attribute is not specified` (예상대로) |
| 개발 서버 모의: 같은 네트워크에 `postgres:18.6`(alias `postgres`) + 이미지에 `SPRING_DATASOURCE_URL=jdbc:postgresql://postgres:5432/oinkoink` 등 env | health `UP`, `flyway_schema_history` 테이블 생성(0행). 확인 후 컨테이너·네트워크·이미지 삭제 |

- `/actuator/health`의 `components.db`는 상세 노출이 꺼져 있어(`show-details` 기본값) 보지 못했다. 전체 status `UP`에 DB 상태가 포함된다.
- 생략·실행 불가 항목과 이유: CI 파이프라인은 push 전이라 실행하지 않았다. 개발 서버 실제 배포는 머지 후에만 일어난다.
- 최신 기준 브랜치 반영 여부: `git fetch origin` 후 `origin/develop`보다 뒤처진 커밋 0개.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - [ ] Flyway 설정, ERD 기반 첫 마이그레이션 작성 — Flyway 설정만 완료. 첫 마이그레이션은 -228 등 테이블 티켓이 추가한다.
  - [ ] 첫 마이그레이션에 DDL 범위 포함 — 미충족(-228 ai 스키마, -236 판정 기록, 회원·세대구성원).
  - [x] 테스트에서 `ddl-auto=validate`로 엔티티·스키마 불일치 검출 — 임시 엔티티로 확인.
  - [ ] CI에서 마이그레이션 적용·검증 실행 — `be-test`가 실행하도록 구성됨. 실제 CI 통과는 MR 파이프라인에서 확인 필요.
  - 그래서 이 MR 머지 후에도 55는 테이블 티켓이 머지될 때까지 `진행 중`으로 둔다.
- 남은 작업·위험:
  - **머지 전 서버 작업(사람)**: `oinkoink-postgres` healthy 확인 후 `/opt/oinkoink/env/backend.env`에 `SPRING_DATASOURCE_URL`·`_USERNAME`·`_PASSWORD` 추가. 빠뜨리면 `deploy-backend`가 health 실패 → 이전 버전으로 되돌린 뒤 job 실패.
  - 서버 재부팅 직후 backend가 DB보다 먼저 뜨면 몇 번 재시작된다(`infra/db/README.md`에 기존 기재).
  - 로컬 `bootRun`은 이제 DB 정보 없이 실패한다. 팀원에게 `bootTestRun`으로 바뀐 것을 알려야 한다.
  - 머지된 마이그레이션 파일 수정(체크섬 불일치)은 테스트에서 잡히지 않고 개발 서버 배포에서 드러난다.
  - Git 컨벤션상 DB·CI 영향 변경이라 담당자 승인 후 머지한다.
- 전달 상태: 미커밋·미push·MR 없음.
