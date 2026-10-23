# S15P31A303-42 — 백엔드 프로젝트 생성 및 패키지 구조 정리

## 1. 머리말

- 티켓: [S15P31A303-42](https://ssafy.atlassian.net/browse/S15P31A303-42)
- 브랜치: `chore/S15P31A303-42-backend-setup`
- 계획서: [S15P31A303-42-backend-setup.md](../../plan/backend/S15P31A303-42-backend-setup.md)
- 한 줄 요약: Java 25·Spring Boot 4.1.2·Gradle 9.8.2 프로젝트를 만들어 `./gradlew bootRun` 한 번에 `/actuator/health`가 `UP`이 되고, 네이버 컨벤션(스페이스 4칸) Checkstyle과 IntelliJ 포매터를 설정했다.

## 2. 구조

```
backend/
├── build.gradle, settings.gradle
├── gradlew, gradlew.bat, gradle/wrapper/     # Gradle 9.8.2
├── config/
│   ├── checkstyle/naver-checkstyle-rules.xml, naver-checkstyle-suppressions.xml
│   └── intellij/naver-intellij-formatter.xml
├── src/main/java/com/oinkoink/
│   ├── OinkoinkApplication.java
│   ├── global/README.md
│   └── domain/README.md
├── src/main/resources/application.yml
├── src/test/java/com/oinkoink/
│   └── OinkoinkApplicationTests.java
└── README.md
```

`backend/.gitkeep`은 삭제했다. 기존 `backend/AGENTS.md`, `backend/CLAUDE.md`는 그대로다.

## 3. 코드

### 프로젝트 생성

- Spring Initializr(Gradle Groovy, Java 25, `com.oinkoink`)로 생성했다. Initializr 목록에는 Boot 4.1.1까지만 있어 생성 후 플러그인을 **4.1.2**로 올렸다(Maven Central에 `spring-boot` 4.1.2 존재 확인). Wrapper는 생성 시점에 이미 9.8.2였다.
- Initializr가 만든 `TestBackendApplication`·`TestcontainersConfiguration`(`postgres:latest` 사용)은 쓰지 않아 제거했다. `HELP.md`·자체 `.gitignore`·`.gitattributes`는 루트 파일이 같은 역할을 하므로 가져오지 않았다.
- Initializr 파일은 탭 들여쓰기라 Java는 스페이스 4칸, Gradle·YAML은 루트 `.editorconfig` 기본값인 스페이스 2칸으로 다시 썼다.

### Java 버전 고정

- `java.toolchain.languageVersion = 25`, `vendor = ADOPTIUM` + `settings.gradle`의 `foojay-resolver-convention` 1.0.0. 로컬 PC에는 JDK 21만 있었는데 Gradle이 **Temurin 25.0.4.1+1을 자동으로 내려받아** 컴파일했다(클래스 파일 major version 69 = Java 25).
- vendor를 지정하지 않으면 PC마다 다른 회사의 JDK 25가 받아질 수 있어, BE 스택의 Eclipse Temurin·CI 이미지 `eclipse-temurin:25-jdk`와 맞췄다.

### 의존성

- 앱: `spring-boot-starter-webmvc`·`actuator`·`validation`만 넣었다. JPA·Flyway·Security·Batch는 넣는 순간 자동 설정이 켜져 DB·인증 설정 없이는 서버가 뜨지 않아 "명령 하나로 빈 서버" 기준을 맞출 수 없다. 해당 기능 티켓에서 추가한다.
- 테스트: Boot 4의 `*-test` 스타터(JUnit·Mockito·AssertJ 포함).
- `application.yml`에서 Actuator는 `health`만 노출한다.

### Checkstyle·포매터

- 네이버 `hackday-conventions-java`의 `naver-checkstyle-rules.xml`을 가져와 **들여쓰기 규칙만** 바꿨다: 탭 강제(`RegexpSinglelineJava` `[indentation-tab]`) → 탭 금지(`FileTabCharacter` `[indentation-space]`). 원본과의 차이는 출처 주석, 탭 금지 규칙 추가, 탭 강제 규칙 삭제 세 곳뿐이다.
- 네이버 규칙은 모든 위반을 `warning`으로 내는데 Gradle 기본값은 warning을 통과시킨다. 그대로면 CI `be-lint`가 위반을 잡지 못해 `maxWarnings = 0`으로 막았다.
- IntelliJ 포매터 XML은 `USE_TAB_CHARACTER`만 `false`로 바꾸고 이름에 `-spaces`를 붙였다.
- 원본 저장소에는 별도 LICENSE 파일이 없다. 출처는 규칙 파일 머리 주석에 남겼다.

### 패키지 구조

- 도메인별: `global/`(공통) + `domain/<업무>/`(controller·service·repository·entity·dto). 도메인 폴더는 기능 티켓에서 만들고, 지금은 두 폴더의 README로 규칙만 정했다.

### 넣지 않은 테스트

- Testcontainers DB 확인 테스트를 한때 넣었다가 뺐다. 티켓 참고란의 "테스트 환경은 별도 티켓"에 해당하고 실제로 [S15P31A303-52](https://ssafy.atlassian.net/browse/S15P31A303-52)(테스트 환경 구성, Testcontainers PostgreSQL)가 있어 범위가 겹치기 때문이다. CI `be-test`에는 Testcontainers용 Docker(dind)가 이미 설정되어 있어 52에서 테스트가 들어오면 바로 실행된다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew --version` | Gradle 9.8.2 (Launcher JVM 21) |
| `./gradlew -q javaToolchains` | Eclipse Temurin JDK 25 (25.0.4.1+1), "Auto-provisioned by Gradle", Vendor: Eclipse Temurin |
| `javap -v .../OinkoinkApplication.class` | major version 69 (Java 25) |
| `./gradlew checkstyleMain checkstyleTest` | 통과 |
| 일부러 탭 들여쓰기를 넣고 `checkstyleMain` | `[indentation-space]` 경고 → BUILD FAILED 확인 후 원복 |
| 네이버 원본 설정으로 `checkstyleMain` (비교용) | 설정 오류 없이 실행, 스페이스 들여쓰기를 `[indentation-tab]`으로 지적 → 수정본 복원 |
| `./gradlew assemble` | 통과 (`backend-0.0.1-SNAPSHOT.jar`) |
| `./gradlew clean build` | 통과. 테스트 `OinkoinkApplicationTests` 1개 통과 |
| `./gradlew bootRun` 후 `curl localhost:8080/actuator/health` | `{"status":"UP"}`, Java 25.0.4.1·Tomcat 8080. `/actuator/env`는 404 |
| `git status -s -uall` | `build/`·`.gradle/` 미포함, 의도한 파일만 표시. `gradlew` 실행 권한 있음, CRLF는 `gradlew.bat`만 |
| push 후 GitLab 브랜치 파이프라인 (Runner 기록) | `ci-check` 5초, `be-lint` 75초, `be-build` 27초, `be-test` 63초 모두 성공. `frontend/`를 바꾸지 않아 FE job은 생성되지 않음 |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: `git fetch origin` 후 `origin/develop`과 차이 없음.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 5개 모두 로컬에서 확인했다.
- 남은 작업·위험:
  - Testcontainers 실행 확인은 S15P31A303-52에서 된다. 52 담당(조은진)에게 CI dind가 준비되어 있고 이미지를 `postgres:18.6`으로 맞춰 달라고 공유한다.
  - S15P31A303-53(공통 응답·health API)과 health 주소(`/actuator/health` 사용 여부)를 맞춰야 한다. Dockerfile·Nginx·모니터링이 이 주소를 쓴다.
  - 네이버 규칙 원본 저장소에 명시적 라이선스가 없다. 팀 내부 사용에는 문제가 적지만 외부 공개 시 확인이 필요하다.
  - JaCoCo·Testcontainers(52), JPA·Flyway·PostgreSQL 드라이버(55)는 해당 티켓에서, Security·Batch·S3·springdoc은 아직 티켓이 없어 기능 티켓에서 추가한다.
- 전달 상태: 커밋·push 완료(`chore/S15P31A303-42-backend-setup`), MR 없음, 미머지.
