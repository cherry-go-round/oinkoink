# S15P31A303-475 — [Infra] CI 검사 job을 파트별 한 job으로 합치기 (BE부터)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-475
- 브랜치: `ci/S15P31A303-475-merge-check-jobs`
- 계획서: [S15P31A303-475-merge-check-jobs.md](../../plan/infra/S15P31A303-475-merge-check-jobs.md)
- 한 줄 요약: 파트마다 lint·build·test로 나뉜 검사 job을 `be-check`·`fe-check`·`ai-check` 한 job씩으로 합쳤다. job 안에서 lint → build → test를 차례로 실행하고 로그 구역으로 나눠, 앞 단계가 실패하면 뒤 단계는 돌지 않는다. 처음 계획은 BE부터였지만 사용자 결정으로 FE·AI도 함께 했다. 서버 전후 측정은 머지 뒤에 한다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `.gitlab-ci.yml` | `be-lint`·`be-build`·`be-test` → `be-check`(`stage: test`, `needs: []`, dind, JUnit, `timeout: 30m`, 이 job만 Gradle 데몬 켬). `fe-lint`·`fe-build`·`fe-test` → `fe-check`(`timeout: 20m`). `ai-lint`·`ai-build`·`ai-test` → `ai-check`(`timeout: 15m`). `fe-web-export`는 `needs: fe-check(optional)`, `stage: test`. 상단 단계 주석 |
| `frontend/README.md` | 테스트 설명의 `fe-test` → `fe-check`의 test 구역 |
| `backend/README.md` | 검사 명령 표의 CI 칸을 `be-check`의 로그 구역으로, 한 job에서 차례로 실행한다는 설명 |
| `infra/deploy/README.md` | 흐름 그림의 BE·AI 검사, 「배포가 실패했을 때」, AI 배포 설명의 job 이름 → `be-check`·`fe-check`·`ai-check`와 로그 구역 |
| `backend/src/main/resources/db/migration/README.md` | 「CI `be-test`」 → 「CI `be-check`의 test 구역」 |

## 3. 코드

- **한 job, 세 번 실행**
  - `./gradlew checkstyleMain checkstyleTest` → `./gradlew assemble` → `./gradlew test`를 차례로 부르고, 사이마다 GitLab 접는 로그 구역(`be_lint`·`be_build`·`be_test`)을 연다.
  - GitLab은 script 줄을 하나의 셸에서 첫 실패까지 실행하므로, 앞 단계가 실패하면 뒤 단계는 돌지 않는다. 실패한 단계는 열려 있는 구역 이름으로 보인다.
- **제안서의 한 번 실행을 쓰지 않은 이유**
  - `./gradlew checkstyleMain checkstyleTest assemble test`는 로컬에서 checkstyle이 실패해도 `test`까지 돌고 94초 뒤에 실패했다(4절). 그러면 「lint가 실패하면 무거운 test를 돌리지 않는다」(S15P31A303-75)가 깨지고, 실패한 job이 Runner를 더 붙잡는다.
  - 프로젝트에 `--continue`·병렬 설정은 없다(`gradle.properties` 없음, `build.gradle`에도 없음). Gradle이 한 번에 여러 작업을 받을 때의 동작으로 보이며, 원인을 더 파지는 않았다.
  - 성공할 때의 시간은 두 방식이 비슷했다.
