# S15P31A303-475 — [Infra] CI 검사 job을 파트별 한 job으로 합치기 (BE부터)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-475
- 브랜치: `ci/S15P31A303-475-merge-check-jobs` (origin/develop `4de60a7`에서 분리)
- 제안: 「CI 검사 job 합치기 제안」(11/05 @wow)
- 완료 기준:
  - [ ] 먼저 정할 것 3개 결정(아래 열린 질문 1~3)
  - [ ] `be-check` 적용, 검사 항목·JUnit 리포트·배포 조건이 그대로임을 확인
  - [ ] 전후 BE job 시간·MR 대기를 5회 이상 비교해 결과 문서에 기록
  - [ ] FE·AI 적용 여부 결정(적용하면 `fe-web-export` needs 변경 포함)
  - [ ] `.gitlab-ci.yml` 주석·`infra/deploy/README.md`·`backend/README.md` 갱신

## 왜 필요한가

검사 job은 서버 한 대에서 동시에 2개까지만 돈다(S15P31A303-474 측정, 몰린 시간대 사용률 95%). job마다 새 컨테이너를 띄우고 소스 받기·캐시 풀기·Gradle 시작·캐시 저장을 반복하는데, 이 준비 시간이 그대로 다른 파이프라인의 대기가 된다. BE는 Runner 시간의 약 39%를 쓰고 job이 3개라, 합치면 준비가 두 번 줄어든다.

## 기준값 (11/05 13:00 KST 이후, BE job 3개가 다 돈 파이프라인 24개, 중앙값)

| 경우 | `be-lint` | `be-build` | `be-test` | 합계 | `be-lint` 시작 ~ `be-test` 끝 |
| --- | --- | --- | --- | --- | --- |
| 테스트를 실제로 돌림 (16개) | 77초 | 40초 | 226초 | 339초 | 356초 |
| 테스트가 빌드 캐시로 끝남 (8개) | 48초 | 38초 | 60초 | 152초 | 187초 |

`be-test` 한 개의 준비는 dind 대기 17~19초, 소스·캐시 복원 약 10초, 캐시 저장 5~8초다(474 로그). `be-lint`·`be-build`도 dind만 빼고 같은 준비를 하고, Gradle을 새로 시작한다.

## 할 일 — 파일 단위

### `.gitlab-ci.yml`

- `be-lint`·`be-build`·`be-test`를 지우고 `be-check` 하나로 바꾼다(`extends: .be`).
  - `stage: test`, `needs: []`: 앞 단계를 기다리지 않고 파이프라인 시작과 함께 돈다. 지금의 `be-lint`와 같은 시점이다.
  - `services: docker:27-dind`와 `DOCKER_HOST`·`DOCKER_TLS_CERTDIR`·`TESTCONTAINERS_HOST_OVERRIDE` 변수는 지금 `be-test`의 값을 그대로 옮긴다.
  - `artifacts`: JUnit 리포트(`when: always`, 7일)를 그대로 옮긴다.
  - `timeout: 30m`. 지금 세 job 상한의 합은 45분인데, 실측 최대(be-test 약 4분 + lint·build 약 2분)를 보고 줄였다.
- 실행 방식(열린 질문 4): 한 job 안에서 Gradle을 세 번 부르고, GitLab 접는 로그 구역으로 나눈다.

  ```
  [lint]  ./gradlew checkstyleMain checkstyleTest
  [build] ./gradlew assemble
  [test]  ./gradlew test
  ```

  - 실패한 단계가 로그 구역 이름으로 바로 보이고, 앞 단계가 실패하면 뒤 단계는 돌지 않는다(script는 첫 실패에서 멈춘다).
  - 이 job에서만 Gradle 데몬을 켠다(`-Dorg.gradle.daemon=true`). 세 번 부르더라도 JVM과 설정 단계를 한 번만 데운다. 컨테이너가 끝나면 데몬도 함께 없어지니 남는 메모리는 없다.
  - 제안서의 `./gradlew checkstyleMain checkstyleTest assemble test` 한 번 실행과 비교해, 시간 차이를 로컬에서 재서 결과 문서에 남긴다. 몇 초 차이면 로그 구역이 있는 세 번 실행을 쓴다.
  - **(구현 중 확정, 11/06)** 세 번 실행. 성공 시간은 비슷했고(평균 약 109초 대 102초, 오차 범위), 한 번 실행은 checkstyle이 실패해도 `test`까지 돌았다(결과 문서 4절).
