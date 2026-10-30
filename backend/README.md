# 어디살까 — Backend

Spring Boot 기반 REST API 서버다. 앱(Expo)이 `https://oinkoink.kr/api`로 호출한다.

## 설계 문서

- [아키텍처 결정 기록(ADR)](docs/adr/README.md): 설계 선택의 배경·대안·결과와 현재 결정 상태.

- [용어사전](../docs/용어사전.md): 공공임대와 서비스에서 사용하는 한글·영문 명칭, 의미와 사용 범위.
- [애그리거트 구조](docs/애그리거트구조.mmd): 회원·판정 기록·신청 기록·공고의 애그리거트 경계와 Entity·VO 구성, ID 참조 관계를 나타낸 Mermaid 도식.

## 요구 버전

| 항목 | 버전 | 비고 |
| --- | --- | --- |
| Java | Eclipse Temurin 25 LTS | Gradle toolchain으로 버전·배포판 고정. **PC에 없으면 Gradle이 자동으로 내려받는다** |
| Spring Boot | 4.1.2 | 라이브러리 버전은 Boot BOM이 관리 |
| Gradle | 9.8.2 | Wrapper(`./gradlew`) 사용. 따로 설치하지 않는다 |
| Checkstyle | 14.3.0 | 네이버 핵데이 Java 컨벤션 + 들여쓰기 스페이스 4칸 |

Gradle을 실행할 JDK(17 이상)만 PC에 있으면 된다. 빌드·실행은 toolchain의 JDK 25로 한다.

## 로컬 실행

```bash
cd backend
./gradlew bootTestRun      # Windows PowerShell: .\gradlew.bat bootTestRun
```

앱은 PostgreSQL 없이는 뜨지 않는다. `bootTestRun`은 테스트용 PostgreSQL(Testcontainers)을 띄워 붙인 뒤 앱을 실행한다(`src/test/java/.../TestOinkoinkApplication.java`). **Docker Desktop이 켜져 있어야 하고**, 앱을 끄면 DB 데이터도 사라진다. 내 PC에 PostgreSQL을 설치하지 않아도 된다.

- `test` 프로필로 뜨므로 판정 API 주소가 테스트용 가짜 주소다. 로컬 판정 API에 붙이려면 `./gradlew bootTestRun --args='--oinkoink.judgment.base-url=http://localhost:8000'`
- `bootRun`은 DB 접속 정보(`SPRING_DATASOURCE_URL`·`_USERNAME`·`_PASSWORD`)를 직접 넣을 때만 쓴다.
- **DB 데이터를 남기며 개발하려면** 루트 `compose.yaml`로 DB만 띄우고(`docker compose up -d postgres`, 루트 README "로컬 개발 환경") `bootRun`에 `SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/oinkoink`, `SPRING_DATASOURCE_USERNAME=oinkoink`, `SPRING_DATASOURCE_PASSWORD=<내 .env 값>`을 넣는다(IntelliJ 실행 설정의 Environment variables).

처음 실행하면 JDK 25와 의존성을 내려받느라 몇 분 걸린다. 서버가 뜨면 상태를 확인한다.

```bash
curl http://localhost:8090/actuator/health
# {"status":"UP", ...}
```

actuator(상태·지표)는 API 포트 8080이 아니라 관리 포트 8090에만 열린다. 열린 엔드포인트는 `health`, `prometheus`(Prometheus 수집용 지표) 두 개다([infra/monitoring/README.md](../infra/monitoring/README.md)).

구성: web·actuator·validation + DB(JPA·Flyway·PostgreSQL 드라이버). 인증·배치 등은 해당 기능 티켓에서 추가한다.

## DB 마이그레이션

테이블은 Flyway 마이그레이션으로만 만든다. 앱이 시작할 때 `src/main/resources/db/migration`의 SQL 중 아직 적용하지 않은 것을 적용하고, Hibernate(`ddl-auto: validate`)가 엔티티와 테이블이 맞는지 검사한다. 어긋나면 앱이 시작되지 않는다.

- 파일 이름 `V<yyyyMMddHHmm>__<설명>.sql`, 머지된 파일은 고치지 않는다. 자세한 규칙은 [db/migration/README.md](src/main/resources/db/migration/README.md)
- 엔티티를 추가·변경하면 대응하는 마이그레이션을 같은 MR에 넣는다. `./gradlew test`(`FlywayMigrationTest` 등)가 테스트 DB에 적용하고 검사한다
- 개발 서버 DB 접속 정보는 서버의 `backend.env`에만 있다([infra/db/README.md](../infra/db/README.md) "백엔드가 연결할 때")

## 검사 명령

| 명령 | 역할 | CI job |
| --- | --- | --- |
| `./gradlew checkstyleMain checkstyleTest` | 코드 스타일 검사 (위반이 하나라도 있으면 실패) | `be-lint` |
| `./gradlew assemble` | 빌드 (실행 jar 생성) | `be-build` |
| `./gradlew test` | 테스트 | `be-test` |
| `./gradlew build` | 위 전부 | - |

