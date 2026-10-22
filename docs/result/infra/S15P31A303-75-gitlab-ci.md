# S15P31A303-75 — GitLab CI 빌드·테스트 파이프라인 구성

## 1. 머리말

- 티켓: [S15P31A303-75](https://ssafy.atlassian.net/browse/S15P31A303-75)
- 브랜치: `ci/S15P31A303-75-gitlab-ci`
- 계획서: [S15P31A303-75-gitlab-ci.md](../../plan/infra/S15P31A303-75-gitlab-ci.md)
- 한 줄 요약: 개발 서버에 프로젝트 전용 GitLab Runner를 설치·등록했고, FE·BE·AI의 lint → build → test를 바뀐 파트만 실행하는 `.gitlab-ci.yml`을 작성했다. 실제 파이프라인 실행은 push 후 확인한다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `.gitlab-ci.yml` | 신규. 단계·파이프라인 생성 조건·파트별 job 9개 |
| `infra/scripts/install-gitlab-runner.sh` | 신규. 개발 서버에 Runner를 설치·등록하는 스크립트 |
| 개발 서버 (`k15a303.p.ssafy.io`) | GitLab Runner 19.5.0 설치, `oinkoink-dev-server`(#2218) 등록 |

job 구성:

| 파트 | lint | build | test | 실행 조건 |
| --- | --- | --- | --- | --- |
| 공통 | `ci-check` | - | - | 항상 |
| FE | `fe-lint` | `fe-build` | 없음 | `frontend/` 변경 + `frontend/package.json` 존재 |
| BE | `be-lint` | `be-build` | `be-test` | `backend/` 변경 + `backend/gradlew` 존재 |
| AI | `ai-lint` | `ai-build` | `ai-test` | `ai/` 변경 + `ai/requirements.txt` 또는 `ai/pyproject.toml` 존재 |

`.gitlab-ci.yml`이 바뀌면 모든 파트의 조건에 걸린다. 현재 BE·AI는 뼈대가 없어 job이 생성되지 않는다.

## 3. 코드

### Runner

- **설치 위치: 개발 서버.** SSAFY GitLab에는 공용(instance) Runner가 없다. 팀원 PC에 두면 그 PC가 꺼져 있을 때 모든 MR의 검사가 멈추므로 24시간 켜진 개발 서버에 둔다.
- **Runner 자체는 apt로 직접 설치**하고 job은 **docker executor**로 실행한다. job마다 새 컨테이너에서 실행해 서버에 Node·Java·Python을 설치하지 않고, 이전 job의 파일이 다음 job에 영향을 주지 않는다. Runner를 컨테이너로 띄우는 방식은 서버 Docker 소켓 연결이 추가로 필요해 택하지 않았다.
- **`concurrent = 1`**: 같은 서버에서 BE·AI·DB가 돌고 CPU가 버스트형(`t3.xlarge`)이라 CI를 한 번에 하나만 실행한다.
- **`privileged`**: BE 테스트의 Testcontainers가 job 안에서 `docker:dind`를 띄우기 위해 필요하다. 서버 `docker.sock`을 공유하지 않는 이유는 서버 Docker의 기본 바인딩이 `127.0.0.1`이라 job에서 테스트 DB에 접속하지 못하고, 테스트 컨테이너가 실제 서비스와 섞이기 때문이다.
- 토큰은 숨김 입력으로 받는다. 붙여넣기가 안 된 채 Enter를 치는 경우가 실제로 있어 `glrt-` 접두사를 확인한 뒤 등록하고, 등록 후 변수를 지운다.

### `.gitlab-ci.yml`

- **단계 `lint → build → test`**: 빠른 검사에서 실패하면 무거운 단계를 돌리지 않는다.
- **`workflow.rules`**: MR이 열린 브랜치의 push는 브랜치 파이프라인을 만들지 않는다. 그대로 두면 같은 검사가 두 번 돌아 Runner 1대의 대기열이 두 배가 된다.
- **`ci-check`**: 항상 실행되는 몇 초짜리 job. Git 컨벤션대로 `Pipelines must succeed`를 켜면 문서만 바꾼 MR은 job이 없어 파이프라인이 생기지 않고 머지가 막힌다.
- **`changes` + `exists`**: 바뀐 파트만 실행하고, 뼈대가 없는 파트는 건너뛴다. `exists`가 없으면 `backend/README.md` 하나만 생겨도 BE job이 실행되어 실패하고 상관없는 MR까지 머지가 막힌다.
- **`compare_to: refs/heads/develop`**: MR 없는 새 브랜치는 비교 기준이 없어 매번 전체가 실행된다.
- **`timeout`**: lint 10분, build 10~15분, test 15~20분. 없으면 멈춘 job이 기본 1시간 동안 Runner를 점유한다.
- **FE**: `node:24`(`frontend/.nvmrc`와 일치), `npm ci`(lock 파일 그대로 설치), `package.json`에 실제로 있는 `lint`·`format:check`·`typecheck`만 실행. build는 앱 빌드(EAS) 대신 `expo export --platform android`로 JS 번들 생성만 확인한다. `test` 스크립트가 없어 test job은 두지 않았다.
- **BE**: `eclipse-temurin:25-jdk`(BE 기술 스택 계획안의 Java 25 LTS). Checkstyle·assemble·test. Windows 커밋에서 빠지는 `gradlew` 실행 권한을 복구하고, CI에서 쓸모없는 Gradle 데몬을 끈다. test는 실패해도 JUnit 리포트를 남겨 MR 화면에 실패 테스트가 표시되게 한다.
- **AI**: `python:3.12-slim`. ruff·의존성 설치+`compileall`·pytest.
- 각 규칙 위에 "넣지 않으면 생기는 문제"를 주석으로 남겼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `sudo gitlab-runner verify` (개발 서버) | 성공. `oinkoink-dev-server` is valid |
| GitLab Settings > CI/CD > Runners | #2218 Online·Idle 확인 (이가은) |
| `/etc/gitlab-runner/config.toml` 확인 | `concurrent = 1`, executor docker, privileged, `/cache` 볼륨 |
| `bash -n infra/scripts/install-gitlab-runner.sh` | 성공 |
| `.gitlab-ci.yml` YAML 파싱 (js-yaml) | 성공. job 9개, `extends` 대상·stage 이름 확인 |
| `frontend/package.json` scripts 확인 | `lint`·`format:check`·`typecheck` 있음, `test` 없음 |
| `cd frontend && npm ci && npm run lint` (Node 24.18.0) | 통과 |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npx expo export --platform android` | 통과 (생성된 `dist/`는 삭제) |

- 생략·실행 불가 항목과 이유:
  - **실제 GitLab 파이프라인 실행**: push 전이라 아직 실행하지 않았다. push 후 FE job 통과, `ci-check` 생성, 경로 조건, 중복 방지, timeout 표시를 확인해야 한다.
  - **GitLab CI Lint**: 로컬에서 실행할 수 없다. push 후 Pipeline editor에서 확인한다.
  - **BE·AI job**: 뼈대가 없어 실행할 수 없다.
  - 스크립트로 Runner를 처음부터 설치하는 과정은 다시 실행하지 않았다. 서버에는 스크립트와 같은 명령을 단계별로 수동 실행했다.
- 최신 기준 브랜치 반영 여부: `git fetch origin` 후 `origin/develop`과 차이 없음 확인 (커밋 0개 차이).

## 5. 남은 것·위험

- 미충족 완료 기준:
  - lint → build → test 순서, 경로 조건, 중복 방지, timeout: 설정은 완료, **실제 파이프라인 확인 전**.
  - Testcontainers 실행 확인: 이 티켓에서 제외하고 BE 쪽 티켓(S15P31A303-76 예정)으로 이관. Jira 75의 완료 기준 수정이 필요하다.
- 남은 작업·위험:
  - BE 뼈대가 올라오면 `checkstyleMain` 작업이 없으면 `be-lint`가 실패한다. BE 계획안에 Checkstyle 14.3.0이 포함되어 있으나 실제 설정 여부를 확인해야 한다. Java 버전·`gradlew` 위치도 같이 확인한다.
  - BE test는 job마다 PostgreSQL/PostGIS 이미지를 새로 받는다. 시간이 timeout(20분)에 가까워지면 조정한다.
  - `Pipelines must succeed` 설정은 사람이 GitLab에서 켠다. 이 CI가 머지되기 전에 켜면 Runner·CI가 없는 MR이 막힐 수 있으므로 머지 후에 켠다.
  - Runner와 서비스가 같은 서버를 쓴다. CI 실행 중 CPU 크레딧 소모는 모니터링 작업에서 확인한다.
- 전달 상태: 미커밋·미push·MR 없음. Jira 75 `진행 중` 변경과 완료 기준 수정은 Jira 연동 장애(403)로 이가은에게 요청함.
