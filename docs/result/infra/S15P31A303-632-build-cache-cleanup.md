# S15P31A303-632 — 배포 빌드 캐시 정리와 백엔드 이미지 계층화

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-632
- 브랜치: `ci/S15P31A303-632-build-cache-cleanup`
- 계획서: [S15P31A303-632-build-cache-cleanup.md](../../plan/infra/S15P31A303-632-build-cache-cleanup.md)
- 한 줄 요약: 백엔드·AI 배포 스크립트가 끝에 72시간보다 오래된 빌드 캐시를 정리한다. 백엔드 이미지는 Gradle 캐시 마운트와 Spring Boot 계층 jar로 바꿔, 코드 한 줄 변경 시 새로 쌓이는 빌드 캐시가 로컬 측정 약 480MB → 약 100MB로 줄었다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `infra/deploy/deploy-backend.sh` | 5단계 끝에 `docker builder prune -f --filter until=72h`, 실패해도 배포 성공 |
| `infra/deploy/deploy-ai.sh` | 위와 같음 |
| `backend/Dockerfile` | Gradle 두 `RUN`에 `/root/.gradle` 캐시 마운트, bootJar 직후 계층 추출·중간 산출물 삭제, 실행 단계는 계층 4개 복사 + `JarLauncher` |
| `infra/deploy/README.md` | 백엔드·AI 배포 흐름 5단계에 캐시 정리, 이유와 `docker volume prune` 금지 주의 |

`.gitlab-ci.yml`은 바꾸지 않았다. 안내 메시지의 `be-build`·`ai-build`는 실제로는 `deploy-backend`·`deploy-ai` job이고, 두 job은 배포 스크립트만 실행한다. 옛 이미지 정리도 스크립트에 있어 같은 자리에 두었고, 서버에서 손으로 배포할 때도 정리된다.

## 3. 코드

- **빌드 캐시 정리**
  - `docker builder prune`은 빌드 캐시만 지운다. 이미지·컨테이너·볼륨은 건드리지 않는다.
  - 스크립트가 `set -euo pipefail`이라 정리 실패가 배포 실패로 번지지 않게 `|| true`를 붙였다. 결과의 마지막 줄(`Total: ...`)만 들여 써서 job 로그에 남긴다.
  - 두 배포 job은 `resource_group: dev-server`로 한 번에 하나씩 돌아, 정리 중에 다른 배포 빌드가 돌지 않는다.
- **Gradle 캐시 마운트**
  - `./gradlew dependencies`와 `bootJar` 두 `RUN`에 같은 마운트를 붙였다. bootJar에만 붙이면 앞 단계가 층에 받아 둔 `/root/.gradle`이 마운트에 가려져 앞 단계가 쓸모없어진다.
- **계층 jar**
  - 안내받은 방식은 추출을 별도 `RUN`으로 두는 것이었다. 그렇게 만들어 재 보니 bootJar `RUN` 층에 `build/`와 `app.jar` 복사본(약 181MB)이 남아, 코드가 바뀔 때마다 약 282MB가 쌓였다.
  - 그래서 bootJar·`cp`·추출·`rm -rf build app.jar`를 한 `RUN`에 넣어, 그 층에는 푼 결과(약 94MB)만 남게 했다. `cp build/libs/*.jar app.jar`의 jar가 둘 이상이면 실패하는 확인은 그대로 둔다.
  - 실행 단계는 바뀌는 빈도가 낮은 순서(dependencies → spring-boot-loader → snapshot-dependencies → application)로 복사한다. `snapshot-dependencies`는 비어 있어도 디렉터리가 만들어져 `COPY`가 실패하지 않았다.
  - `ENTRYPOINT`는 `java -jar app.jar` 대신 `org.springframework.boot.loader.launch.JarLauncher`다. `JAVA_TOOL_OPTIONS`, 사용자 `app`(10001), 노출 포트는 그대로다. compose에서 entrypoint를 덮어쓰는 곳은 없다.
- **남는 약 94MB**
  - 푼 결과 안에 의존성(약 84MB)이 함께 있어 코드가 바뀌면 이 층도 다시 만들어진다. 의존성만 따로 푸는 단계를 만들려면 `build.gradle`에 복사용 Gradle 작업이 필요해서 이번 범위에서 뺐다. 72시간 정리가 있어 쌓이지는 않는다.