- **데몬**: 공통 틀 `.be`는 데몬을 끄지만, `be-check`는 Gradle을 세 번 부르므로 켜서 JVM·설정 단계를 한 번만 데운다. 컨테이너가 끝나면 데몬도 없어진다.
- **`needs: []`**: 앞 단계(다른 파트의 lint·build)를 기다리지 않고 파이프라인 시작과 함께 돈다. 지금의 `be-lint`와 같은 시점이다. 배포 job은 `needs` 없이 앞 단계 전체가 통과해야 도는 구조라, `be-check` 통과를 그대로 기다린다.
- **dind**: 서비스는 job 시작 때 뜨므로, lint가 실패해도 dind 대기(서버 17~19초)는 든다. 계획서에서 받아들인 비용이다.
- **FE·AI**: 같은 방식으로 job 하나 안에서 lint → build → test를 돌린다. FE는 `npm ci`를, AI는 `pip install uv`·`uv sync`를 한 번만 한다.
- **`fe-web-export` 단계**: GitLab의 `needs`는 같은 단계나 앞 단계 job만 가리킬 수 있다. `fe-check`가 test 단계라 `fe-web-export`도 test 단계로 옮겼다. 전에는 `fe-lint`만 기다렸고, 이제는 `fe-check`(테스트 포함)를 기다린다. `deploy-frontend-web`은 모든 검사 단계가 끝나야 돌기 때문에 배포 시점은 그대로다.
- **`ai/README.md`를 고치지 않은 이유**: 검사 명령 표의 CI job 칸(`ai-lint` 등)이 옛 이름으로 남는다. 이 파일은 `deploy-ai`의 `changes` 목록(이미지에 들어가는 파일)에 있어서, 고치면 머지 때 ai-worker가 재배포되고 돌던 배치가 끊긴다(S15P31A303-388). 다음 AI 이미지 변경 때 함께 고친다.
- **가독성**: 단계 구분을 job 칸 대신 로그 구역 이름(lint·build·test)으로 옮겼고, README 두 곳에 같은 이름을 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| PyYAML로 `.gitlab-ci.yml` 읽기, `needs`·`dependencies` 대상 확인 | job 15개, BE는 `be-check` 하나. 지운 job을 가리키는 `needs`·`dependencies` 없음 |
| `./gradlew checkstyleMain checkstyleTest assemble test --dry-run` | 순서 `compileJava → checkstyleMain → compileTestJava → checkstyleTest → … → assemble → test` |
| 로컬 Docker(`docker:27-dind` + `eclipse-temurin:25-jdk`, 빌드 캐시 끔, 의존성은 미리 받음)로 세 번 실행 | 125초·105초·97초(평균 약 109초), 로그 구역 3개 표시, 모두 통과 |
| 같은 조건으로 한 번 실행(제안서 방식, 데몬 끔) | 93초·114초·98초(평균 약 102초). 순서를 번갈아 잰 결과 차이는 오차 범위 |
| checkstyle 위반 1줄을 넣고 세 번 실행 | lint 구역에서 `checkstyleMain FAILED`, 24초에 실패, test 안 돎 |
| checkstyle 위반 1줄을 넣고 한 번 실행 | `checkstyleMain FAILED` 뒤에도 `test` 실행, 94초 뒤 실패 |
| YAML에서 꺼낸 `.fe` before_script + `fe-check` script를 `node:24`에서 실행 | lint·build·test 구역 3개, 테스트 32개 파일·454개 통과, 62초 |
| 위와 같고 FE 파일에 규칙 위반 변수 1줄 추가 | lint 구역에서 ESLint 오류로 멈춤, build·test 안 돎 |
| YAML에서 꺼낸 `.ai` before_script + `ai-check` script를 `python:3.12-slim`에서 실행 | 1434개 통과·38개 건너뜀, 22초. 처음에는 `ai/`만 넣어 backend 카탈로그를 읽는 테스트 1개가 실패했고, `backend/src/main/resources/catalog`를 함께 넣어 다시 통과(CI는 저장소 전체를 받는다) |
| 위와 같고 AI 파일에 안 쓰는 import 1줄 추가 | lint 구역에서 ruff F401로 멈춤, build·test 안 돎 |

- 생략·실행 불가 항목과 이유:
  - 서버 파이프라인 동작(`be-check` 한 칸 통과, JUnit 리포트, 배포 job 대기)과 전후 시간·MR 대기 5회 이상 비교는 머지 뒤 아래 「머지 후 측정」에 기록했다.
  - 로컬 측정은 개인 PC라 서버와 절대값이 다르다. 방식 비교와 실패 동작 확인에만 썼다.
  - 앱 코드 변경이 없어 `./gradlew build`는 따로 돌리지 않았다. 위 로컬 실행에서 같은 검사 명령이 통과했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`4de60a7`)에서 분리. push 전에 다시 확인한다.

위 로컬 측정은 **합친 뒤 실행 방식 두 가지의 비교**이고, 지금(job 3개)보다 빨라지는지는 보여 주지 않는다. 줄어드는 몫은 서버 로그로 어림했다. 최근 BE job 12개에서 job 시간에서 Gradle `BUILD SUCCESSFUL in` 시간을 뺀 준비 시간(컨테이너·소스·캐시 풀기·저장)은 다음과 같다.

| job | 준비 시간 |
| --- | --- |
| `be-lint` | 15~27초, 평균 약 22초 |
| `be-build` | 15~30초, 평균 약 21초 |
| `be-test` | 33~52초(dind 대기 포함) |

합치면 `be-lint`·`be-build`의 준비(약 40~45초)와 Gradle 새로 시작 두 번, job 사이 대기(한산할 때 중앙값 5초, 몰릴 때 수 분)가 없어진다. 테스트를 실제로 돌리는 경우 평소 약 50~60초(339초 중 15~18%)로 예상하며, 머지 뒤 실측으로 확인한다.

기준값(머지 뒤 비교용, 11/05 13:00 KST 이후 BE job 3개가 다 돈 파이프라인 24개 중앙값): 테스트를 실제로 돌린 경우 합계 339초(lint 77·build 40·test 226), `be-lint` 시작부터 `be-test` 끝까지 356초. 테스트가 빌드 캐시로 끝난 경우 합계 152초, 187초.

### 머지 후 측정 (11/06, GitLab API·job 로그)

MR !252는 12:22에 develop에 머지됐다(`e77e1ed`). 12:22~17:26 파이프라인 29개 중 check job이 돈 것을 모았다. 모든 job은 검사 Runner 2218에서 돌았고 모두 성공했다.

