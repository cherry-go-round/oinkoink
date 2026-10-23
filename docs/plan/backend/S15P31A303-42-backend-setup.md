# S15P31A303-42 — 백엔드 프로젝트 생성 및 패키지 구조 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-42](https://ssafy.atlassian.net/browse/S15P31A303-42)
- 브랜치: `chore/S15P31A303-42-backend-setup`
- 완료 기준:
  - [ ] Spring Boot(Gradle) 프로젝트 생성
  - [ ] Gradle toolchain으로 Java 버전 고정
  - [ ] 패키지 구조 생성, 패키지마다 README에 "여기에 무엇을 두는가" 작성
  - [ ] 린터·포매터 설정, 네이밍 룰 반영
  - [ ] README에 로컬 실행 방법 정리

크기: 보통. 설정 파일이 여럿 생기지만 스택은 BE 기술 스택 정리에서 확정됐고 기능 코드는 없다. 단, 이후 모든 BE 티켓과 CI(`be-lint`·`be-build`·`be-test`)가 이 구조 위에서 돈다.

## 왜 필요한가

확정된 BE 스택(Temurin Java 25, Spring Boot 4.1.2, Gradle 9.8.2, Checkstyle 14.3.0)으로 `backend/`를 clone 직후 `./gradlew bootRun` 한 번에 빈 서버가 뜨는 상태로 만든다. 이후 Dockerfile(76)·compose(77)·기능 티켓이 이 위에서 진행되고, 이미 머지된 CI의 BE job이 이 프로젝트가 생기는 순간 자동으로 켜진다.

## 할 일 — 파일 단위

생성 방식: Spring Initializr(Gradle Groovy, Java 25)로 scratchpad에 생성해 `backend/`로 옮긴다. Initializr 목록에는 아직 Boot 4.1.1까지만 있으므로 생성 후 `build.gradle`의 Boot 플러그인을 **4.1.2**로 올린다(Maven Central에 4.1.2 존재 확인). 기존 `backend/AGENTS.md`, `backend/CLAUDE.md`는 유지하고 `backend/.gitkeep`은 삭제한다.

- `backend/settings.gradle`: 프로젝트 이름, `org.gradle.toolchains.foojay-resolver-convention` 1.0.0 (팀원 PC에 JDK 25가 없으면 Gradle이 자동으로 받는다. 현재 로컬 PC는 JDK 21만 있음).
- `backend/build.gradle`
  - 플러그인: `org.springframework.boot` 4.1.2, `io.spring.dependency-management`, `java`, `checkstyle`.
  - `java.toolchain.languageVersion = 25`, `vendor = ADOPTIUM`(Eclipse Temurin, BE 스택·CI 이미지와 같은 배포판).
  - 앱 의존성(최소): `spring-boot-starter-web`(MVC), `spring-boot-starter-actuator`(`/actuator/health`), `spring-boot-starter-validation`. DB·Security·Batch·S3 등은 넣는 순간 자동 설정이 켜져 DB 없이는 서버가 뜨지 않으므로 해당 기능 티켓에서 추가한다.
  - 테스트 의존성: Boot 4의 `*-test` 스타터(JUnit·Mockito·AssertJ 포함).
  - `checkstyle { toolVersion = '14.3.0' }`, 위반 시 빌드 실패.
- `backend/gradle/wrapper/*`, `backend/gradlew`, `backend/gradlew.bat`: Gradle **9.8.2** Wrapper. `gradlew` 실행 권한(+x)을 Git에 기록한다.
- `backend/config/checkstyle/checkstyle.xml`: 네이버 핵데이 Java 컨벤션 규칙을 가져와 **들여쓰기만 탭 → 스페이스 4칸**으로 바꾼다(루트 `.editorconfig`의 Java 4칸과 일치). 출처·라이선스·변경점을 파일 머리 주석에 남긴다.
- `backend/config/intellij/naver-intellij-formatter.xml`: 같은 규칙의 IntelliJ 자동 정렬 설정(스페이스 4칸). 포매터 역할.
- `backend/src/main/java/<기본 패키지>/`
  - `*Application.java`: Initializr 생성 그대로.
  - 패키지와 README(열린 질문 3): `global`(설정·공통 예외·공통 응답 등 도메인 무관 코드)과 `domain`(업무 단위). 각 README에 "여기에 두는 것 / 두지 않는 것"과 도메인 내부 계층(controller·service·repository·entity·dto) 규칙.
- `backend/src/main/resources/application.yml`: 애플리케이션 이름, Actuator 노출을 `health`로 제한.
- `backend/src/test/java/.../*ApplicationTests.java`: Initializr의 컨텍스트 로딩 테스트 유지(DB 없이 통과).
- `backend/README.md`: 요구 환경(JDK는 toolchain이 자동 처리, Gradle 설치 불필요), 실행·검사 명령(`./gradlew bootRun`, `checkstyleMain`, `test`, `build`), 헬스 체크 주소, IntelliJ 포매터·Checkstyle 플러그인 적용법, 패키지 구조 표, 네이밍 문서(`docs/conventions/backend/function-naming.md`) 링크.

## 검증 — 단계 → 확인 방법

- 빈 서버 기동 → `./gradlew bootRun` 후 `curl localhost:8080/actuator/health`가 `{"status":"UP"}`.
- Java 버전 고정 → `./gradlew -q javaToolchains`에 25 표시, 로컬 JDK 21 환경에서도 빌드 성공(자동 다운로드).
- 린터 → `./gradlew checkstyleMain checkstyleTest` 통과, 탭 들여쓰기를 일부러 넣으면 실패하는지 확인 후 되돌림.
- CI와 같은 명령 → `./gradlew assemble`, `./gradlew test` 통과.
- 실제 CI → push 후 `be-lint`·`be-build`·`be-test` job이 자동 생성되고 통과.

## 하지 않을 것

- Dockerfile(76), CI 수정(75 머지 완료), 테스트 환경(Testcontainers·JaCoCo → S15P31A303-52), 공통 응답 형식(S15P31A303-53), DB·Flyway(S15P31A303-55): 티켓 참고란의 별도 티켓. CI `be-test`의 Testcontainers용 Docker 설정 확인도 52에서 Testcontainers 테스트가 들어올 때 함께 된다.
- 도메인별 기능 코드·엔티티.
- SonarQube: 서버·버전 미정.
- 인증 방식 결정: BE 스택 문서에서 "확정 필요"로 남아 있다.

## 열린 질문

1. ~~기본 패키지·이름~~ → 결정: `com.oinkoink` (group·기본 패키지), 프로젝트 이름 `backend`, 메인 클래스 `OinkoinkApplication`.
2. ~~처음에 넣을 의존성 범위~~ → 결정: 앱은 최소 구성(web·actuator·validation). DB 확인 테스트(Testcontainers)는 한때 넣기로 했으나 "테스트 환경은 별도 티켓"(S15P31A303-52) 범위라 제외. springdoc은 API 문서 티켓에서 추가.
3. ~~패키지 구조~~ → 결정: 도메인별. `global` + `domain/<업무>` (도메인 안에 controller·service·repository·entity·dto). 도메인 폴더(member, announcement 등)는 해당 기능 티켓에서 만든다.
4. ~~Checkstyle 규칙~~ → 결정: 네이버 핵데이 컨벤션 + 들여쓰기 스페이스 4칸.
