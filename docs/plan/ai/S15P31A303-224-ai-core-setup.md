# S15P31A303-224 — AI 서버 설정·외부 연동 초기 세팅 (환경 변수·Upstage·GMS·DB·S3·로깅)

## 티켓·완료 기준

- 티켓: [S15P31A303-224](https://ssafy.atlassian.net/browse/S15P31A303-224)
- 브랜치: `feat/S15P31A303-224-ai-core-setup`
- 완료 기준:
  - [ ] 환경 변수에서 Upstage·GMS·DB·S3 접속 정보를 읽는다 (키는 .env, 커밋하지 않음)
  - [ ] Upstage·LLM 호출 클라이언트와 재시도 설정
  - [ ] 로깅 설정 (사용자 개인 조건 값은 남기지 않음)
  - [ ] 의존성 추가 후 uv run pytest, uv run ruff check . 통과
  - [ ] 리뷰와 대상 브랜치 Merge

크기: 큼. 앱 의존성이 처음 늘고, 파싱(225)·추출(226)·저장(228)이 모두 이 `core/` 위에서 시작한다(세 티켓을 224가 막고 있다).

## 왜 필요한가

지금 `ai/`는 `/health`만 있는 빈 서버다. 단계 모듈마다 키를 읽고 재시도를 따로 만들면 키 이름·재시도 조건·로그 정책이 갈라진다. 설정·외부 호출·로깅을 `core/` 한 곳에 두고, 225·226·228은 업무 코드만 쓰게 한다.

함께, 결정 82(판정은 Python 판정 API, 배치는 Java가 내부 API로 시작) 전에 쓴 `api/`·`worker/` README를 지금 구조에 맞게 고친다.

## 정한 것

| 항목 | 선택 | 이유 |
| --- | --- | --- |
| 설정 | `pydantic-settings` `Settings` 하나. **환경 변수만 읽고 파일은 읽지 않는다**(10/28 구현 중 변경: 처음엔 `ai/.env`도 읽었음). 파일 → 환경 변수는 서버는 compose `env_file`, 로컬은 `uv run --env-file .env` | 타입 검사·기본값·비밀값 가림(`SecretStr`)을 한 번에. 서버 코드가 `.env` 경로를 몰라도 되고, 로컬·서버가 같은 통로(환경 변수)를 쓴다 |
| 키가 없을 때 | 서버는 뜬다. 그 키를 쓰는 클라이언트를 만들 때 `ConfigError`(어떤 변수가 비었는지만, 값은 안 적음) | `/health`·CI 테스트는 키 없이 돌아야 한다 |
| Claude(GMS) 호출 | 공식 `anthropic` SDK(2.3.x). GMS 주소를 `base_url`로, 키는 `x-api-key` 헤더 | PoC(`poc_extract.py`)에서 GMS + `messages.parse`(Pydantic 구조화 출력)가 이 SDK로 동작했다. 226이 그대로 쓴다 |
| Upstage 호출 | `httpx2` + `tenacity` | 파일 하나 multipart POST라 SDK가 필요 없다. `httpx2`는 anthropic SDK와 FastAPI `TestClient`가 이미 쓰는 HTTP 라이브러리라 하나로 맞춘다 |
| 재시도 | 429·5xx·타임아웃·연결 오류만. 400·401·403·404·422는 바로 실패. Claude는 SDK `max_retries`, Upstage는 tenacity(최대 3회, 지수 대기) | 키·요청이 틀린 것을 다시 보내면 크레딧만 쓴다. 재시도 후에도 실패하면 예외를 그대로 올린다(네이밍 규칙 3절) |
| 타임아웃 | Claude 300초, Upstage 180초. 설정으로 바꿀 수 있음 | PoC 실측: 추출 응답이 수 분까지 걸림, Upstage는 큰 PDF에서 1분대 |
| GPT(OpenAI 호환) | 넣지 않음 | 165 기준선 실험용이다. 서버 판정·추출에 쓰지 않는다(165 결론) |
| DB·S3 | 접속 정보 설정만. 드라이버(psycopg·boto3)는 228에서 | 티켓 범위가 "접속 정보를 읽는다". 안 쓰는 의존성을 미리 넣지 않는다(pyproject 주석 방침) |
| 로깅 | 표준 `logging`. 한 줄 텍스트(시각·수준·logger·메시지). 키 값 가림 필터. `httpx`·`anthropic` logger는 WARNING | 요청 헤더·URL에 키가 섞여 찍히는 것을 막는다. 수집 스택(Loki 등)이 아직 없어 JSON 로그는 미룬다 |
| 개인 조건 값 | 로그에 요청·응답 본문을 남기지 않는 규칙을 `core/README.md`에 적고, 로그 호출에는 id·건수·소요 시간만 쓴다 | 판정 API(사용자 스냅샷)는 이 티켓에 없다. 실패 정책 4.4 "스냅샷은 로그·지표·S3에 안 남김"을 공통 규칙으로 먼저 박아 둔다 |

### 환경 변수

이름은 이미 정해진 것을 그대로 쓴다. 값은 서버에서는 인프라가 둔 서버 env 파일, 로컬에서는 `ai/.env`(Git 제외, `.gitignore` 2행)에만 둔다.

| 변수 | 필수 | 기본값 | 출처 |
| --- | --- | --- | --- |
| `GMS_API_KEY` | 추출 때 | — | PoC |
| `GMS_BASE_URL` | | `https://gms.ssafy.io/gmsapi` | GMS 제공사 공통 주소. 제공사 경로(`/api.anthropic.com`)는 코드가 붙인다(10/28 구현 중 변경: 처음엔 Anthropic 전체 주소를 받았음). 그래서 GMS는 `GMS_API_KEY`만 채우면 된다 |
| `GMS_EXTRACT_MODEL` | | `claude-sonnet-5-5` | 기술 설계 2행(규칙 추출) |
| `GMS_FILTER_MODEL` | | `claude-haiku-5-5` | 기술 설계 2행(안내 묶음 걸러 올리기) |
| `UPSTAGE_API_KEY` | 파싱 때 | — | PoC |
| `UPSTAGE_BASE_URL` | | `https://api.upstage.ai/v1/document-digitization` | PoC |
| `POSTGRES_HOST` | 저장 때 | `localhost` | 새 이름(compose 서비스 이름을 넣는다) |
| `POSTGRES_PORT` | | `5432` | 77 `.env.example` |
| `POSTGRES_DB` · `POSTGRES_USER` · `POSTGRES_PASSWORD` | 저장 때 | `oinkoink` · `oinkoink` · — | 77 `.env.example` |
| `AWS_REGION` | | `ap-northeast-2` | 157 `infra/s3/README.md` |
| `AWS_ACCESS_KEY_ID` · `AWS_SECRET_ACCESS_KEY` | 저장 때 | — | 157 |
| `S3_BUCKET` | 저장 때 | — | 157 |
| `LOG_LEVEL` | | `INFO` | 새 이름 |

77·157 브랜치는 아직 develop에 머지되지 않았다. 이름이 머지 전에 바뀌면 여기를 따라 고친다.

## 할 일 — 파일 단위

- `ai/pyproject.toml`, `ai/uv.lock`: 앱 의존성 `anthropic`(2.3.x), `pydantic-settings`(2.16.x), `tenacity`(9.2.x), `httpx2`(2.16.x, dev에서 앱으로 옮김). "쓰는 티켓에서 추가" 주석을 DB·S3 드라이버만 남게 고친다
- `ai/.env.example`(새 파일): 위 표의 변수 이름과 설명. 값은 비워 둔다
- `ai/src/oinkoink_ai/core/__init__.py`
- `ai/src/oinkoink_ai/core/config.py`: `Settings`, `get_settings()`(캐시, FastAPI 의존성 이름 규칙), 비밀값은 `SecretStr`
- `ai/src/oinkoink_ai/core/errors.py`: `ConfigError`, `ExternalServiceError`(서비스 이름·상태 코드·재시도 가능 여부. 키·본문은 담지 않음)
- `ai/src/oinkoink_ai/core/logging.py`: `configure_logging(level)`, 키 값 가림 필터
- `ai/src/oinkoink_ai/core/llm.py`: `create_llm_client(settings) -> anthropic.Anthropic`. GMS 주소 정리, 인증 헤더, 타임아웃·재시도. 프롬프트·구조화 출력 호출은 226(`extract/`)
- `ai/src/oinkoink_ai/core/upstage.py`: `UpstageClient.fetch_parse_result(file_name, content, options) -> dict`. 외부 API에서 받아 오므로 `fetch`(네이밍 규칙 2절). 응답 JSON을 그대로 돌려주고, 조항으로 바꾸는 일은 225(`parse/`)
- `ai/src/oinkoink_ai/main.py`: 시작할 때 `configure_logging` 한 번
- `ai/src/oinkoink_ai/core/README.md`: 파일 목록, 환경 변수 표 위치, 로그에 남기지 않는 것
- `ai/src/oinkoink_ai/api/README.md`: 판정 API·배치 트리거·중복 대조·평가용 엔드포인트가 여기 온다(결정 82). "판정 요청은 AI를 거치지 않는다" 삭제
- `ai/src/oinkoink_ai/worker/README.md`: 배치 시작은 Java가 내부 API로(결정 82, 시각 미정). "ai-worker가 매일 05:00" 고침
- `ai/README.md`: 로컬에서 `.env` 만드는 방법 한 단락. 10/28 구현 중 추가: 첫 단락의 "판정 엔진은 backend"와 폴더 트리(`api/`·`worker/` 설명, `judgment/` 누락)도 결정 82에 맞게 고침
- 테스트(새 파일): `ai/tests/core/test_config.py`, `test_logging.py`, `test_upstage.py`, `test_llm.py`. 10/28 구현 중 추가: `ai/tests/core/conftest.py`(개발자 PC의 셸 환경 변수가 테스트에 섞이지 않게 비우고 `Settings`를 만드는 fixture)
- 테스트 폴더 정리(10/28 재현 요청으로 추가): 평평하던 `ai/tests/`를 src 패키지 구조대로 `core/`·`schema/`·`judgment/`로 나눈다. 기존 4개를 옮기고(`test_schema_models.py` → `schema/test_models.py`, `test_schema_export.py` → `schema/test_export.py`, `test_extraction_samples.py` → `schema/`, `test_judgment_cases.py` → `judgment/test_cases.py`) fixture 경로만 고친다. `fixtures/`는 FE·BE·평가도 쓰는 데이터라 그대로 둔다. 폴더가 달라도 같은 파일 이름을 쓰도록 `pyproject.toml`에 `--import-mode=importlib`. 이 파일들을 가리키던 README 3곳(`schema/README.md`, fixtures README 2개)과 `ai/README.md` 폴더 트리도 고친다
- `docs/plan/ai/S15P31A303-224-ai-core-setup.md`(이 문서), `docs/result/ai/S15P31A303-224-ai-core-setup.md`

## 검증 — 단계 → 확인 방법

테스트는 실제 Upstage·GMS를 부르지 않는다(크레딧 0). HTTP는 `httpx2`의 가짜 전송(MockTransport)으로 응답을 꾸민다.

- 설정 → 환경 변수를 읽고 `.env` 파일은 읽지 않는지, `.env.example` 목록과 `Settings` 칸이 같은지, 키가 없으면 `ConfigError`가 변수 이름만 말하고 값은 안 담는지, `repr(settings)`에 키가 안 보이는지
- Upstage 재시도 → 503 두 번 후 200이면 성공·호출 3회, 400이면 1회 후 `ExternalServiceError`, 계속 503이면 3회 후 실패
- Claude 클라이언트 → 공통 주소에 `/api.anthropic.com`이 붙는지, 제공사 경로까지 넣은 주소는 `ConfigError`인지, 요청 헤더가 `x-api-key`이고 `Authorization`이 없는지, 타임아웃·`max_retries` 값
- 로깅 → 키 값을 넣은 로그 메시지가 가려져 찍히는지
- 키 없이 서버 → 기존 `tests/test_health.py` 통과
- 전체 → `cd ai && uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- Docker 이미지 → `docker build`로 새 의존성이 `--no-dev` 설치에 들어가는지(실행 가능할 때. 못 하면 결과 문서에 이유)
- 실제 호출 한 번(선택) → 크레딧을 쓰므로 하지 않는다. 필요하면 따로 허락받는다(열린 질문 2)

## 하지 않을 것

- 조항 변환(225), 프롬프트·구조화 출력 호출(226), DB 연결·DDL·S3 업로드(228)
- 판정 API 라우트·배치 트리거 엔드포인트 구현(담당 미정)
- `infra/deploy/compose.yaml`에 ai 서비스·환경 변수 추가(인프라 티켓)
- JSON 구조 로그, 지표(`/metrics`)
- Notion·Jira 수정

## 열린 질문

1. **77·157 미머지**: DB·S3 변수 이름을 두 브랜치에서 가져왔다. 머지 전이라 바뀔 수 있다. 이대로 가고 바뀌면 따라 고칠지
2. **실제 호출 확인**: 클라이언트가 실제 GMS·Upstage에 붙는지 한 번씩 볼지. 보면 Claude Haiku 짧은 요청 1회 + Upstage 1쪽 PDF 1회로 크레딧은 아주 적다. 기본은 하지 않음
3. **Jira 상태**: 224를 "진행 중"으로 직접 바꾸실지, 제가 바꿀지