| job | 기준값(합치기 전) | 머지 뒤 | 변화(중앙값) |
| --- | --- | --- | --- |
| `be-check` | 합계 339초(테스트 실제 실행) | 7회 271~337초, 중앙값 315초 | 약 -24초(-7%) |
| `fe-check` | 합계 약 266초 | 13회 115~216초, 중앙값 159초 | 약 -107초(-40%) |
| `ai-check` | 합계 약 89초 | 6회 39~63초, 중앙값 48초 | 약 -41초(-46%) |

`be-check` 7회는 모두 테스트가 실제로 돌았다(`:test`가 `FROM-CACHE` 아님). 구역별 Gradle `BUILD SUCCESSFUL in` 시간은 다음과 같다.

| 파이프라인 | 종류 | job | lint | build | test | 캐시 |
| --- | --- | --- | --- | --- | --- | --- |
| #274359 | develop | 271초 | 41초 | 5초 | 3분 3초 | 적중(공유 전) |
| #275401 | develop | 308초 | 1분 51초 | 6초 | 2분 35초 | 없음 |
| #275507 | MR !257 | 324초 | 1분 43초 | 6초 | 2분 57초 | 없음 |
| #275708 | MR !262 | 315초 | 59초 | 5초 | 3분 25초 | 적중 |
| #275722 | develop | 337초 | 1분 34초 | 7초 | 3분 14초 | 적중 |
| #275767 | MR !265 | 318초 | 1분 21초 | 9초 | 3분 6초 | 적중 |
| #275790 | develop | 276초 | 1분 23초 | 9초 | 2분 29초 | 적중 |

- **준비 시간**: job 시간에서 Gradle 세 번의 합을 뺀 준비 시간은 35~46초다. 합치기 전 세 job의 준비 합(약 76~95초)보다 40~50초 줄어, 예상과 맞다.
- **전체가 덜 줄어든 이유**: Gradle 시간 합의 중앙값이 약 272초로, 기준값에서 준비를 뺀 몫(약 250초)보다 오히려 길다. 그래서 준비에서 줄인 몫이 상쇄됐다. test 구역이 2분 29초~3분 25초로 실행마다 1분 가까이 흔들리고, lint 구역도 41초~1분 51초로 흔들린다(동시에 도는 다른 job·캐시 여부). 7회로는 원인을 나누지 못했다.
- **MR 체감 대기**: 16:20~16:40에 파이프라인 9개가 몰렸을 때 생성부터 끝까지 MR은 175~560초, develop은 335~531초였다(develop은 배포 포함). job 대기는 최대 241초였다. 합치기 전 몰린 시간대(11/06 01:30~03:10)에는 파이프라인이 10~27분 걸렸다. 같은 날 S15P31A303-474(이중 실행 제거·캐시 공유)도 적용돼 있어, 줄어든 몫을 475만의 효과로 나누지는 못한다.
- **JUnit·배포 조건**: #275708·#275722·#275790의 테스트 리포트는 `be-check` 한 묶음에 1,074~1,090개, 실패 0개로 보인다. develop 파이프라인 #275722·#275790에서 `deploy-backend`는 `be-check`가 끝난 1~2초 뒤에 시작했다.
- **실패 동작**: 측정 기간에 실패한 check job이 없어, 서버에서 구역별 실패 표시는 보지 못했다. 로컬에서 lint 실패 시 뒤 구역이 돌지 않는 것은 위에서 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 먼저 정할 것 3개: 사용자가 계획서 기본안(한 job 안의 순서로 해석, 칸 하나·로그 구역으로 실패 위치 확인, 전체 합치기)으로 진행을 승인했다.
  - 없음. 서버 파이프라인 확인과 전후 5회 이상 비교를 4절 「머지 후 측정」에 기록했다(BE 7회, FE 13회, AI 6회).
  - FE·AI 적용 여부: 함께 적용하기로 결정했다(11/06).
- 남은 작업·위험
  - **머지 시점**: 릴리스 머지 뒤. 이 브랜치의 커밋·push·MR은 릴리스에 영향이 없다(push만으로는 파이프라인이 생기지 않고, develop에 머지하지 않으면 릴리스 MR에 섞이지 않는다).
  - **다시 돌리기**: 실패 뒤 다시 돌리면 lint부터 전부 다시 돈다. 빌드 캐시로 컴파일은 일부 줄어든다.
  - **칸 점유**: `be-check`가 칸을 약 5분(271~337초) 잡는다.
  - **BE 감소 폭**: 준비 시간은 예상대로 줄었지만 Gradle 시간이 흔들려 job 전체는 7%만 줄었다. 나빠지지는 않아 되돌리지 않는다. test 구역 편차(약 1분)를 줄이는 일은 이 티켓 범위 밖이다.
  - **되돌리기 기준**: BE 테스트 시간이 나빠지거나 실패 확인이 불편해지면 커밋을 되돌린다.
- 전달 상태: MR !252 develop 머지 완료(11/06 12:22). 머지 후 측정 기록은 `docs/S15P31A303-475-measure-result` 브랜치에서 커밋·MR 예정.
