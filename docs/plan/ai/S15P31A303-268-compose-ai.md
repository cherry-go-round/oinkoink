# S15P31A303-268 — 루트 compose에 AI 추가

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-268
- 브랜치: `chore/S15P31A303-268-compose-ai`
- 선행: 루트 compose는 티켓의 -77이 아니라 **-168**로 develop에 들어왔다(`bfa0228`).
- 완료 기준:
  - [ ] 루트 `compose.yaml`에 ai-api 서비스를 넣고, 루트 `.env`에서 AI 변수를 골라 넣는다(`POSTGRES_HOST: postgres` 포함). 로컬은 ai-api만 띄운다.
  - [ ] ai-api가 postgres보다 늦게 뜬다(`depends_on`).
  - [ ] 루트 `.env.example`에 AI 키 자리를 둔다. 값은 비운다(→ 열린 질문 2).
  - [ ] `docker compose up -d --build` 후 BE·AI `/health`가 UP이다.
  - [ ] 루트 README의 실행 방법을 갱신한다.
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

지금 루트 compose는 DB·BE만 띄운다. backend의 판정 API 주소(`JUDGMENT_API_BASE_URL`)는 기본값 `localhost:8000`이라 컨테이너 안에서는 AI에 닿지 않는다. FE·BE가 로컬에서 판정 화면까지 확인하려면 `up` 한 번으로 ai-api까지 떠서 backend가 `http://ai-api:8000`으로 부를 수 있어야 한다.

## 할 일 — 파일 단위

- `compose.yaml`
  - `ai-api` 서비스를 추가한다.
    - `build: ./ai`, `image: oinkoink-ai:local`. 이미지 기본 CMD(uvicorn, worker 2)를 그대로 쓴다.
    - `mem_limit: 512m`으로 개발 서버(`infra/deploy/ai-compose.yaml`)와 같게 둔다.
  - environment:
    - `TZ`
    - `POSTGRES_HOST: postgres`, `POSTGRES_PORT: 5432`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`: 루트 `.env` 값을 쓴다. 로컬은 소유자 계정 하나다(backend와 같음).
    - `LOG_LEVEL`
    - `JUDGMENT_SAMPLE_DIR`은 넣지 않는다. 로컬 DB에서 규칙을 읽는다(-276).
  - 시작 순서: `postgres: service_healthy`만 기다린다. 공고 규칙 테이블(`housing`)은 backend의 Flyway가 만들지만, ai-api는 요청 때만 DB에 붙어서 backend를 기다리지 않아도 된다. backend까지 기다리게 하면 BE 담당이 `up -d postgres ai-api`를 할 때 backend도 같이 뜬다(구현 중 바꿈).
  - `ports`: `127.0.0.1:${AI_PORT:-8000}:8000`. BE 담당이 IDE의 bootRun으로 backend를 띄울 때 기본값 `localhost:8000`으로 바로 닿게 한다.
  - healthcheck: 이미지에 curl이 없으므로 `python -c "urllib.request.urlopen('http://127.0.0.1:8000/health')"`로 본다.
  - `backend.environment`: `JUDGMENT_API_BASE_URL: http://ai-api:8000`을 넣고 268 예고 주석을 지운다.
  - 파일 맨 위 주석에서 "(이후 AI)"를 고친다. 끝의 268 안내 주석을 지운다.
- `.env.example`(루트): `AI_PORT=8000`을 포트 묶음에 넣는다. AI 키 자리는 열린 질문 2에 따른다.
- `README.md`(루트) "로컬 개발 환경":
  - 설명에 ai-api를 추가한다.
  - 서비스 표의 AI 줄에 `http://localhost:8000/health`를 넣는다. `docker compose logs -f ai-api`도 넣는다.
  - 로컬 DB에는 공고 데이터가 없어서 판정 요청이 "공고 없음"으로 끝난다는 점을 한 줄 적는다. 데이터 적재는 -230이다.
- `ai/.env.example`: 머리 주석의 "루트 .env로 합칠 예정(-268)"을 고친다. compose는 루트 `.env`를 쓰고, `ai/.env`는 `uv run`으로 직접 실행할 때만 쓴다.
- `ai/README.md`: 로컬 실행 절이 있으면 compose로 띄우는 방법을 한 줄 넣는다. 없으면 바꾸지 않는다.
- `docs/result/ai/S15P31A303-268-compose-ai.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- compose 문법 → `docker compose config -q`. `.env`가 없으면 `POSTGRES_PASSWORD` 오류로 멈추는 것도 함께 본다.
- 전체 실행 → 테스트용 `.env`(무작위 비밀번호)로 `docker compose up -d --build`를 띄운다.
  - `docker compose ps`에서 postgres·ai-api가 healthy, backend가 running이다.
  - `curl http://localhost:8080/actuator/health`와 `curl http://localhost:8000/health`가 모두 UP이다.
- backend → ai-api 연결 → `docker compose exec backend`에서 `http://ai-api:8000/health`를 부른다. backend 이미지에 도구가 없으면 ai-api 로그에 요청이 찍히는지로 대신 본다.
- 정리 → `docker compose down -v`, 테스트용 `.env`를 지운다(내 PC에 원래 `.env`가 있으면 건드리지 않는다).
- ai/ 코드는 바꾸지 않으므로 pytest·ruff는 돌리지 않는다. 결과 문서에 그 이유를 적는다.

## 하지 않을 것

- ai-worker를 로컬 compose에 넣지 않는다(→ 열린 질문 1).
- 개발 서버 배포 설정(`infra/deploy/ai-compose.yaml`)은 바꾸지 않는다.
- 로컬 DB에 공고 데이터를 넣지 않는다(-230).
- Dockerfile에 curl을 넣지 않는다(healthcheck는 Python으로 한다).

## 열린 질문

10/30 두 질문 모두 추천안으로 정했다(worker 넣지 않음, 키 자리 넣지 않음). Jira 완료 기준도 "AI 포트 추가"로 고쳤다.

1. **ai-worker 포함 여부:** 티켓 조건은 "ai-worker는 -177 이후"였고 177은 끝났다.
   - **추천: 넣지 않는다.** worker는 실제 GMS·Upstage 크레딧을 쓰고 실제 S3에 쓴다. 키가 하나라도 비면 코드 2로 꺼진다. 로컬 확인은 이미 `run-local`(-229)로 한다.
   - 대안: `profiles: [worker]`로 넣어서 `--profile worker`를 줄 때만 뜨게 한다.
2. **루트 `.env.example`의 GMS·Upstage 키 자리:** 티켓 조건에는 있지만, -276 이후 ai-api는 GMS·Upstage·S3 키를 받지 않는다. worker를 넣지 않으면 루트 `.env`의 키를 쓰는 컨테이너가 없다.
   - **추천: 키 자리는 넣지 않고, 티켓 조건을 "AI 포트만 추가(ai-api는 키를 받지 않음)"로 고친다.**
   - 대안: worker profile(질문 1 대안)과 함께 넣는다.