## 4. 검증 결과

로컬 Docker 29.7.2(Docker Desktop, BuildKit)에서 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `bash -n infra/deploy/deploy-backend.sh`, `bash -n infra/deploy/deploy-ai.sh` | 문법 오류 없음 |
| `docker build -t oinkoink-backend:632 backend` | 성공. 실행 이미지에 `BOOT-INF/`·`META-INF/`·`org/`가 풀려 있음 |
| 임시 PostgreSQL 18.6 + 새 이미지(메모리 1g, 더미 JWT·카카오 값)로 기동, `:8090/actuator/health` | 약 12초 만에 `UP`, `Started OinkoinkApplication in 9.4 seconds`, `Config.User=app`, `Picked up JAVA_TOOL_OPTIONS` 확인. 임시 컨테이너·네트워크는 삭제 |
| 코드 한 줄(`OinkoinkApplication`에 임시 상수) 변경 후 재빌드, `docker buildx du` 증가량 | 아래 표. 임시 변경은 되돌렸고 `git status`에 남지 않음 |
| 위 재빌드 전후 실행 이미지 층 비교(`RootFS.Layers`) | 기존·새 구조 모두 새 층 1개. 기존은 `app.jar` 163MB(압축 86MB), 새 구조는 `application` 8MB(압축 7MB) |
| `echo n \| docker builder prune --filter until=72h` | 옵션을 받아들이고 확인 질문에서 멈춤(로컬 캐시는 지우지 않음) |

코드 한 줄 변경 시 새로 생긴 빌드 캐시:

| 구조 | 증가량 | 주요 항목 | 재빌드 시간 |
| --- | --- | --- | --- |
| 기존 Dockerfile | 약 480MB | bootJar 층 310MB + `app.jar` 복사 163MB | 43초 |
| 추출을 별도 `RUN`으로 둔 중간안 | 약 290MB | bootJar 층 181MB + 추출 층 92MB + application 8MB | 27초 |
| 최종 | 약 100MB | bootJar·추출 층 94MB + application 8MB (+ 소스 7MB) | 27초 |

- 생략·실행 불가 항목과 이유
  - 백엔드 Java 코드와 Gradle 설정은 바뀌지 않아 Gradle 검사(`check`·테스트)는 다시 실행하지 않았다. MR의 `be-check`가 돈다.
  - 서버 배포 확인은 develop 머지 뒤 사람이 한다. AI는 서버에 접속하지 않는다.
  - `until=72h`가 마지막 사용 시각 기준인지 생성 시각 기준인지는 직접 확인하지 못했다. 생성 시각 기준이어도 Gradle 캐시 마운트가 지워져 다음 빌드가 의존성을 한 번(약 250~380MB) 다시 받는 정도다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(0bc4c013)으로 rebase했다. 충돌은 없었고 이 티켓의 변경 내용은 rebase 전과 같다. rebase 뒤 코드(새 마이그레이션 포함)로 이미지를 다시 빌드해 임시 DB에서 마이그레이션 28개 적용, health `UP`(약 10초)을 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - develop 배포 후 서버에서 정상 기동 확인: 머지 후 `deploy-backend` job 로그의 health `UP`과 정리 줄, 서버의 `docker system df` 결과를 확인한다.
- 남은 작업·위험
  - 서버 Docker에서 BuildKit이 꺼져 있으면 `RUN --mount`가 실패한다. 서버가 `docker compose`(v2)를 쓰고 Docker 23 이상은 BuildKit이 기본이라 문제없을 것으로 보지만, 서버 버전은 확인하지 않았다. 그 경우 2단계(빌드)에서 멈춰 컨테이너를 바꾸기 전이라 기존 버전이 그대로 돈다.
  - 첫 배포는 Gradle 캐시 마운트가 비어 있어 의존성을 한 번 다 받는다(평소보다 느림).
  - AI 이미지 개선은 인프라 담당이 S15P31A303-634에서 했다(develop 반영됨).
- 전달 상태: 커밋 완료, 미push. MR은 CI 설정·배포 변경이라 담당자 승인 후 머지한다.
