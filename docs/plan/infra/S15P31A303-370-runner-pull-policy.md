# S15P31A303-370 — 검사 Runner 이미지 pull 정책을 if-not-present로 변경

## 티켓·완료 기준

- 티켓: [S15P31A303-370](https://ssafy.atlassian.net/browse/S15P31A303-370)
- 브랜치: `ci/S15P31A303-370-runner-pull-policy`
- 완료 기준:
  - [ ] 서버 config.toml의 검사 Runner `[runners.docker]`에 `pull_policy = ["if-not-present"]` 적용
  - [ ] `install-gitlab-runner.sh`로 다시 설치해도 같은 값이 설정되도록 갱신
  - [ ] 적용 후 job 로그에 `pull policy of [if-not-present]`가 찍히고 준비 단계 시간이 줄어든 것을 확인
  - [ ] 움직이는 태그 이미지 갱신 방법을 문서에 기록

## 왜 필요한가

검사용 Runner(`oinkoink-dev-server`)는 pull 정책이 기본값 `always`라 job마다 job 이미지, 서비스 이미지(`docker:27-dind`), helper 이미지가 바뀌었는지 Docker Hub에 확인한다. `be-test`는 준비 단계(Preparing the "docker" executor)에만 22초, `ci-check`도 3초가 걸렸다. 파이프라인마다 job 수(5~9개)만큼 반복되고, Docker Hub가 느리거나 요청 제한에 걸리면 job이 실패한다.

`if-not-present`는 서버에 같은 이름의 이미지가 있으면 확인 없이 쓰고, 없을 때만 받는다. 검사 내용과 결과는 같다. 이 Runner는 이 프로젝트 전용(Lock to current projects)이라 다른 프로젝트가 캐시된 이미지를 쓰는 문제는 없다.

대신 태그가 같은 새 버전을 자동으로 받지 않는다. CI가 쓰는 이미지는 모두 버전 일부만 고정한 태그다: `eclipse-temurin:25-jdk`, `node:24`, `python:3.12-slim`, `docker:27-dind`, `alpine:3.22`. 보안 패치 등을 받으려면 서버에서 직접 `docker pull`한다.

## 할 일 — 파일 단위

- `infra/scripts/install-gitlab-runner.sh`: 검사 Runner 등록에 `--docker-pull-policy if-not-present`와 이유 주석을 더한다.
- `infra/deploy/README.md`: "Runner 동시 실행" 다음에 "검사 Runner 이미지 pull 정책" 절을 추가한다. 값·이유, 이미 등록된 서버에 반영하는 절차, 이미지 갱신 명령(`docker pull` 목록)과 갱신 시점(예: 버전을 올릴 때, 한 달에 한 번)을 적는다.
- `docs/result/infra/S15P31A303-370-runner-pull-policy.md`: 결과 문서. 적용 전후 준비 단계 시간 비교를 포함한다.

### 서버 반영 (사람이 서버에서 실행)

1. `sudo cp /etc/gitlab-runner/config.toml /etc/gitlab-runner/config.toml.bak`으로 백업한다.
2. `sudo nano /etc/gitlab-runner/config.toml`에서 `name = "oinkoink-dev-server"` 블록의 `[runners.docker]` 아래에 `pull_policy = ["if-not-present"]`를 넣는다. 배포 Runner(shell)는 이미지를 쓰지 않으므로 바꾸지 않는다.
3. `sudo gitlab-runner restart` → `sudo gitlab-runner verify`.
4. 문제가 생기면 백업을 되돌리고 재시작한다.

## 검증 — 단계 → 확인 방법

- 스크립트 문법 → `bash -n infra/scripts/install-gitlab-runner.sh`
- 서버 반영 → `sudo grep -nE "name =|pull_policy" /etc/gitlab-runner/config.toml`에서 검사 Runner 블록에만 `pull_policy = ["if-not-present"]`가 있는지 확인
- 정책 적용 → 적용 후 job 로그에 `Using effective pull policy of [if-not-present]`가 찍히는지 확인
- 효과 → `be-test`·`ci-check`의 준비 단계 시간을 적용 전(22초, 3초)과 비교. 파이프라인은 develop에서 화면 실행(Run pipeline)으로 만든다(배포 job은 생기지 않음)
- 갱신 명령 → README의 `docker pull` 명령을 서버에서 한 번 실행해 오류 없이 받아지는지 확인
- 문서 → 변경한 README의 명령을 다시 읽어 확인. 애플리케이션 코드 변경이 없으므로 FE·BE·AI 검사는 실행하지 않는다.

## 하지 않을 것

- `.gitlab-ci.yml`의 이미지 태그를 정확한 버전(digest 등)으로 고정하는 일. CI 설정 변경이라 범위가 다르다.
- `be-test`의 dind 안에서 PostgreSQL 이미지를 매번 받는 문제. job마다 새 dind가 뜨므로 이 설정으로는 바뀌지 않는다. `be-test` 개선 티켓에서 다룬다.
- 배포 Runner(shell) 설정 변경.

## 열린 질문

- 이미지 갱신 주기. 계획은 "버전을 올릴 때와 한 달에 한 번"으로 적는다. 다른 주기를 원하면 알려준다.