커밋 전에 `./gradlew build`를 한 번 돌린다.

## 테스트

**테스트를 돌리려면 Docker(로컬은 Docker Desktop)가 켜져 있어야 한다.** DB를 쓰는 테스트가 Testcontainers로 PostgreSQL을 직접 띄운다. Docker가 꺼져 있으면 `./gradlew test`·`build`가 실패한다(CI에서 실수로 건너뛰지 않도록 일부러 건너뛰지 않게 했다).

| 파일 | 역할 |
| --- | --- |
| `src/test/resources/application-test.yml` | 테스트 전용 설정. 모든 테스트가 쓴다(`build.gradle`이 `test` 프로필을 켬). 비밀값은 전부 가짜 값 |
| `src/test/java/.../support/TestcontainersConfiguration.java` | 테스트용 PostgreSQL 18.6을 띄우고 Spring에 연결. DB를 쓰는 테스트는 `@Import(TestcontainersConfiguration.class)` |
| `src/test/java/.../support/DatabaseConnectionTest.java` | 샘플 통합 테스트. 실제로 테스트 DB에 붙는지 확인 |
| `src/test/java/.../support/FlywayMigrationTest.java` | 마이그레이션이 모두 적용되고 기록과 파일이 일치하는지 확인. 엔티티·테이블 불일치는 컨텍스트 시작에서 실패 |
| `src/test/java/.../TestOinkoinkApplication.java` | 로컬 실행(`bootTestRun`) 진입점. 테스트용 PostgreSQL을 붙여 앱 실행 |

- 테스트 DB는 테스트마다 새로 뜨고 끝나면 지워진다. 내 PC에 PostgreSQL을 설치하거나 `docker compose up`을 하지 않아도 된다.
- 같은 설정을 쓰는 테스트끼리는 DB 컨테이너를 재사용해 한 번만 뜬다. 처음 실행은 이미지를 받느라 1~2분 걸린다.
- 외부 서비스 키가 생기면 `application-test.yml`에 `test-only-...` 가짜 값을 넣는다.

## Docker 이미지

저장소 루트에서 실행한다. Docker Desktop이 켜져 있어야 한다.

```bash
docker build -t oinkoink-backend:local backend
```

- 이미지만 `docker run`하면 DB 접속 정보가 없어 시작에 실패한다. 실행 확인은 `bootTestRun`으로 하고, 이미지 실행은 `SPRING_DATASOURCE_*`를 넣어 DB에 붙일 수 있을 때 한다.

- 빌드 단계(JDK 25 + Gradle)에서 jar를 만들고, 실행 단계(JRE 25)에는 jar 하나만 담는다.
- 테스트는 CI에서 실행하므로 이미지 빌드에서는 생략한다.
- 전용 사용자 `app`으로 실행하고, JVM 힙은 컨테이너 메모리의 75%까지 쓴다(`JAVA_TOOL_OPTIONS`로 바꿀 수 있음).

## IntelliJ 설정

Checkstyle과 같은 규칙으로 자동 정렬되도록 한 번만 설정한다.

1. **코드 스타일**: Settings → Editor → Code Style → Java → ⚙ → Import Scheme → IntelliJ IDEA code style XML → `backend/config/intellij/naver-intellij-formatter.xml`
2. **Checkstyle 플러그인** (선택): Plugins에서 `CheckStyle-IDEA` 설치 → Settings → Tools → Checkstyle → 버전 14.3.0, Configuration File에 `backend/config/checkstyle/naver-checkstyle-rules.xml` 추가 (`suppressionFile` 속성은 `backend/config/checkstyle/naver-checkstyle-suppressions.xml`)

저장소 루트의 `.editorconfig`도 Java 들여쓰기를 스페이스 4칸으로 맞춘다.

## 패키지 구조

```
src/main/java/com/oinkoink/
├── OinkoinkApplication.java
├── global/        # 업무에 종속되지 않는 실제 공통 기술 코드
└── domain/
    ├── member/
    ├── notice/
    ├── judgment/
    └── housingapplication/
        ├── presentation/
        ├── application/
        ├── domain/
        └── infrastructure/
```

각 업무 모듈 안에 위 네 계층을 둔다. 현재 `judgment`는 기존 코드가 있고 나머지 모듈은 빈 패키지다. 배치·의존 규칙은 [백엔드 AGENTS](AGENTS.md), 책임·주요 클래스와 구현 상태는 [도메인 README](src/main/java/com/oinkoink/domain/README.md)를 참고한다.

## 컨벤션

- 메서드 이름: [Java/Spring 메서드 네이밍](../docs/conventions/backend/function-naming.md)
- 코드 스타일: 네이버 핵데이 Java 컨벤션. 이 프로젝트는 들여쓰기만 탭 대신 스페이스 4칸을 쓴다. 바꾼 내용은 `config/checkstyle/naver-checkstyle-rules.xml` 머리 주석에 있다.
