# S15P31A303-76 — 백엔드 Dockerfile 작성

## 티켓·완료 기준

- 티켓: [S15P31A303-76](https://ssafy.atlassian.net/browse/S15P31A303-76)
- 브랜치: `chore/S15P31A303-76-backend-dockerfile`
- 완료 기준:
  - [ ] Dockerfile 작성 (빌드·실행 단계 분리)
  - [ ] 로컬에서 이미지 빌드 후 health 응답 확인

크기: 보통. 파일은 2개지만 이후 docker-compose(77)·자동 배포(78)가 이 이미지를 그대로 쓴다.

## 왜 필요한가

S15P31A303-42에서 만든 백엔드를 개발 서버에서 컨테이너로 실행하려면 이미지가 필요하다. 개발 서버에는 Java를 설치하지 않았고(74), 모든 서비스를 Docker로 띄우는 구조이므로 백엔드도 이미지로 만든다.

## 할 일 — 파일 단위

- `backend/Dockerfile` (신규) — 멀티 스테이지
  - **빌드 단계**: `eclipse-temurin:25.0.4.1_1-jdk-noble`. Gradle Wrapper로 `bootJar` 실행. 테스트는 CI(`be-test`)에서 이미 돌리므로 이미지 빌드에서는 생략(`-x test`).
    - 의존성 다운로드를 소스 복사보다 먼저 해서, 코드만 바뀌었을 때 의존성 단계를 캐시로 재사용한다.
    - 레이어 캐시를 쓴다(BuildKit 캐시 마운트는 쓰지 않음). 어느 Docker 환경에서도 같은 방식으로 동작한다.
    - 이미지 안의 JDK가 Temurin 25라 toolchain(Java 25·ADOPTIUM)을 그대로 만족한다. foojay 자동 다운로드가 일어나지 않는다.
  - **실행 단계**: `eclipse-temurin:25.0.4.1_1-jre-noble`. JDK 없이 JRE만 둬서 이미지를 줄이고, 빌드 도구·소스는 넣지 않는다.
    - 실행 jar 하나만 복사한다.
    - root가 아닌 전용 사용자로 실행한다 (컨테이너가 뚫려도 권한을 최소화).
    - `EXPOSE 8080`.
    - JVM 메모리를 컨테이너 메모리 제한 기준으로 잡는다(`-XX:MaxRAMPercentage`). 서버 하나에 BE·AI·DB·Runner가 같이 돌아서 compose(77)에서 컨테이너별 메모리를 제한할 예정이다.
- `backend/.dockerignore` (신규): `build/`, `.gradle/`, IDE 파일 등. 빌드 컨텍스트를 줄이고, 로컬에서 만든 옛 jar가 이미지에 섞이지 않게 한다.
- `backend/README.md`: 이미지 빌드·실행 명령 추가.
- 버전 표기: 이미지 태그를 Temurin **25.0.4.1+1**로 고정한다. 로컬 toolchain이 받은 버전과 같고, BE 스택의 "latest·동적 버전 금지"를 따른다.

## 검증 — 단계 → 확인 방법

- 이미지 빌드 → `docker build -t oinkoink-backend:local backend` 성공.
- 단계 분리 → 최종 이미지에 JDK·Gradle·소스가 없는지 확인(`docker run --rm --entrypoint sh ... -c "ls; java -version"`), 이미지 크기 확인.
- 실행·health → `docker run -d -p 8080:8080 ...` 후 `curl localhost:8080/actuator/health`가 `{"status":"UP"}`.
- 비 root 실행 → 컨테이너 안 `id`가 root가 아님.
- 캐시 → 소스 한 줄만 바꾸고 다시 빌드하면 의존성 단계가 `CACHED`.

## 하지 않을 것

- docker-compose·DB 연결·환경 변수 파일: S15P31A303-77.
- 이미지 레지스트리 push·자동 배포: S15P31A303-78.
- CI에서 이미지 빌드: 78에서 배포 흐름과 함께 정한다.
- `HEALTHCHECK` 지시어: 상태 확인 방법(`/actuator/health` 유지 여부)이 S15P31A303-53에서 정해지고, compose(77)에서 서비스 의존 순서와 함께 설정한다.
- Spring Boot 레이어 분리 추출(jarmode): 단순 jar 실행으로 시작하고, 배포가 잦아져 이미지 전송이 느려지면 검토한다.

## 열린 질문

1. ~~어디서 빌드·실행 확인을 할지~~ → 결정: 로컬 PC의 Docker Desktop.
2. ~~실행 이미지 OS~~ → 결정: `jre-noble`(Ubuntu). `jre-alpine`은 musl 기반이라 이후 네이티브 라이브러리에서 문제가 날 수 있어 택하지 않았다.
