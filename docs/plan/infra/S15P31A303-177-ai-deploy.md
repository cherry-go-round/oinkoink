# S15P31A303-177 — ai-api·ai-worker 개발 서버 배포 환경 구성

## 티켓·완료 기준

- 티켓: [S15P31A303-177](https://ssafy.atlassian.net/browse/S15P31A303-177)
- 브랜치: `chore/S15P31A303-177-ai-deploy`
- 완료 기준(10/29 AI 담당 답변으로 범위 조정, Jira 수정 필요 — 아래 "Jira 완료 기준 수정안"):
  - [ ] ai-api 개발 서버 배포, backend와 같은 네트워크에서 ai-api /health 응답 확인
  - [ ] ai-worker 컨테이너 개발 서버 배포(진입점이 생기기 전에는 대기 상태로 `Up`)
  - [ ] 외부 포트 노출 없음
  - [ ] develop 머지 때 AI가 자동 배포되고, 실패하면 이전 버전으로 되돌아감

크기: 큼. 새 compose 파일, 배포 스크립트, CI job을 함께 다룬다.

## 왜 필요한가

AI 구조가 확정됐다(10/29, AI 담당 답변 「AI 컨테이너 운영 정리」). 이미지 하나(`ai/Dockerfile`, -50)로 두 컨테이너를 띄운다.

```
[backend (Spring)] --정해진 시각에 POST--> [ai-api] --작업 행 기록--> [DB: ai 스키마 작업 테이블]
                                                                            │
                                                     [ai-worker] <--작업 가져감┘
```

- **ai-api**: 판정 API(-273) + 배치 트리거 받기. 지금 개발 서버에 없어서 backend가 부를 곳이 없다.
- **ai-worker**: 계속 떠 있으면서 작업 테이블을 보고, 작업이 있으면 수집·파싱·추출·저장을 한다.
- **배치 시각은 Spring 스케줄러(BE)가 관리한다.** 서버 cron은 두지 않는다.

## 처음 계획에서 바뀐 것

| | 처음 계획 | 답변 이후 |
| --- | --- | --- |
| 배치 시각 | 서버 cron, 매일 03:00 | Spring이 관리(임시안 매일 19:00 + 마감 임박 시 07:00). 서버 몫 아님 |
| ai-worker | 한 번 돌고 끝나는 컨테이너(`profiles: [batch]`) | 상시 컨테이너, `restart: unless-stopped`, 1개 |
| 서버 파일 | cron 파일, `run-ai-worker.sh`, `/opt/oinkoink/ai/` 사본 | 필요 없음 |
| `oinkoink-ai:current` 태그 | cron이 쓸 이미지 | 필요 없음. 두 컨테이너를 같은 이미지로 함께 교체 |

## 결정

- **AI는 백엔드와 다른 compose 파일: `infra/deploy/ai-compose.yaml`** (프로젝트 이름 `oinkoink-ai`)
  - `compose.yaml`은 `BACKEND_IMAGE`가 없으면 실행되지 않는다. 나누면 백엔드 배포와 AI 배포가 서로 이미지 변수를 몰라도 되고, 한쪽만 바뀐 머지에서 다른 쪽이 재시작되지 않는다(-277 DB 분리와 같은 이유).
- **배포는 백엔드와 같은 방식: `deploy-ai.sh` + CI `deploy-ai` job**
  - develop push + `ai/**`·`infra/deploy/ai-compose.yaml`·`infra/deploy/deploy-ai.sh`·`.gitlab-ci.yml`이 바뀌었을 때. 배포 Runner(`deploy` 태그), `resource_group: dev-server`, `dependencies: []`.
  - 순서: 지금 버전 기억 → 이미지 빌드(`oinkoink-ai:<커밋>`) → 두 컨테이너 교체 → 상태 확인(ai-api `/health` UP, ai-worker 재시작 없이 실행 중) → 실패하면 둘 다 이전 이미지로 되돌림 → 옛 이미지 정리(최근 3개).
- **ai-api**: 포트를 열지 않는다. `oinkoink` 네트워크에서 `ai-api:8000`으로만 닿는다. 이미지 기본 CMD(uvicorn, worker 2). 메모리 512MB.
  - 비밀값 자리: `/opt/oinkoink/env/ai-api.env`(`required: false`). 지금은 넣을 값이 없고, DB 값은 배치 트리거(-229)·판정 DB 로더(-276) 때 넣는다.
- **ai-worker**: 상시 컨테이너, 메모리 1GB, 1개.
  - 비밀값: -157에서 만든 `/opt/oinkoink/env/ai-worker.env`(S3 키 있음). GMS·Upstage·공공데이터·`POSTGRES_*`(`ai_worker` 계정)는 -229 머지 전까지 서버에서 사람이 채운다.
  - **진입점(`python -m oinkoink_ai.worker`)은 -229에서 생긴다.** 그 전에 띄우면 바로 꺼지고 재시작을 반복한다. 그래서 compose `command`에서 진입점이 있는지 먼저 보고, **없으면 로그 한 줄을 남기고 대기**, 있으면 진입점을 실행한다. -229가 머지되면 `ai/**` 변경으로 이 job이 다시 돌아 인프라 수정 없이 진짜 worker로 바뀐다.
  - 이 확인 장치는 임시다. -229가 안정되면 `command`를 진입점 한 줄로 줄인다(결과 문서 남은 작업).
- **모니터링**: cAdvisor가 컨테이너를 자동으로 잡으므로 설정 변경이 없다.

## 할 일 — 파일 단위

- `infra/deploy/ai-compose.yaml` (신규): `ai-api`, `ai-worker`. 두 서비스 모두 `image: ${AI_IMAGE:?...}`, `TZ=Asia/Seoul`, `mem_limit`, `restart: unless-stopped`, `oinkoink` 네트워크(external), 포트 없음.
- `infra/deploy/deploy-ai.sh` (신규): 위 배포 순서. `deploy-backend.sh`와 같은 구조·출력 형식.
- `.gitlab-ci.yml`: `deploy-ai` job. `deploy-backend`와 같은 형식. `environment: dev-ai`.
- `infra/deploy/README.md`: AI 배포 흐름, 서버 준비(env 파일), 실패 시 확인, 수동 배포·되돌리기. "앞으로"의 AI 문구 정리.
- `infra/deploy/compose.yaml`: 머리 주석 "AI는 추후 이 파일에 추가한다" → `ai-compose.yaml`.

## 검증 — 단계 → 확인 방법

- 로컬 문법 → `docker compose -f infra/deploy/ai-compose.yaml config -q`(AI_IMAGE 임시 지정), `bash -n infra/deploy/deploy-ai.sh`, CI YAML 파싱.
- 로컬 실행 → `oinkoink` 네트워크를 만들고 `bash infra/deploy/deploy-ai.sh test`로 빌드·교체·health·worker 대기 로그를 확인한다. 실패 경로(health 실패 → 되돌림)도 한 번 확인한다. 진입점이 있을 때 실행으로 넘어가는지는 임시 `__main__.py`를 넣은 이미지로 확인한다(커밋하지 않음).
- 서버(머지 후, 사람이 MobaXterm에서):
  1. `deploy-ai` job 초록 → `docker ps`에 `oinkoink-ai-api`·`oinkoink-ai-worker`가 `Up`.
  2. `docker run --rm --network oinkoink curlimages/curl:8.23.0 -s http://ai-api:8000/health` → `{"status":"UP"}`.
  3. `docker port oinkoink-ai-api`, `docker port oinkoink-ai-worker` → 빈 출력(외부 포트 없음).
  4. `docker logs oinkoink-ai-worker` → 대기 로그 한 줄.
- 비밀값 → `git status`·`git diff`에 env 파일·키가 없는지 확인.

## 하지 않을 것

- ai-worker 진입점·배치 코드, 작업 테이블(AI 파트 -228·-229)
- 배치 시각·스케줄(BE Spring 스케줄러)
- DB 계정 `ai_worker`·`ai_api`와 권한, backend 읽기 전용 뷰(-158에서 함께)
- backend가 ai-api를 부르는 설정(`backend.env`의 AI 주소, BE 파트)
- 로컬 루트 compose에 AI 추가(-268), 루트 `compose.yaml` 부재 문제(-77 확인 필요, 팀에 전달)
- Nginx 라우팅, 외부 공개

## Jira 완료 기준 수정안

| 지금 | 바꿀 안 |
| --- | --- |
| ai-api 개발 서버 배포, backend 컨테이너에서 ai-api /health 응답 확인 | 그대로 |
| ai-worker 컨테이너 개발 서버 배포 | ai-worker 컨테이너 개발 서버 배포(-229 전에는 대기 상태) |
| 배치 스케줄 설정, 실행 시각 문서화 | 삭제 — 시각은 BE Spring 스케줄러가 관리(10/29 결정) |
| 외부 포트 노출 없음 | 그대로 |
| 정해진 시각에 배치가 실행된 것을 로그로 확인 | 삭제 — -229(배치 진입점) 완료 기준으로 옮김 |
| (추가) | develop 머지 때 AI 자동 배포, 실패 시 이전 버전으로 되돌림 |

## 열린 질문

1. ~~ai-worker 실행 명령~~ → `python -m oinkoink_ai.worker`(-229에서 생성). 그 전에는 대기.
2. ~~실행 시각~~ → Spring 관리. 서버 시간대는 `Asia/Seoul`(10/29 `timedatectl`).
3. ~~서버 메모리~~ → 전체 15GiB, 사용 가능 14GiB(10/29 `free -h`). ai-api 512MB·ai-worker 1GB로 시작, -229 실측 뒤 조정.
4. ~~AI README·`.env.example` 문구~~ → AI 담당이 고치기로 함.
