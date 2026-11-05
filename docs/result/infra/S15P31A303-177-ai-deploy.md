# S15P31A303-177 — ai-api·ai-worker 개발 서버 배포 환경 구성

## 1. 머리말

- 티켓: [S15P31A303-177](https://ssafy.atlassian.net/browse/S15P31A303-177)
- 브랜치: `chore/S15P31A303-177-ai-deploy`
- 계획서: [S15P31A303-177-ai-deploy.md](../../plan/infra/S15P31A303-177-ai-deploy.md)
- 한 줄 요약: develop 머지 때 AI 이미지 하나로 ai-api(내부망 판정 API)와 ai-worker(상시 배치 컨테이너)를 개발 서버에 자동 배포하고, 실패하면 이전 버전으로 되돌리게 했다. ai-worker는 진입점(-229)이 생기기 전까지 대기 상태로 뜬다.

## 2. 구조

- `infra/deploy/ai-compose.yaml`(새 파일): 프로젝트 `oinkoink-ai`. `ai-api`(512MB, `ai-api.env` 선택), `ai-worker`(1GB, `ai-worker.env` 필수, 진입점 확인 후 실행·대기). 둘 다 `restart: unless-stopped`, `oinkoink` 네트워크, 포트 없음.
- `infra/deploy/deploy-ai.sh`(새 파일, 실행 권한): 지금 버전 기억 → 빌드 → 교체 → 상태 확인 → 실패 시 되돌림 → 옛 이미지 정리.
- `.gitlab-ci.yml`: `deploy-ai` job(배포 Runner, `resource_group: dev-server`, `dependencies: []`, `environment: dev-ai`).
- `infra/deploy/README.md`: "AI 배포" 절(구성, 흐름, 서버 준비, 확인·실패 시), 구성 표·"앞으로" 정리.
- `infra/deploy/compose.yaml`: 머리 주석의 AI 위치를 `ai-compose.yaml`로.

## 3. 코드

- **계획 변경(10/29 AI 담당 답변)**: 배치 시각은 BE Spring 스케줄러가 정하고, ai-worker는 작업 테이블을 보는 상시 컨테이너가 됐다. 처음 계획의 서버 cron·`run-ai-worker.sh`·`current` 태그를 없앴다.
- **compose 파일 분리**: 백엔드 `compose.yaml`은 `BACKEND_IMAGE`가 필수라, 같은 파일이면 두 배포가 서로의 이미지 변수를 알아야 한다. 나누면 백엔드만 바뀐 머지에서 AI가 재시작되지 않고 반대도 같다.
- **ai-worker 대기 장치**: 진입점 `python -m oinkoink_ai.worker`가 아직 없어 그대로 띄우면 재시작을 반복한다. `command`에서 `importlib.util.find_spec`으로 진입점이 있는지 보고, 있으면 `os.execvp`로 진입점에 프로세스를 넘기고(신호·종료 코드가 그대로 전달됨), 없으면 로그 한 줄을 남기고 `signal.pause()`로 대기한다. 대기 중에도 `docker stop`에 바로 끝나도록 SIGTERM을 받는다. -229가 머지되면 `ai/` 변경으로 이 job이 돌아 인프라 수정 없이 진입점이 실행된다.
- **ai-worker 상태 확인**: HTTP 포트가 없어 `/health` 대신 "15초 동안 실행 중이고 재시작 0회"로 본다. 진입점은 생겼는데 env 값이 빠져 바로 꺼지는 경우를 잡아 대기 버전으로 되돌린다.
- **되돌리기는 두 컨테이너 함께**: 같은 이미지라 한쪽만 되돌리면 버전이 섞인다. 이전 이미지는 ai-api 컨테이너에서 읽는다.
- **`dependencies: []`**: 이미지를 저장소의 `ai/`에서 직접 빌드해 앞 job의 artifact(웹 빌드 등)를 받지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `bash -n infra/deploy/deploy-ai.sh` | 문법 오류 없음 |
| `npx js-yaml .gitlab-ci.yml` | 파싱 성공 |
| `BACKEND_IMAGE=x docker compose -f infra/deploy/compose.yaml config -q` | 성공 |
| `docker:28.5.1-cli` 컨테이너(리눅스, 로컬 Docker 소켓)에서 `deploy-ai.sh qx001` — 첫 배포, 진입점 없음 | 성공. ai-api UP, worker 로그 "진입점이 아직 없어 대기합니다" |
| 같은 방법, `main.py`에 시작 실패를 넣은 `test2` | 4단계 실패 → 두 컨테이너 로그 출력 → `qx001`로 되돌리기 성공, exit 1 |
| 임시 `worker/__main__.py`(계속 실행)를 넣은 `test3` | 성공. worker 로그 "test worker started" — 진입점으로 넘어감 |
| 임시 `__main__.py`(바로 `sys.exit(1)`)를 넣은 `test4` | 4단계 실패(재시작 감지) → `test3`으로 되돌리기 성공, exit 1 |
| `docker port oinkoink-ai-api`, `docker port oinkoink-ai-worker` | 빈 출력(외부 포트 없음) |
| 같은 네트워크에서 `curl http://ai-api:8000/health` | `{"status":"UP"}` |
| 대기 중인 worker `docker stop` | 0초 만에 정지(SIGTERM 처리) |
| 성공 배포 뒤 이미지 정리 | `qx001~3` 3개 유지 |
| `git diff --check`, `git status` | 문제 없음, env 파일·키 없음 |

- 시험용 임시 파일(`main.py` 수정, `__main__.py`)은 컨테이너 안 복사본에만 만들었고 저장소에 남기지 않았다. 시험 컨테이너·이미지·네트워크는 지웠다.
- 생략·실행 불가 항목과 이유: 서버 실제 배포(배포 Runner에서 `deploy-ai` job), backend 컨테이너가 있는 서버 네트워크에서의 `/health`, 서버 포트 확인은 머지 후에만 가능하다. 사용자가 서버에서 확인한다.
- 최신 기준 브랜치 반영 여부: 작업 시작 시 `origin/develop`(56982d6)으로 맞췄다.

## 5. 남은 것·위험

- 미충족 완료 기준: 서버 배포 확인(머지 후). Jira 완료 기준 중 "배치 스케줄 설정·실행 시각 문서화", "정해진 시각에 배치 실행 로그 확인"은 Spring 관리·-229 이후라 이 티켓에서 하지 않는다. Jira 수정안은 계획서에 있다.
- 남은 작업·위험
  - -229 머지 전까지 `ai-worker.env`에 GMS·Upstage·공공데이터·`POSTGRES_*` 값을 채워야 한다. 빠지면 -229 배포가 실패하고 대기 버전으로 되돌아간다.
  - DB 계정 `ai_worker`·`ai_api`와 권한은 -158에서 만든다.
  - -229가 안정되면 ai-worker `command`의 대기 장치를 진입점 한 줄로 줄인다.
  - 메모리 제한(ai-api 512MB, ai-worker 1GB)은 -229 실측 뒤 조정한다.
  - 이 MR은 `.gitlab-ci.yml`을 바꿔 머지 때 `deploy-backend`도 한 번 다시 돈다(백엔드 변경 없음, 같은 커밋으로 재배포).
  - 루트 `compose.yaml`이 develop에 없다(-77 완료 상태). -268이 기다리고 있어 팀 확인이 필요하다.
- 전달 상태: 사용자 승인 후 커밋함(배포 설정 1개, 계획서·결과 문서 1개, 이 전달 상태 수정 1개). 별도 승인 후 push하고 `develop` 대상 MR을 만들었다. 머지는 사람이 한다. 머지 후 서버에서 두 컨테이너·`/health`·포트를 확인하고 Jira 완료 기준 수정과 함께 완료 처리.
