# S15P31A303-369 — GitLab Runner 동시 실행 수 조정

## 티켓·완료 기준

- 티켓: [S15P31A303-369](https://ssafy.atlassian.net/browse/S15P31A303-369)
- 브랜치: `ci/S15P31A303-369-runner-concurrency`
- 완료 기준:
  - [ ] 서버 `config.toml`에 `concurrent = 3`, 검사 Runner `limit = 2`, 배포 Runner `limit = 1` 적용
  - [ ] `install-gitlab-runner.sh`·`register-deploy-runner.sh`로 다시 설치해도 같은 값이 설정되도록 갱신
  - [ ] 적용 후 둘 이상의 파트가 바뀐 파이프라인에서 검사 job 2개가 동시에 실행되는 것을 확인
  - [ ] 동시 실행 중 서버 메모리 여유 확인(서비스 컨테이너 OOM 없음)
  - [ ] Runner 설정 관련 문서에 변경 값과 이유 반영

## 왜 필요한가

검사용 Runner(`oinkoink-dev-server`, docker)와 배포용 Runner(`oinkoink-deploy`, shell)는 같은 `/etc/gitlab-runner/config.toml`에 등록되어 있다. 이 파일의 `concurrent = 1`은 두 Runner를 합친 전체 상한이라 검사·배포 job이 모두 한 줄로 실행된다.

최근 develop 파이프라인 5개(#259956~#260545)를 GitLab API로 측정한 결과:

| 파이프라인 | 전체 | 첫 job 시작 전 대기 | job 실행 합계 |
| --- | --- | --- | --- |
| #260545 (BE) | 724초 | 373초 | 287초 |
| #260246 (BE+AI) | 697초 | 272초 | 391초 |
| #260465 (FE) | 213초 | 22초 | 183초 |

- 느린 파이프라인은 시간의 절반 이상을 다른 파이프라인이 Runner를 비우기를 기다리는 데 썼다.
- 같은 파이프라인 안에서도 서로 독립인 job이 기다린다: `ai-lint` 329초(`be-lint` 대기), `ai-test` 130초(`be-test` 대기), `fe-web-export` 67초(`fe-build` 대기).
- 가장 긴 job은 `be-test` 약 130초로, job 자체보다 대기가 병목이다.

서버(4 vCPU, 메모리 15GiB 중 13GiB 사용 가능, 서비스 컨테이너 합계 약 1GiB)는 검사 job 2개를 동시에 돌릴 여유가 있다. 스왑이 없어 메모리가 바닥나면 서비스 컨테이너가 OOM으로 죽을 수 있으므로 검사 job은 2개까지만 허용한다.

| 항목 | 지금 | 변경 |
| --- | --- | --- |
| 전체 `concurrent` | 1 | 3 |
| 검사 Runner `limit` | 없음(전체 상한만) | 2 |
| 배포 Runner `limit` | 없음(전체 상한만) | 1 |

배포 job은 이미 `resource_group: dev-server`로 한 번에 하나씩 실행되므로 배포 Runner `limit = 1`은 같은 동작을 Runner 쪽에서도 보장하는 것이다. 배포가 검사 job을 기다리지 않게 되는 효과가 있다.

## 할 일 — 파일 단위

- `infra/scripts/install-gitlab-runner.sh`: `CONCURRENT=1` → `3`으로 바꾸고 주석의 이유를 "검사 2 + 배포 1"로 고친다. 등록 명령에 `--limit 2`를 더한다.
- `infra/scripts/register-deploy-runner.sh`: 등록 명령에 `--limit 1`을 더한다.
- `infra/deploy/README.md`: "배포 Runner" 절의 "동시 실행은 1개라 검사와 배포가 줄을 선다"는 설명을 새 값과 이유로 고친다. 이미 등록된 서버에 값을 반영하는 절차(아래 "서버 반영")를 추가한다. 두 스크립트는 이미 등록된 Runner를 다시 등록하지 않으므로 `--limit`은 새로 등록할 때만 적용된다.
- `docs/result/infra/S15P31A303-369-runner-concurrency.md`: 결과 문서. 적용 전후 job 시간 비교를 포함한다.

### 서버 반영 (사람이 서버에서 실행)

1. `sudo cp /etc/gitlab-runner/config.toml /etc/gitlab-runner/config.toml.bak`으로 백업한다.
2. `sudo nano /etc/gitlab-runner/config.toml`에서 `concurrent = 3`으로 바꾸고, `name = "oinkoink-dev-server"` 블록에 `limit = 2`, `name = "oinkoink-deploy"` 블록에 `limit = 1`을 넣는다.
3. `sudo gitlab-runner restart` → `sudo gitlab-runner verify`로 두 Runner가 정상인지 확인한다.
4. 문제가 생기면 백업 파일을 되돌리고 재시작한다.

## 검증 — 단계 → 확인 방법

- 서버의 현재 값 확인 → `sudo grep -nE "^concurrent|name =|limit|executor" /etc/gitlab-runner/config.toml` 결과가 이 계획의 전제(Runner 2개, `concurrent = 1`, `limit` 없음)와 같은지 본다. 다르면 계획을 고친다.
- 스크립트 문법 → `bash -n infra/scripts/install-gitlab-runner.sh`, `bash -n infra/scripts/register-deploy-runner.sh`
- 서버 반영 → 위 `grep` 결과가 변경 값과 같고, GitLab Settings → CI/CD → Runners에서 두 Runner가 Online인지 확인
- 동시 실행 → BE·AI 등 둘 이상의 파트가 바뀐 MR 또는 develop 파이프라인에서 job 시간 측정 스크립트로 검사 job 2개의 실행 구간이 겹치는지, 대기 시간(`queued_s`)이 줄었는지 확인
- 서버 자원 → 검사 job 2개가 동시에 도는 동안 `free -h`, `docker stats --no-stream`, Grafana 메모리 그래프를 확인하고, 적용 후 `sudo dmesg | grep -i oom` 결과가 비어 있는지 확인
- 문서 → 변경한 README의 링크·명령을 다시 읽어 확인. 애플리케이션 코드 변경이 없으므로 FE·BE·AI 검사는 실행하지 않는다.

## 하지 않을 것

- `.gitlab-ci.yml` 수정. "Runner 1대", "검사용 Runner(동시 1개)" 같은 주석이 있지만, Runner는 여전히 1대이고 동시 실행 수만 늘어나므로 이번에는 고치지 않는다. 이 파일을 바꾸면 모든 파트의 검사가 실행되고 CI 담당자 승인도 필요하다.
- be-test의 Spring 컨텍스트 재사용, dind 이미지 캐시, `deploy-backend`의 이미지 빌드 시간 같은 job 내부 최적화. 대기 시간을 줄인 뒤 다시 측정하고 필요하면 별도 티켓으로 다룬다.
- Runner 추가 서버나 스왑 설정 같은 서버 구성 변경.

## 열린 질문

- 없음. 서버의 실제 `config.toml`이 전제와 다르면 검증 첫 단계에서 멈추고 다시 확인한다.
