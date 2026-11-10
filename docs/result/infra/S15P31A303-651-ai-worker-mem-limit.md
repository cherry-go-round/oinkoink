# S15P31A303-651 — [Infra] ai-worker 메모리 한도 3GB로 올려 배치 OOM 막기

## 1. 머리말

- 티켓: [S15P31A303-651](https://ssafy.atlassian.net/browse/S15P31A303-651)
- 브랜치: `fix/S15P31A303-651-ai-worker-mem-limit`
- 계획서: [S15P31A303-651-ai-worker-mem-limit.md](../../plan/infra/S15P31A303-651-ai-worker-mem-limit.md)
- 한 줄 요약: ai-worker의 `mem_limit`을 1g에서 3g로 올려, HWP→PDF 변환과 python이 겹쳐 생긴 11/11 배치 OOM을 막는다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `infra/deploy/ai-compose.yaml` | ai-worker `mem_limit: 1g` → `3g`, 바로 위 주석에 OOM 사유와 티켓 번호 추가 |
| `infra/deploy/README.md` | AI 배포 표의 `oinkoink-ai-worker` 메모리 `1GB` → `3GB` |

ai-api(`512m`)와 다른 컨테이너의 한도는 바꾸지 않았다.

## 3. 코드

- 11/11 05:22:16에 ai-worker 컨테이너가 한도(1GB)를 넘어 커널 OOM killer에 죽었다. 같은 컨테이너의 `soffice.bin`(HWP→PDF 변환, 약 540MB)과 `python`(약 540MB)이 겹친 것이 원인이다. docker가 컨테이너를 자동으로 다시 띄웠고, 새 워커가 시작하면서 실행 중이던 `DAILY:2026-11-11` 배치를 FAILED로 닫았다. 공고는 저장되지 않았다.
- 서버 가용 메모리가 약 13GB이고 `mem_limit`은 예약이 아닌 상한이라, 평소 사용량은 늘지 않는다. `soffice` 한 개가 1~1.5GB까지 커져도 견디도록 3GB로 정했다.
- 변환을 별도 프로세스로 나누는 일은 이번 범위에서 뺐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `docker compose -f infra/deploy/ai-compose.yaml config` (`AI_IMAGE` 지정) | 실행 불가. `env_file`이 서버 전용 절대 경로(`/opt/oinkoink/env/ai-worker.env`)라 Windows 로컬에서 파일을 찾지 못해 실패했다 |
| `python`으로 `ai-compose.yaml`을 `yaml.safe_load`해 서비스별 `mem_limit` 출력 | 성공. `ai-api 512m`, `ai-worker 3g` |
| `git diff` 검토 | 변경은 두 파일의 해당 줄뿐이다 |

- 생략·실행 불가 항목과 이유: compose config는 위 이유로 실행하지 못했다. 배포 후 `docker inspect -f '{{.HostConfig.Memory}}' oinkoink-ai-worker`가 `3221225472`인지, 배치 재실행이 OOM 없이 끝나는지는 서버 확인이라 하지 않았다.
- 최신 기준 브랜치 반영 여부: 방금 `git pull --ff-only origin develop`으로 최신 `develop`에서 분기했다. MR 직전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 배포 후 메모리 한도 확인, 배치 재실행의 OOM 없는 완료. 둘 다 서버에서 재현님이 확인한다.
- 남은 작업·위험: 배포 후 ai-worker 최대 메모리가 2GB를 넘으면 `soffice` 변환 분리를 별도 티켓으로 서두른다. 같은 배치의 S3 `llm/` 기록 290개는 재실행 때 재사용될 수 있다.
