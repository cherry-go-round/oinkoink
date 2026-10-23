# 어디살까 — Backend

Spring Boot 기반 REST API 서버다. 앱(Expo)이 `https://oinkoink.kr/api`로 호출한다.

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
./gradlew bootRun          # Windows PowerShell: .\gradlew.bat bootRun
```

처음 실행하면 JDK 25와 의존성을 내려받느라 몇 분 걸린다. 서버가 뜨면 상태를 확인한다.

```bash
curl http://localhost:8080/actuator/health
# {"status":"UP", ...}
```

현재는 DB 없이 뜨는 최소 구성(web·actuator·validation)이다. DB·인증·배치 등은 해당 기능 티켓에서 추가한다.

## 검사 명령

| 명령 | 역할 | CI job |
| --- | --- | --- |
| `./gradlew checkstyleMain checkstyleTest` | 코드 스타일 검사 (위반이 하나라도 있으면 실패) | `be-lint` |
| `./gradlew assemble` | 빌드 (실행 jar 생성) | `be-build` |
| `./gradlew test` | 테스트 | `be-test` |
| `./gradlew build` | 위 전부 | - |

커밋 전에 `./gradlew build`를 한 번 돌린다.

## Docker 이미지

저장소 루트에서 실행한다. Docker Desktop이 켜져 있어야 한다.

```bash
docker build -t oinkoink-backend:local backend
docker run -d --name oinkoink-backend-test -p 8080:8080 oinkoink-backend:local
curl http://localhost:8080/actuator/health
docker rm -f oinkoink-backend-test
```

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
├── global/        # 도메인과 무관한 공통 코드 (설정·공통 예외·공통 응답)
└── domain/        # 업무 단위 코드 (domain/<업무>/controller·service·repository·entity·dto)
```

각 폴더의 README에 "여기에 두는 것 / 두지 않는 것"이 있다. 도메인 폴더(member, announcement 등)는 해당 기능 티켓에서 만든다.

## 컨벤션

- 메서드 이름: [Java/Spring 메서드 네이밍](../docs/conventions/backend/function-naming.md)
- 코드 스타일: 네이버 핵데이 Java 컨벤션. 이 프로젝트는 들여쓰기만 탭 대신 스페이스 4칸을 쓴다. 바꾼 내용은 `config/checkstyle/naver-checkstyle-rules.xml` 머리 주석에 있다.