- 상단 「단계 순서」 주석을 「BE는 한 job 안에서 lint → build → test(S15P31A303-475)」로 고친다.
- FE·AI job은 이번에 바꾸지 않는다(BE 측정 뒤 결정).
- **(범위 변경, 11/06 사용자 결정)** FE·AI도 이 MR에서 함께 합친다. FE가 Runner 시간의 약 47%로 가장 크고, 릴리스 뒤 한 번에 머지할 것이라 함께 측정한다.
  - `fe-lint`·`fe-build`·`fe-test` → `fe-check`(lint·format·typecheck → `expo export --platform android` → `npm test -- --ci`, 로그 구역)
  - `ai-lint`·`ai-build`·`ai-test` → `ai-check`(ruff check·format → compileall → pytest, 로그 구역)
  - 둘 다 `stage: test`, `needs: []`. `fe-web-export`는 `needs: fe-check(optional)`로 바꾸고, needs는 앞 단계·같은 단계만 가리킬 수 있어 `stage: test`로 옮긴다. 배포 job은 모든 검사 단계가 끝나야 돌아 배포 시점은 그대로다
  - `ai/README.md`의 CI job 칸은 고치지 않는다. 이 파일이 `deploy-ai` 배포 조건에 들어 있어, 고치면 머지 때 ai-worker가 재배포되고 돌던 배치가 끊긴다(S15P31A303-388). 다음 AI 이미지 변경 때 함께 고친다

### 문서

- `backend/README.md` 검사 명령 표의 CI job 칸을 `be-check`로 바꾼다.
- `infra/deploy/README.md` 「배포가 실패했을 때」의 `be-lint`·`be-build`·`be-test` → `be-check`(어느 단계인지는 로그 구역으로 본다).
- `backend/src/main/resources/db/migration/README.md`의 「CI `be-test`」 → 「CI `be-check`」.
- `docs/result/infra/S15P31A303-475-merge-check-jobs.md`: 결과 문서(전후 수치 포함).

## 검증 — 단계 → 확인 방법

- YAML → PyYAML로 읽기, job 목록에 `be-check`가 있고 `be-lint`·`be-build`·`be-test`가 없는지. `needs`가 지운 job을 가리키지 않는지(`fe-web-export` 등)
- 스크립트 → 로컬 Docker에서 CI와 같은 이미지(`eclipse-temurin:25-jdk` + `docker:27-dind`)로 세 단계 스크립트를 실행해 통과·로그 구역 표시를 확인한다. 가능하면 한 번 실행 방식과 시간을 비교한다
- 실패 동작 → checkstyle 위반을 일부러 넣은 상태로 로컬 실행해, lint 구역에서 멈추고 test가 돌지 않는지 확인한다(커밋하지 않음)
- MR 파이프라인 → `be-check` 한 칸 통과, JUnit 리포트가 MR 화면에 나오는지
- 머지 뒤 → develop·MR에서 5회 이상 `be-check` 시간과 MR 대기를 기준값과 비교. 배포 job이 그대로 `be-check` 통과 뒤 도는지

## 하지 않을 것

- `be-test` 본체(Spring 컨텍스트)·서버 CPU 한계
- MR과 develop에서 같은 검사를 두 번 돌리는 문제
- Runner 설정 변경(캐시 공유는 S15P31A303-474)

## 열린 질문

1. **S15P31A303-75 해석**: 「lint → build → test 순서로 실행」을 한 job 안의 순서(앞 단계가 실패하면 뒤 단계는 돌지 않음)로 봐도 될까요?
2. **화면 표시**: 파이프라인 화면에서 BE 단계가 칸 하나(`be-check`)로 보입니다. 단계별 칸을 팀 규칙으로 유지해야 할까요? 유지하지 않는다면, 실패 위치는 로그 구역 이름으로 보면 됩니다.
3. **절충안**: lint·build만 합치고 test를 따로 두는 안이 나을까요? 이 안은 dind를 lint 실패 때 띄우지 않고 test만 다시 돌릴 수 있지만, 준비 반복이 한 번 남습니다. 저는 전체 합치기를 권합니다. 줄어드는 시간이 더 크고, 실패 위치는 로그 구역으로 보입니다.
4. **실행 방식**: Gradle 세 번 실행(로그 구역, 데몬 켬)으로 가고, 한 번 실행과의 시간 차이만 기록해도 될까요?
5. **적용 시점**: `.gitlab-ci.yml`이 바뀌어 머지 때 전 파트 검사와 BE·Nginx·FE 웹 배포가 한 번 더 돕니다. v1.0.0 릴리스(S15P31A303-472) 진행과 겹치지 않게 머지 시점을 정해 주세요.
