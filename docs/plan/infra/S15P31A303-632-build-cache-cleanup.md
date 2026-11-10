# S15P31A303-632 — 배포 빌드 캐시 정리와 백엔드 이미지 계층화

## 티켓·완료 기준

- 티켓: [S15P31A303-632](https://ssafy.atlassian.net/browse/S15P31A303-632)
- 브랜치: `ci/S15P31A303-632-build-cache-cleanup`
- 완료 기준:
  - [ ] `deploy-backend.sh`·`deploy-ai.sh`가 배포 끝에 72시간보다 오래된 빌드 캐시를 정리한다(실패해도 배포는 성공)
  - [ ] 백엔드 Dockerfile: Gradle 캐시 마운트 + 계층 jar 추출 실행
  - [ ] 로컬에서 이미지 빌드·기동·health 확인, 코드 한 줄 변경 후 재빌드 시 새 층 크기 기록
  - [ ] develop 배포 후 서버에서 정상 기동 확인

## 왜 필요한가

배포 job이 서버에서 이미지를 빌드할 때마다 빌드 캐시가 생기는데 상한이 없어 77.6GB(823개)까지 쌓였다. 인프라 담당이 수동으로 정리(최근 3일 치만 남김)했지만, 배포 스크립트에 정리가 없으면 다시 쌓인다. 백엔드는 코드가 조금만 바뀌어도 배포당 약 470MB(bootJar 단계의 Gradle 의존성 약 309MB + 실행 이미지의 fat jar 약 163MB)가 새로 생긴다.

## 할 일 — 파일 단위

- `infra/deploy/deploy-backend.sh`, `infra/deploy/deploy-ai.sh`: 5단계(옛 이미지 정리) 끝에 `docker builder prune -f --filter until=72h`를 추가한다. 정리 실패로 배포가 실패하지 않게 `|| true`를 붙인다(`set -e`).
  - CI yml이 아니라 스크립트에 둔다. 배포 job은 스크립트만 실행하고, 옛 이미지 정리도 이미 스크립트에 있어 수동 배포 때도 같이 정리된다.
  - 두 배포 job은 `resource_group: dev-server`로 한 번에 하나씩 돌아, 정리 중에 다른 빌드가 돌지 않는다.
- `backend/Dockerfile`
  - 빌드 단계: `./gradlew dependencies`와 `./gradlew bootJar` 두 `RUN`에 `--mount=type=cache,target=/root/.gradle`을 붙인다. Gradle 배포판·의존성이 층이 아니라 빌드끼리 공유하는 캐시에 남는다. bootJar에만 붙이면 앞 단계가 층에 받아 둔 `/root/.gradle`이 마운트에 가려져 쓸모가 없어지므로 둘 다 붙인다.
  - 빌드 단계: bootJar와 같은 `RUN` 안에서 `java -Djarmode=tools -jar app.jar extract --layers --launcher --destination extracted`로 풀고 `build/`·`app.jar`를 지운다. 따로 `RUN`을 두면 `build/`·`app.jar`(약 181MB)가 코드 변경마다 캐시로 남는다(구현 중 측정으로 변경).
  - 실행 단계: `app.jar` 한 개 대신 `dependencies`·`spring-boot-loader`·`snapshot-dependencies`·`application` 순서로 `COPY`하고, `ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]`로 바꾼다. `JAVA_TOOL_OPTIONS`·사용자(10001)·포트는 그대로 둔다.
  - 머리 주석의 "실행 이미지에는 jar 하나만 담는다"를 고친다.
- `infra/deploy/README.md`: 백엔드·AI 배포 순서의 5단계에 빌드 캐시 정리를 적고, `docker volume prune`을 하지 않는다는 주의를 남긴다(예전 DB 데이터 볼륨).

## 검증 — 단계 → 확인 방법

- 스크립트 문법 → `bash -n infra/deploy/deploy-backend.sh infra/deploy/deploy-ai.sh`
- 이미지 빌드 → 로컬 `docker build -t oinkoink-backend:632 backend` 성공, `extracted/` 네 디렉터리가 모두 생기는지(특히 `snapshot-dependencies`가 비어도 `COPY`가 실패하지 않는지)
- 기동 → 로컬 compose의 PostgreSQL에 붙여 컨테이너를 띄우고 `:8090/actuator/health`가 UP인지, 실행 사용자가 `app`인지
- 층 크기 → 코드 한 줄을 임시로 바꿔 재빌드, `docker history`로 새로 생긴 층 크기를 변경 전 구조와 비교해 결과 문서에 기록(임시 변경은 되돌림)
- prune → 로컬에서 `docker builder prune -f --filter until=72h` 실행해 옵션이 받아들여지는지 확인
- 서버 → develop 머지 후 deploy-backend job 로그의 health UP과 정리 줄, 서버의 `docker system df` 결과를 사람이 확인(AI는 서버에 접속하지 않는다)
- 백엔드 코드는 바뀌지 않으므로 Gradle 테스트는 다시 돌리지 않는다. MR의 be-check가 Dockerfile 변경을 확인한다

## 하지 않을 것

- `ai/Dockerfile` 수정(인프라 담당이 따로 고친다)
- `/etc/docker/daemon.json`의 빌드 캐시 상한(Docker 재시작 필요)
- `docker volume prune`, `docker system prune --volumes`
- `.gitlab-ci.yml` 변경

## 열린 질문

- 없음. 참고: `until=72h`가 마지막 사용 시각 기준이면 매 배포에서 쓰는 Gradle 캐시 마운트는 남는다(구현 때 로컬에서 확인). 어느 경우든 백엔드 배포가 3일 넘게 없을 때 AI 배포가 정리하면 다음 백엔드 빌드에서 의존성을 한 번 다시 받는다(약 300MB, 1회).
