# S15P31A303-369 — GitLab Runner 동시 실행 수 조정

## 1. 머리말

- 티켓: [S15P31A303-369](https://ssafy.atlassian.net/browse/S15P31A303-369)
- 브랜치: `ci/S15P31A303-369-runner-concurrency`
- 계획서: [S15P31A303-369-runner-concurrency.md](../../plan/infra/S15P31A303-369-runner-concurrency.md)
- 한 줄 요약: Runner 설치 스크립트가 `concurrent = 3`, 검사 Runner `limit = 2`, 배포 Runner `limit = 1`을 넣도록 바꾸고(MR !115), 같은 값을 개발 서버에 반영했다. 적용 후 BE+AI 머지 파이프라인의 대기 합계가 1,069초에서 17초로 줄었다. 대신 동시 실행 중에는 CPU를 나눠 써서 job 하나하나는 느려진다.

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

### 서버 적용 후 (11/3, 사람이 서버에서 README 절차대로 반영)

| 명령·확인 방법 | 결과 |
| --- | --- |
| `sudo grep -nE "^concurrent\|name =\|limit\|executor" /etc/gitlab-runner/config.toml` | `concurrent = 3`, `oinkoink-dev-server` 블록 `limit = 2`, `oinkoink-deploy` 블록 `limit = 1` |
| `docker ps` (검사 job 실행 중) | `runner-...-concurrent-0-...-build`, `runner-...-concurrent-1-...-build` 두 컨테이너가 동시에 실행 |
| `free -h` (검사 job 실행 중) | 사용 가능 12GiB (적용 전 13GiB). 서비스 컨테이너 메모리는 적용 전과 비슷 |
| `sudo dmesg -T \| grep -iE "out of memory\|killed process"` | 출력 없음 |
| `docker ps --format "{{.Names}}\t{{.Status}}"` | 서비스 컨테이너 모두 수 시간~수일째 `Up`, 재시작 없음 |

측정 조건: develop 머지로 생긴 #261715(BE+AI, push)와, 같은 커밋으로 화면에서 실행한 #261719(FE+BE+AI 전체 검사, web)가 동시에 돌았다. 일부러 부하를 겹친 경우라 평소보다 경쟁이 심하다.

| 항목 | 적용 전 #260246 (BE+AI, push) | 적용 후 #261715 (BE+AI, push) |
| --- | --- | --- |
| 전체 | 697초 | 483초 |
| 대기 합계 | 1,069초 | 17초 |
| 첫 job 시작 전 대기 | 272초 | 1초 |
| `ai-lint` 대기 | 329초 | 6초 (`be-lint`와 동시 시작) |
| `ai-test` 대기 | 130초 | 1초 (`be-test`와 동시 시작) |

두 파이프라인 모두 job 실행 합계가 전체 시간보다 크다(#261715 540초 > 483초, #261719 581초 > 448초). job이 실제로 겹쳐 실행됐다. 두 파이프라인은 08:59:35에 시작해 09:09:32에 모두 끝났다(약 10분).

대신 job 하나의 실행 시간은 늘었다.

| job | 적용 전 | 적용 후 (부하 겹침) |
| --- | --- | --- |
| `be-lint` | 47~48초 | 85~94초 |
| `be-test` | 127~130초 | 140~175초 |
| `fe-build` | 64초 | 121초 |
| `deploy-backend` | 71~75초 | 140초 |

4 vCPU에서 job이 최대 3개(검사 2 + 배포 1) 동시에 돌기 때문이다. `deploy-backend`는 서버에서 직접 `docker build`를 하므로 검사 job과 겹치면 가장 크게 느려진다.

- 생략·실행 불가 항목과 이유:
  - `shellcheck`: 로컬에 설치되어 있지 않아 실행하지 못했다.
  - 스크립트 실제 실행: 서버에서 Runner를 다시 등록해야 해서 실행하지 않았다. 서버 값은 README 절차로 직접 고쳤다.
  - FE·BE·AI 검사: 애플리케이션 코드 변경이 없어 실행하지 않았다.
  - 메모리 최고치: `free -h`는 검사 컨테이너가 시작되고 14초 뒤에 쟀다. 무거운 단계가 한창일 때의 최고치는 아닐 수 있다.
- 최신 기준 브랜치 반영 여부: MR !115는 `origin/develop`(`228b24a`) 기준으로 올렸다. 이 갱신은 머지 후 develop(`943e539`)에서 이어서 작성했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 서버 적용·동시 실행·메모리 확인은 위 "서버 적용 후"에 기록했다.
- 남은 작업·위험:
  - 동시 실행 중 job이 1.3~2배 느려진다. 대기가 사라진 효과가 더 커서 유지하되, job 자체를 줄이는 일은 후속으로 다룬다: 이미지 pull 정책(별도 티켓), `be-test`의 Spring 컨텍스트·DB 컨테이너 재사용(1차 릴리스 이후).
  - 메모리 최고치를 확인하지 못했다. 며칠간 Grafana 메모리 그래프를 본다.
  - `.gitlab-ci.yml`의 "Runner 1대", "검사용 Runner(동시 1개)" 주석은 범위 밖이라 그대로 두었다.
- 전달 상태: 스크립트·README·계획서·결과 문서는 MR !115로 develop에 머지(`a7ec55e`). 서버 반영 완료. 이 결과 문서 갱신은 후속 MR로 전달한다.
