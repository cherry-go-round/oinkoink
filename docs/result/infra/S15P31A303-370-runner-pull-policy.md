# S15P31A303-370 — 검사 Runner 이미지 pull 정책을 if-not-present로 변경

## 1. 머리말

- 티켓: [S15P31A303-370](https://ssafy.atlassian.net/browse/S15P31A303-370)
- 브랜치: `ci/S15P31A303-370-runner-pull-policy`
- 계획서: [S15P31A303-370-runner-pull-policy.md](../../plan/infra/S15P31A303-370-runner-pull-policy.md)
- 한 줄 요약: 검사 Runner 설치 스크립트가 `--docker-pull-policy if-not-present`로 등록하도록 바꾸고(MR !118), 개발 서버에 반영했다. job이 서버의 이미지를 그대로 쓰는 것은 확인했지만, `be-test` 준비 단계는 22초에서 18초로 4초만 줄었다. 준비 단계의 대부분은 이미지 확인이 아니라 dind 서비스 기동 대기였다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `infra/scripts/install-gitlab-runner.sh` | 검사 Runner 등록에 `--docker-pull-policy if-not-present`와 이유 주석 |
| `infra/deploy/README.md` | "검사 Runner 이미지 pull 정책" 절 추가: `always`와 비교표, 기존 서버 반영·확인 명령, "이미지 갱신" 소절(`docker pull` 반복문과 갱신 시점) |

## 3. 코드

- **검사 Runner에만 적용**: pull 정책은 docker executor 설정이다. 배포 Runner(shell)는 이미지를 쓰지 않으므로 바꾸지 않는다.
- **갱신은 사람이 한다**: `if-not-present`는 같은 태그의 새 버전을 받지 않는다. CI 이미지 다섯 개(`eclipse-temurin:25-jdk`, `node:24`, `python:3.12-slim`, `docker:27-dind`, `alpine:3.22`)는 모두 패치 버전이 바뀌는 태그라, README에 다섯 개를 한 번에 받는 반복문을 두고 시점을 "`.gitlab-ci.yml`의 이미지 버전을 올렸을 때와 한 달에 한 번"으로 정했다. 목록은 `.gitlab-ci.yml`의 `image:`·`services:` 값과 대조했다.
- **티켓 정정**: 티켓 완료 기준에는 처음에 움직이는 태그로 두 개만 적었으나, 다섯 개 모두 해당되어 티켓 본문을 고쳤다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `bash -n infra/scripts/install-gitlab-runner.sh` | 성공 (문법 오류 없음) |
| `grep -nE "^\s*image:\|- name: .*:" .gitlab-ci.yml` | `alpine:3.22`, `node:24`, `eclipse-temurin:25-jdk`, `docker:27-dind`, `python:3.12-slim` — README 갱신 목록과 일치 |
| `git ls-files --eol` (변경 2개 파일) | 모두 LF, `.gitattributes`의 `eol=lf`와 일치 |
| 적용 전 job 로그 | `be-test` 준비 단계 22초, `ci-check` 3초, `Using effective pull policy of [always]` |

### 서버 적용 후 (11/3, 사람이 서버에서 README 절차대로 반영)

검사 Runner 블록의 `[runners.docker]`에 `pull_policy = ["if-not-present"]`를 넣고 재시작한 뒤, develop(`104ab02`)에서 화면 실행한 파이프라인의 `be-test` 로그로 확인했다. 이 job은 다른 job과 겹치지 않고 실행됐다(`concurrent-0`).

| 확인 항목 | 적용 전 (11/2 `be-test`) | 적용 후 (11/3 `be-test`) |
| --- | --- | --- |
| 로그의 pull 정책 | `Using effective pull policy of [always]`, `Pulling docker image ...` | `Using effective pull policy of [if-not-present]`, `Using locally found image version due to "if-not-present" pull policy` (dind·job·helper 이미지 모두) |
| Preparing the "docker" executor | 22초 | 18초 |
| `./gradlew test` (step_script) | 1분 37초 | 1분 49초 |

- pull 정책은 의도대로 적용됐다. Docker Hub 확인 없이 서버의 이미지를 썼다.
- 준비 단계는 4초만 줄었다. 남은 18초는 대부분 `Waiting for services to be up and running`, 즉 job마다 새로 띄우는 `docker:27-dind`의 기동 대기다. 계획할 때는 이미지 확인이 준비 시간의 대부분이라고 봤지만 실제로는 작은 부분이었다.
- dind를 쓰지 않는 job(`ci-check`, lint·build 등)의 준비 시간은 이번에 측정하지 않았다. 적용 전에도 `ci-check`가 3초라 줄어들 여지가 작다.
- `step_script` 시간 차이(12초)는 테스트 실행 편차로, pull 정책과 관계없다.

- 생략·실행 불가 항목과 이유:
  - `shellcheck`: 로컬에 설치되어 있지 않아 실행하지 못했다.
  - README의 `docker pull` 갱신 명령: 아직 서버에서 실행하지 않았다. 다음 정기 갱신 때 확인한다.
  - 측정 횟수: `be-test` 1회씩만 비교했다.
  - FE·BE·AI 검사: 애플리케이션 코드 변경이 없어 실행하지 않았다.
- 최신 기준 브랜치 반영 여부: MR !118은 `origin/develop`(`943e539`) 기준으로 올렸다. 이 갱신은 머지 후 develop(`104ab02`)에서 이어서 작성했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다만 "준비 단계 시간이 줄어든 것"은 22초 → 18초로, 기대보다 효과가 작다.
- 남은 작업·위험:
  - 이미지 갱신을 잊으면 CI가 오래된 패치 버전으로 계속 돈다. 갱신 시점을 README에 적었지만 자동 알림은 없다.
  - `be-test` 준비 단계의 대부분은 dind 기동 대기이고, dind 안에서 PostgreSQL 이미지도 매번 받는다. 둘 다 이 설정으로는 줄지 않으므로 `be-test` 개선(1차 릴리스 이후)에서 함께 다룬다.
  - 효과는 작아도 Docker Hub 장애·요청 제한에 job이 영향을 받지 않게 된 점은 유지할 이유가 된다.
- 전달 상태: 스크립트·README·계획서·결과 문서는 MR !118로 develop에 머지(`104ab02`). 서버 반영 완료. 이 결과 문서 갱신은 후속 MR로 전달한다.
