# S15P31A303-369 — GitLab Runner 동시 실행 수 조정

## 1. 머리말

- 티켓: [S15P31A303-369](https://ssafy.atlassian.net/browse/S15P31A303-369)
- 브랜치: `ci/S15P31A303-369-runner-concurrency`
- 계획서: [S15P31A303-369-runner-concurrency.md](../../plan/infra/S15P31A303-369-runner-concurrency.md)
- 한 줄 요약: Runner 설치 스크립트가 `concurrent = 3`, 검사 Runner `limit = 2`, 배포 Runner `limit = 1`을 넣도록 바꾸고, 이미 등록된 서버에 같은 값을 반영하는 절차를 `infra/deploy/README.md`에 적었다. 서버 반영과 적용 후 측정은 아직이다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `infra/scripts/install-gitlab-runner.sh` | `CONCURRENT` 1 → 3, `CHECK_LIMIT=2` 추가, 검사 Runner 등록에 `--limit "$CHECK_LIMIT"` |
| `infra/scripts/register-deploy-runner.sh` | 배포 Runner 등록에 `--limit 1` |
| `infra/deploy/README.md` | "배포 Runner" 아래에 "Runner 동시 실행" 절 추가: 값·이유 표, 기존 서버 반영·되돌리기 명령 |

## 3. 코드

- **값을 나눈 이유**: `concurrent`는 `config.toml`에 등록된 Runner 전체의 상한이다. 검사·배포 Runner가 같은 파일을 쓰므로 `concurrent = 1`이면 두 Runner의 job이 모두 한 줄로 선다. 전체 3 = 검사 2 + 배포 1로 나누고, Runner별 `limit`으로 각각의 상한을 둔다.
- **검사 2개까지만**: 개발 서비스와 같은 EC2(4 vCPU, 15GiB, 스왑 없음)라 메모리가 바닥나면 서비스 컨테이너가 OOM으로 죽을 수 있다. 측정 시 사용 가능 메모리는 13GiB, 서비스 컨테이너 합계는 약 1GiB였다.
- **배포 1개**: 배포 job은 이미 `resource_group: dev-server`로 하나씩 실행된다. `limit = 1`은 같은 뜻을 Runner에도 두는 것이고, 배포가 검사 job 때문에 기다리지 않게 된다.
- **기존 서버는 손으로 고친다**: 두 스크립트는 이미 등록된 Runner를 다시 등록하지 않아 `--limit`이 새 설치에만 적용된다. 그래서 README에 백업 → 수정 → 확인 → 재시작 절차와 되돌리기 명령을 적었다. 확인 명령은 토큰 줄이 출력되지 않도록 `grep`으로 필요한 키만 본다.
- **스크립트 주석**: `install-gitlab-runner.sh`의 "한 번에 하나만" 주석을 새 값과 이유로 바꿨다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `bash -n infra/scripts/install-gitlab-runner.sh` | 성공 (문법 오류 없음) |
| `bash -n infra/scripts/register-deploy-runner.sh` | 성공 (문법 오류 없음) |
| `git ls-files --eol` (변경 3개 파일) | 모두 LF, `.gitattributes`의 `eol=lf`와 일치 |
| 변경 전 측정: GitLab API로 최근 develop 파이프라인 5개의 job 시간 | #260545 전체 724초 중 첫 job 전 대기 373초, #260246 전체 697초 중 272초. 같은 파이프라인 안에서 `ai-lint` 329초, `ai-test` 130초, `fe-web-export` 67초 대기 |

- 생략·실행 불가 항목과 이유:
  - `shellcheck`: 로컬에 설치되어 있지 않아 실행하지 못했다.
  - 스크립트 실제 실행: 서버에서 Runner를 다시 등록해야 해서 실행하지 않았다.
  - 서버 `config.toml` 확인·반영, 적용 후 동시 실행·메모리 확인: 서버 접근이 필요해 아직 하지 않았다. 사람이 서버에서 README 절차대로 진행한다.
  - FE·BE·AI 검사: 애플리케이션 코드 변경이 없어 실행하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`228b24a`)에서 브랜치를 만들었다. MR 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - [ ] 서버 `config.toml`에 `concurrent = 3`, 검사 Runner `limit = 2`, 배포 Runner `limit = 1` 적용
  - [ ] 적용 후 둘 이상의 파트가 바뀐 파이프라인에서 검사 job 2개가 동시에 실행되는 것을 확인
  - [ ] 동시 실행 중 서버 메모리 여유 확인(서비스 컨테이너 OOM 없음)
- 남은 작업·위험:
  - 서버의 실제 `config.toml`이 계획의 전제(Runner 2개, `concurrent = 1`, `limit` 없음)와 같은지 아직 확인하지 않았다.
  - 검사 job 2개가 동시에 돌면 각 job은 CPU를 나눠 써서 조금 느려질 수 있다. 대기 시간 감소와 비교해 적용 후 다시 측정한다.
  - `.gitlab-ci.yml`의 "Runner 1대", "검사용 Runner(동시 1개)" 주석은 범위 밖이라 그대로 두었다.
- 전달 상태: 커밋 2개(스크립트·README, 계획서·결과 문서). 미push·MR 없음.
