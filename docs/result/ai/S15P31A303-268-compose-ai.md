# S15P31A303-268 — 루트 compose에 AI 추가

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-268
- 브랜치: `chore/S15P31A303-268-compose-ai`
- 계획서: [S15P31A303-268-compose-ai.md](../../plan/ai/S15P31A303-268-compose-ai.md)
- 한 줄 요약: 루트 `compose.yaml`에 ai-api(판정 API)를 넣었다. 이제 `docker compose up -d --build` 한 번으로 DB·BE·AI가 함께 뜨고, backend는 컨테이너 안에서 `http://ai-api:8000`으로 판정 API를 부른다. ai-worker와 GMS·Upstage 키 자리는 넣지 않았다(10/30 결정, Jira 완료 기준도 고침).

## 2. 변경

| 파일 | 변경 |
| --- | --- |
| `compose.yaml` | `ai-api` 서비스를 추가했다. 아래 표 참고. `backend`에 `JUDGMENT_API_BASE_URL: http://ai-api:8000`을 넣고 268 예고 주석을 지웠다 |
| `.env.example` | `AI_PORT=8000` |
| `README.md` | "로컬 개발 환경": AI 주소, `up -d postgres ai-api`(BE를 IDE로 띄울 때), 로그, 포트 변수, 로컬 DB에 공고가 없어 판정이 `NOT_READY`라는 점, worker를 넣지 않은 이유. 디렉터리 표의 compose 설명 |
| `ai/README.md` | 컨테이너로 띄울 때는 루트 compose·루트 `.env`를 쓰고 `ai/.env`는 읽지 않는다는 한 줄 |
| `ai/.env.example` | "루트 .env로 합칠 예정(-268)"을 "루트 compose의 ai-api는 루트 .env의 POSTGRES_*를 받는다"로 고쳤다 |

`ai-api` 서비스:

| 항목 | 값 | 이유 |
| --- | --- | --- |
| 이미지 | `build: ./ai`, `oinkoink-ai:local`, 기본 CMD | 개발 서버와 같은 이미지·명령(uvicorn, worker 2) |
| 환경 변수 | `POSTGRES_HOST: postgres`·`PORT: 5432`, 루트 `.env`의 `POSTGRES_DB`·`USER`·`PASSWORD`, `TZ` | 공고 규칙을 DB에서 읽는다(-276). 로컬은 backend와 같은 소유자 계정이다. GMS·Upstage·S3 키는 ai-api가 쓰지 않는다 |
| `depends_on` | `postgres: service_healthy`만 | ai-api는 요청 때만 DB에 붙는다. backend까지 기다리게 하면 `up -d postgres ai-api`가 backend도 띄운다 |
| 포트 | `127.0.0.1:${AI_PORT:-8000}:8000` | backend를 IDE로 띄워도 기본 주소 `localhost:8000`으로 닿는다 |
| healthcheck | `python -c "urllib.request.urlopen(.../health)"` | 이미지에 curl이 없다 |
| `mem_limit` | 512m | 개발 서버와 같다 |

## 3. 계획과 달라진 점

- **`depends_on`에서 backend를 뺐다.** 계획서에는 `backend: service_started`도 있었다. 하지만 README의 "DB + AI만 실행" 명령이 backend까지 띄우게 되어 뺐다. ai-api는 요청 때만 DB에 붙어서 시작 순서가 결과에 영향이 없다. 계획서도 고쳤다.

## 4. 검증

모두 내 PC(Docker Desktop)에서 실행했다. 내 `.env`가 없어서 scratchpad에 임시 env(무작위 비밀번호)를 만들어 `--env-file`로 넘겼다. 기존 환경과 섞이지 않게 프로젝트 이름은 `-p oinkoink-268test`로 따로 뒀다.

| 단계 | 결과 |
| --- | --- |
| `.env` 없이 `docker compose config -q` | `POSTGRES_PASSWORD` 안내 오류로 멈춤(168 동작 그대로) |
| 임시 env로 `config -q` | 통과 |
| `up -d --build --wait` | exit 0. postgres·ai-api healthy, backend running |
| `curl localhost:8080/actuator/health` | `{"status":"UP"}` |
| `curl localhost:8000/health` | `{"status":"UP"}` |
| ai-api → DB | `POST /internal/judgments`(-273 예시 요청, 없는 공고 버전) → `NOT_READY`. DB에 붙지 못하면 `ERROR`라서, DB 연결과 `housing` 조회가 됐다는 뜻이다 |
| backend 컨테이너 → ai-api | 컨테이너의 `JUDGMENT_API_BASE_URL=http://ai-api:8000`. curl·wget이 없어 bash `/dev/tcp`로 `GET /health` → `{"status":"UP"}`, ai-api 로그에 200 |
| `housing` 테이블 | 27개(backend Flyway가 만듦) |
| `up -d --wait postgres ai-api` | postgres·ai-api만 뜨고 backend는 뜨지 않음 |
| 정리 | `down -v`, 임시 env 삭제, 테스트 이미지(`oinkoink-backend:local`, `oinkoink-ai:local`) 삭제 |

- ai/ 코드를 바꾸지 않아 pytest·ruff는 돌리지 않았다. 바뀐 ai/ 파일은 README와 `.env.example` 주석뿐이다.
- backend를 거친 실제 판정 호출(BE API → ai-api)은 보지 않았다. 로컬 DB에 공고 데이터가 없어 결과가 `NOT_READY`뿐이고, 데이터 적재는 -230이다.

## 5. 남은 것

- 공고 데이터가 들어간 로컬 DB에서 판정까지 확인하는 일은 -230(제주 데이터 적재) 뒤에 한다.
