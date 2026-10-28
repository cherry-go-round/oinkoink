# S15P31A303-224 — AI 서버 설정·외부 연동 초기 세팅 (환경 변수·Upstage·GMS·DB·S3·로깅)

## 1. 머리말

- 티켓: [S15P31A303-224](https://ssafy.atlassian.net/browse/S15P31A303-224)
- 브랜치: `feat/S15P31A303-224-ai-core-setup`
- 계획서: [S15P31A303-224-ai-core-setup.md](../../plan/ai/S15P31A303-224-ai-core-setup.md)
- 한 줄 요약: `ai/src/oinkoink_ai/core/`에 환경 변수 설정, Upstage·GMS(Claude) 클라이언트와 재시도, 로깅, 공통 예외를 만들었다. 파싱(225)·추출(226)·저장(228)은 여기서 클라이언트와 설정을 가져다 쓴다.

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `ai/pyproject.toml`, `ai/uv.lock` | 앱 의존성 `anthropic` 2.3.0, `pydantic-settings` 2.16.1, `tenacity` 9.2.1 추가. `httpx2` 2.16.0을 dev에서 앱 의존성으로 옮김 |
| `ai/.env.example` (새 파일) | 로컬 개발용 환경 변수 목록. 값은 모두 비어 있고 기본값은 주석. 묶음마다 키 발급 주체(GMS·Upstage는 AI, PostgreSQL·S3는 인프라)와 쓰는 컨테이너(ai-worker는 전부, ai-api는 PostgreSQL·로그만)를 표시. 서버용 env 파일(177)에 들어갈 변수 이름 목록의 원본을 겸한다 |
| `ai/src/oinkoink_ai/core/config.py` (새 파일) | `Settings`, `get_settings()`, `require_secret()`·`require_value()` |
| `ai/src/oinkoink_ai/core/errors.py` (새 파일) | `ConfigError`, `ExternalServiceError` |
| `ai/src/oinkoink_ai/core/logging.py` (새 파일) | `configure_logging()`, `SecretMaskFilter` |
| `ai/src/oinkoink_ai/core/upstage.py` (새 파일) | `UpstageClient.fetch_parse_result()` |
| `ai/src/oinkoink_ai/core/llm.py` (새 파일) | `create_llm_client()` |
| `ai/src/oinkoink_ai/core/__init__.py` (새 파일) | 패키지 설명 한 줄 |
| `ai/src/oinkoink_ai/main.py` | 시작할 때(lifespan) 로깅 설정 |
| `ai/src/oinkoink_ai/core/README.md` | 파일 표, 재시도 규칙, 로그에 남기지 않는 것 |
| `ai/src/oinkoink_ai/api/README.md`, `worker/README.md`, `ai/README.md` | 결정 82에 맞게: 판정 API·배치 트리거가 ai-api에 오고, 배치는 Java가 내부 API로 시작. `ai/README.md`에 `.env` 만드는 방법과 `uv run --env-file .env` 실행 명령 |
| `ai/tests/core/conftest.py`, `ai/tests/core/test_{config,upstage,llm,logging}.py` (새 파일) | 아래 4절 |
| `ai/tests/` 정리 (10/28 재현 요청) | src 패키지 구조대로 `core/`·`schema/`·`judgment/`로 나눔. 기존 4개 이동: `schema/test_models.py`·`schema/test_export.py`·`schema/test_extraction_samples.py`·`judgment/test_cases.py`(fixture 경로만 고침). `test_health.py`와 `fixtures/`는 그대로. `pyproject.toml`에 `--import-mode=importlib`. 참조하던 `schema/README.md`, fixtures README 2개, `ai/README.md` 폴더 트리 고침 |

## 3. 코드

- **설정(`config.py`)**: `pydantic-settings`로 **환경 변수만** 읽는다. 파일은 읽지 않는다. 처음엔 `ai/.env`도 읽게 했으나, 이미지 안에서는 그 경로가 `/opt/venv/lib/python3.12/.env`라는 의미 없는 곳을 가리키고 서버 코드가 로컬용 파일 경로를 알게 되어 뺐다(10/28 재현 결정). 파일 → 환경 변수는 앱 밖에서 한다: 서버는 compose `env_file`, 로컬은 `uv run --env-file .env`(셸에 같은 이름이 있으면 셸 값이 이긴다, 확인함). 서버 파일을 컨테이너에 마운트하고 경로를 넘기는 방식은 경로용 환경 변수가 또 필요하고, 서버 파일 권한(`ubuntu` 600)을 컨테이너 사용자 `app`이 못 읽고, backend와 주입 방식이 갈려서 택하지 않았다. 키·비밀번호는 `SecretStr`이라 `repr`에 값이 나오지 않는다. 키가 없어도 서버는 뜨고(`/health`·CI), 그 키를 쓰는 클라이언트를 만들 때 `require_secret()`이 변수 이름만 담은 `ConfigError`를 낸다. 공백만 있는 값도 빈 값으로 본다. `.env.example`에는 비밀이 아닌 값도 적지 않고(기본값은 주석), `env_ignore_empty`로 빈 칸이면 기본값을 쓴다. `uv run --env-file`은 빈 칸(`KEY=`)을 빈 문자열 환경 변수로 넣기 때문에(확인함), 이게 없으면 예시를 그대로 복사했을 때 `POSTGRES_PORT=`가 숫자 칸에서 오류가 난다. 변수 이름은 PoC(GMS·Upstage), 77(PostgreSQL), 157(S3) 브랜치 이름을 그대로 썼고 `POSTGRES_HOST`·`LOG_LEVEL`만 새로 정했다.
- **Upstage(`upstage.py`)**: `httpx2`로 파일 하나를 multipart POST하고 응답 JSON을 그대로 돌려준다. 요청 옵션(model·ocr 등)은 부르는 쪽(225)이 넘긴다. 재시도는 tenacity로 429·5xx·타임아웃·연결 오류만, 최대 3번, 5초부터 지수 대기(최대 60초). 400·401·403·422는 바로 `ExternalServiceError(retryable=False)`. 예외 메시지에 응답 본문·키를 넣지 않는다. 재시도할 때 상태 코드만 WARNING으로 남긴다.
- **Claude(`llm.py`)**: GMS 주소는 `<공통 주소>/<제공사 주소>` 꼴이다(Claude `…/gmsapi/api.anthropic.com`, GPT `…/gmsapi/api.openai.com/v1`, 키는 같은 `GMS_API_KEY`). 설정에는 공통 주소 `GMS_BASE_URL`(기본값 `https://gms.ssafy.io/gmsapi`)만 두고 `/api.anthropic.com`은 코드가 붙인다. 비밀값이 아니라 기본값으로 두어 GMS는 키 하나만 채우면 되고, 전체 주소를 붙여 넣다 `/v1/messages`가 섞이는 실수도 없앴다. 제공사 경로까지 넣은 주소는 고칠 방법을 담은 `ConfigError`로 막는다. OpenAI 클라이언트는 서버가 쓰지 않아(165) 만들지 않고 경로 자리만 주석으로 남겼다. 이 주소를 공식 `anthropic` SDK의 `base_url`로 넘기고, 키는 `x-api-key`로 보내고 `Authorization`은 뺀다. PoC(`poc_extract.py`, anthropic 2.3.0)에서 동작한 방식이다. 재시도는 SDK 내장(`max_retries`, 기본 2), 타임아웃 300초. 프롬프트와 `messages.parse` 호출은 226에서 쓴다.
- **로깅(`logging.py`)**: 루트 logger에 한 줄 텍스트 handler 하나(여러 번 불러도 늘지 않음). `SecretMaskFilter`가 메시지에 섞인 비밀값(8자 이상)을 `***`로 바꾼다. `httpx`·`httpx2`·`httpcore`·`anthropic` logger는 WARNING 이상만. 개인 조건 값은 필터로 거를 수 없어 "로그 호출에 넘기지 않는다"는 규칙을 `core/README.md`에 적었다(실패 정책 4.4).
- **`core/logging.py` 이름**: 표준 `logging`과 이름이 같지만, 패키지 안에서 `import logging`은 표준 모듈을 가리킨다(절대 import). 계획서 이름 그대로 두었다.
- **테스트 폴더**: 테스트가 9개 파일로 늘어 평평한 구조로는 찾기 어려워져, 대상 코드의 패키지 이름과 같은 하위 폴더에 둔다. pytest 기본 import 방식은 폴더가 달라도 같은 파일 이름이면 충돌하므로 `importlib` 방식으로 바꿨다. `fixtures/`는 테스트만 쓰는 데이터가 아니라(FE·BE 가짜 입력, 165 평가 입력) 위치를 바꾸지 않았다. 다른 파트가 이미 경로로 참조한다.
- **테스트 격리(`tests/core/conftest.py`)**: 개발자 PC에 `ai/.env`나 셸 환경 변수가 있으면 테스트 결과가 달라질 수 있어, `make_settings` fixture가 `Settings` 칸 이름의 환경 변수를 모두 지운다. `.env.example` 변수 목록과 `Settings` 칸이 같은지도 테스트가 본다(이름의 원본을 이 파일로 정했으므로).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run pytest` | 171개 통과(새 테스트 27개 포함). 실제 Upstage·GMS 호출 없음, `httpx2.MockTransport` 사용 |
| ↳ 설정 | 환경 변수를 읽음, 작업 폴더에 `.env`가 있어도 안 읽음, `.env.example` 목록 = `Settings` 칸, `.env.example` 빈 칸을 환경 변수로 넣어도 기본값, 기본값, `repr`에 키 없음, 빈 키·빈 주소면 변수 이름만 담은 `ConfigError` |
| ↳ Upstage | 200이면 1회·Bearer·multipart 파일 이름 확인, 503→503→200이면 3회 후 성공, 429 계속이면 3회 후 실패(`retryable=True`), 400·401·403·422는 1회 후 실패, 타임아웃 1회 후 성공 |
| ↳ Claude | 기본·끝 슬래시 주소 모두 요청이 `https://gms.ssafy.io/gmsapi/api.anthropic.com/v1/messages`로 감, 제공사 경로를 넣은 주소 3가지는 `ConfigError`, GMS는 `GMS_API_KEY`만 비면 `ConfigError`, `x-api-key`만 있고 `Authorization` 없음(셸에 `ANTHROPIC_AUTH_TOKEN`을 넣어도), 타임아웃·`max_retries` 값 |
| ↳ 로깅 | 인자로 넘긴 키가 `***`로 찍힘, 짧은 값은 안 가림, 두 번 설정해도 한 줄, `httpx2` INFO 로그는 안 찍힘 |
| ↳ 기존 테스트 | `test_health.py`(키 없이 서버) 포함 기존 144개가 폴더를 옮긴 뒤에도 그대로 통과 |
| `uv run --env-file <가짜 키 env 파일> python -c "…create_llm_client…UpstageClient…"` | 성공. `.env.example` 빈 칸은 기본값(localhost·5432·INFO), GMS 주소는 기본값(공통 주소 + `/api.anthropic.com`). `--env-file` 없이 실행하면 `ConfigError: GMS_API_KEY` |
| `uv run ruff check .` | 통과 |
| `uv run ruff format --check .` | 통과(40개 파일) |
| `uv run python -m compileall -q src` | 통과 |
| `uv sync --frozen` | 통과(`uv.lock`과 `pyproject.toml` 일치) |
| `uv export --frozen --no-dev` | `anthropic`·`httpx2`·`pydantic-settings`·`tenacity`가 런타임 의존성에 들어 있고 `pytest`·`ruff`는 없음 |
| 재현 로컬 확인 (10/28, 실제 `ai/.env`) | `uv run pytest` 171개 통과. `uv run --env-file .env python -c "…create_llm_client…UpstageClient…"` → `ok claude-sonnet-5-5`(네트워크 호출 없음). `uv run --env-file .env oinkoink-ai-api` 시작 후 `GET /health` 200. 시작·접속 로그는 uvicorn 자체 형식으로 찍힌다(uvicorn logger는 자기 handler를 쓴다. `configure_logging` 형식은 앱 logger에 적용) |
| 비밀값 검사 `grep "sk-\|AKIA\|Bearer <긴 값>"` (새 파일) | 결과 없음. 테스트 키는 `test-…-0000` 가짜 값 |

- 생략·실행 불가 항목과 이유:
  - `docker build`: 이 PC에서 Docker Desktop이 꺼져 있어(`dockerDesktopLinuxEngine` 연결 실패) 실행하지 못했다. 대신 `uv export --no-dev`로 이미지가 설치할 의존성 목록을 확인했다. Dockerfile은 바꾸지 않았다.
  - 실제 GMS·Upstage 호출: 크레딧을 쓰므로 하지 않았다(계획서 열린 질문 2, 기본 하지 않음).
- 최신 기준 브랜치 반영 여부: `git fetch` 후 `origin/develop`(33dfb50)이 이 브랜치의 조상임을 확인했다. rebase할 것 없음.

## 5. 남은 것·위험

- 미충족 완료 기준: "리뷰와 대상 브랜치 Merge" — MR 전이다. 나머지 4개는 충족.
- 남은 작업·위험:
  - DB·S3 변수 이름은 아직 머지되지 않은 77·157 브랜치에서 가져왔다. 머지 전에 이름이 바뀌면 `config.py`·`.env.example`을 따라 고친다.
  - 실제 GMS·Upstage 연결은 225·226에서 처음 확인된다. GMS 주소 규칙이 바뀌면 `llm.py`의 `_ANTHROPIC_PATH`만 고치면 된다.
  - 서버 배포 env: 개발 서버에서는 `.env.example`을 쓰지 않는다. 값은 인프라가 서버에 두고 compose가 컨테이너 환경 변수로 넣는다. BE와 같은 방식이다(BE 코드도 환경 변수만 읽는다. 로컬은 77의 루트 `.env` 하나 + compose `environment`로 골라 넣기, 서버는 157의 컨테이너별 `env_file`). 서버 파일을 하나로 둘지 컨테이너별로 둘지는 177(이가은)에서 정한다. 하나로 두면 S3 키는 backend와 ai-worker가 다른 IAM 사용자라 파일 안에서 이름을 나누고(`AI_WORKER_AWS_…`·`BACKEND_AWS_…`) compose에서 `AWS_…`로 바꿔 넣어야 157의 권한 분리가 유지된다. GitLab CI 변수로 넣는 방식은 지금 저장소에 없다(배포 Runner가 서버에서 `docker compose up`만 한다). 177 설명에 "값 목록은 224에서 받음"이라 적혀 있어, 머지 뒤 `ai/.env.example` 변수 목록을 177 담당에게 넘긴다. GMS·Upstage 키는 인프라 문서에 없는 AI 전용 값이라 이 목록으로 빠짐없이 전달해야 한다. 값은 모두 서버 env 파일에 인프라가 넣고 AI 코드는 이름으로 읽기만 한다(10/28 재현 결정). 어느 방식이든 컨테이너마다 받는 변수를 나눠 ai-api(판정 API, 외부 호출 없음)에는 DB·로그 값만 넣는다. compose 안에서 AI는 `POSTGRES_HOST`에 DB 서비스 이름을 받는다(backend는 같은 값을 `SPRING_DATASOURCE_URL`로 받음).
  - ai-api(판정 API)도 DB 접속 정보가 필요한데 177은 ai-worker만 다룬다. ai-api 서버 배포·env는 아직 티켓이 없다.
  - `infra/deploy/compose.yaml`에 ai 서비스·환경 변수를 넣는 일은 인프라 티켓(177)이다.
  - 로컬 `ai/.env`는 임시다. BE처럼 루트 `.env` 하나로 BE·AI를 쓰게 하고(루트 `compose.yaml`에 ai 서비스 추가, `ai/.env.example` 목록을 루트 `.env.example`로 옮김) [S15P31A303-268](https://ssafy.atlassian.net/browse/S15P31A303-268)에서 한다(백로그, 77 머지 후). 10/28 기준 Jira 77은 완료지만 develop·master에 루트 compose가 없어 가은님 확인이 필요하다.
  - Jira 224 상태는 바꾸지 않았다.
- 전달 상태: 사용자 승인 후 커밋함(테스트 폴더 정리 1개, core 코드 1개, core 테스트 1개, 문서 1개). push·MR은 별도 승인 전이다. 머지는 사람이 한다.
