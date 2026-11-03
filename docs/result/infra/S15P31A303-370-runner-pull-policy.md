# S15P31A303-370 — 검사 Runner 이미지 pull 정책을 if-not-present로 변경

## 1. 머리말

- 티켓: [S15P31A303-370](https://ssafy.atlassian.net/browse/S15P31A303-370)
- 브랜치: `ci/S15P31A303-370-runner-pull-policy`
- 계획서: [S15P31A303-370-runner-pull-policy.md](../../plan/infra/S15P31A303-370-runner-pull-policy.md)
- 한 줄 요약: 검사 Runner 설치 스크립트가 `--docker-pull-policy if-not-present`로 등록하도록 바꾸고, 기존 서버 반영 절차와 CI 이미지 갱신 방법을 `infra/deploy/README.md`에 적었다. 서버 반영과 적용 후 측정은 아직이다.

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

- 생략·실행 불가 항목과 이유:
  - `shellcheck`: 로컬에 설치되어 있지 않아 실행하지 못했다.
  - 서버 반영, 적용 후 job 로그·준비 단계 시간 확인, `docker pull` 명령 실행: 서버 접근이 필요해 아직 하지 않았다. 사람이 README 절차대로 진행한다.
  - FE·BE·AI 검사: 애플리케이션 코드 변경이 없어 실행하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`943e539`)에서 브랜치를 만들었다. MR 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - [ ] 서버 config.toml의 검사 Runner `[runners.docker]`에 `pull_policy = ["if-not-present"]` 적용
  - [ ] 적용 후 job 로그에 `pull policy of [if-not-present]`가 찍히고 준비 단계 시간이 줄어든 것을 확인
- 남은 작업·위험:
  - 이미지 갱신을 잊으면 CI가 오래된 패치 버전으로 계속 돈다. 갱신 시점을 README에 적었지만 자동 알림은 없다.
  - `be-test`의 dind 안에서 PostgreSQL 이미지를 매번 받는 시간은 이 설정으로 줄지 않는다(범위 밖).
- 전달 상태: 커밋 2개(스크립트·README, 계획서·결과 문서)를 develop 대상 MR로 전달. 미머지, 서버 미반영.
