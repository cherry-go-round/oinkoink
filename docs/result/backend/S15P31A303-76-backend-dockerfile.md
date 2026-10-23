# S15P31A303-76 — 백엔드 Dockerfile 작성

## 1. 머리말

- 티켓: [S15P31A303-76](https://ssafy.atlassian.net/browse/S15P31A303-76)
- 브랜치: `chore/S15P31A303-76-backend-dockerfile`
- 계획서: [S15P31A303-76-backend-dockerfile.md](../../plan/backend/S15P31A303-76-backend-dockerfile.md)
- 한 줄 요약: JDK로 빌드하고 JRE에서 jar 하나만 실행하는 2단계 Dockerfile을 만들었고, 로컬 Docker Desktop에서 이미지 빌드 후 `/actuator/health`가 `UP`인 것을 확인했다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `backend/Dockerfile` | 신규. 빌드 단계(`eclipse-temurin:25.0.4.1_1-jdk-noble`) + 실행 단계(`eclipse-temurin:25.0.4.1_1-jre-noble`) |
| `backend/.dockerignore` | 신규. `build/`·`.gradle/`·IDE·`.env` 제외 |
| `backend/README.md` | "Docker 이미지" 절 추가 (빌드·실행·확인 명령) |

## 3. 코드

- **단계 분리**: 빌드 단계에서 `./gradlew bootJar`로 jar를 만들고, 실행 단계에는 그 jar만 복사한다. 실행 이미지에 JDK(`javac`)·Gradle·소스가 들어가지 않는다.
- **버전 고정**: 두 단계 모두 Temurin `25.0.4.1+1` 태그. 로컬 Gradle toolchain이 받은 버전과 같다. 빌드 단계의 JDK가 toolchain 조건(Java 25·ADOPTIUM)을 만족해 foojay 자동 다운로드가 일어나지 않는다.
- **의존성 캐시**: Gradle 설정·Wrapper를 소스보다 먼저 복사하고 `./gradlew dependencies`로 의존성을 받아 둔다. 코드만 바뀌면 이 층을 재사용한다. BuildKit 캐시 마운트 대신 레이어 캐시를 택했다(어느 Docker 환경에서도 같은 방식으로 동작).
- **테스트 생략**: `-x test`. 테스트는 CI `be-test`에서 이미 실행한다.
- **jar 1개 보장**: `bootJar`만 실행해 `build/libs`에 jar가 하나만 생긴다. 두 개 이상이면 `cp`가 실패해 바로 드러난다.
- **`chmod +x gradlew`**: Windows에서 받은 파일의 실행 권한이 빠지는 경우를 막는다.
- **비 root 실행**: 시스템 사용자 `app`(uid 999)으로 실행한다.
- **메모리**: `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75.0`. JVM이 서버 전체가 아니라 컨테이너 메모리 제한 기준으로 힙을 잡는다. compose(77)에서 컨테이너별 메모리를 제한할 예정이고, 환경 변수라 compose에서 바꿀 수 있다.
- **`.dockerignore`**: 로컬에서 만든 `build/`의 옛 jar가 이미지에 섞이지 않게 하고, 빌드 컨텍스트를 줄인다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `docker build -t oinkoink-backend:local backend` (첫 빌드) | 성공, 약 78초 (베이스 이미지 다운로드 포함) |
| `docker run -d -p 8080:8080 ...` 후 `curl localhost:8080/actuator/health` | `{"groups":["liveness","readiness"],"status":"UP"}` |
| `docker exec ... id` | `uid=999(app) gid=999(app)` (root 아님) |
| `docker exec ... java -version` | Temurin-25.0.4.1+1 |
| `docker exec ... command -v javac` | 없음 (실행 이미지에 JDK 없음) |
| `docker exec ... ls -l /app` | `app.jar`(약 23MB) 하나 |
| `docker logs ...` | `Picked up JAVA_TOOL_OPTIONS: -XX:MaxRAMPercentage=75.0`, Spring Boot 4.1.2, Java 25.0.4.1, 약 2초 만에 시작, Actuator 엔드포인트 1개 노출 |
| 소스에 주석 한 줄 추가 후 재빌드 | 약 12초 (의존성 층 재사용). 주석은 원복 |
| 사용자(이가은)가 직접 같은 명령 실행 | 빌드(전부 캐시), 실행, `id`, 로그, 브라우저로 health 확인, 정리까지 동일하게 성공 |
| 최종 이미지 크기 | 475MB (Docker Desktop 표시 기준) |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: `origin/develop`(S15P31A303-42 머지 포함)에서 분기.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - 컨테이너 시간대가 UTC라 로그가 한국 시간보다 9시간 느리게 찍힌다. compose(77)에서 `TZ=Asia/Seoul`을 넣는다.
  - `HEALTHCHECK`·메모리 제한·환경 변수·DB 연결은 compose(77)에서 설정한다. health 주소는 S15P31A303-53 결과에 따라 정한다.
  - CI에서 이미지 빌드·레지스트리 push는 자동 배포(78)에서 정한다.
  - 이미지 크기를 더 줄여야 하면 Spring Boot 레이어 추출(jarmode)이나 alpine 기반을 검토한다.
- 전달 상태: 미커밋·미push·MR 없음.
