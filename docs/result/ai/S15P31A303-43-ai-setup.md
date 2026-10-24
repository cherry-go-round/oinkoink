# S15P31A303-43 — AI 서버 프로젝트 생성 및 폴더 구조 정리

## 1. 머리말

- 티켓: [S15P31A303-43](https://ssafy.atlassian.net/browse/S15P31A303-43)
- 브랜치: `chore/S15P31A303-43-ai-setup`
- 계획서: [S15P31A303-43-ai-setup.md](../../plan/ai/S15P31A303-43-ai-setup.md)
- 한 줄 요약: Python 3.12·uv 0.13.5·FastAPI 프로젝트(`oinkoink_ai`)를 만들어 `uv sync` → `uv run oinkoink-ai-api` 한 번에 `/health`가 `UP`이 되고, U6 파이프라인 단계별 폴더와 README, Ruff 린트·포맷, AI 함수 네이밍 문서를 갖췄다. CI의 AI job도 uv 기준으로 바꿨다.

## 2. 구조

```
ai/
├── .python-version              # 3.12
├── pyproject.toml               # 의존성·uv 버전 고정·Ruff·pytest 설정
├── uv.lock                      # 32개 패키지 고정
├── README.md
├── AGENTS.md, CLAUDE.md         # 파트 지침 (FE·BE와 같은 형식)
├── src/oinkoink_ai/
│   ├── __init__.py
│   ├── main.py                  # FastAPI 앱, GET /health, run()
│   ├── api/README.md
│   ├── worker/README.md
│   ├── collect/README.md
│   ├── parse/README.md
│   ├── extract/README.md
│   ├── validate/README.md
│   ├── store/README.md
│   ├── schema/README.md
│   └── core/README.md
└── tests/test_health.py
docs/conventions/ai/function-naming.md   # 신규
```

- 삭제: `ai/.gitkeep`.
- 수정: `.gitlab-ci.yml`(AI job), 루트 `AGENTS.md`(한 줄), `docs/agents-guide.md`, 루트 `README.md`, `docs/README.md`(색인).

## 3. 코드

### 프로젝트와 버전 고정

- `uv init --package`로 만든 구조를 기준으로 직접 정리했다. 템플릿의 `authors`(로컬 git 설정의 이메일)와 예제 `main()`은 넣지 않았고, 템플릿의 `ai/.gitignore`는 루트 `.gitignore`가 같은 역할(`.venv/`, `__pycache__/`, 캐시 폴더)을 하므로 가져오지 않았다.
- Python: `.python-version` `3.12` + `requires-python = ">=3.12,<3.13"`. CI 이미지 `python:3.12-slim`과 같은 minor.
- uv: `[tool.uv] required-version = "==0.13.5"`. 다른 uv로 실행하면 멈춘다(검증 결과 참고). 버전을 올릴 때는 `pyproject.toml`·CI `UV_VERSION`·Dockerfile(50)을 함께 바꾼다.
- 빌드 백엔드 `uv_build`(0.13.x). Dockerfile(50)의 `uv sync --no-editable`이 프로젝트를 설치할 수 있다.
- 앱 의존성은 `fastapi`(0.162.0)·`uvicorn[standard]`(0.54.0)만. dev 그룹은 `pytest`(9.1.1)·`ruff`(0.17.2)·`httpx2`(2.16.0).
- **계획과 다른 점**: dev 의존성 `httpx` → `httpx2`. 처음 `httpx`로 테스트하니 Starlette 1.9가 "`httpx` with `starlette.testclient` is deprecated; install `httpx2` instead" 경고를 냈다. `httpx2`는 pydantic 조직이 관리하는 후속 패키지(PyPI 2.16.0)이고, 바꾼 뒤 경고 없이 통과했다. 계획서에도 반영했다.

### 앱

- `main.py`: `app = FastAPI(title="oinkoink-ai")`, `GET /health` → `{"status": "UP"}`(backend `/actuator/health`와 같은 표기). 외부 API 상태는 보지 않는다.
- `run()`: 로컬 개발용(`127.0.0.1:8000`). `[project.scripts] oinkoink-ai-api`로 `uv run oinkoink-ai-api`가 된다. 컨테이너는 50에서 `uvicorn oinkoink_ai.main:app`으로 직접 띄운다.
- 함수 이름은 새 네이밍 문서에 맞춰 `get_health`(동사 + 대상)로 했다.

### 폴더 구조

U6(10/23 17:54) 파이프라인 단계에 맞춰 폴더를 만들고 README에 "여기에 두는 것 / 두지 않는 것"을 적었다. 폴더는 README만 두고 `__init__.py`는 코드가 생길 때 만든다. 주요 경계:

- `api/`: 사용자 요청·관리자·평가용 엔드포인트를 두지 않는다(각각 backend, U6 "만들지 않기로", 평가 계획).
- `extract/`: 조항 종류(조건/데이터/안내) 분류 단계와 추출 단위는 10/27 결정 예정으로 적었다.
- `validate/`: "컬럼없음"은 판정불가가 아니라 판정방식을 본인확인으로 바꾸는 처리로 구분했다.
- `store/`·`schema/`: 재판정은 backend, DB 테이블 정의·마이그레이션은 59·55에서 정한다고 적었다.

### 린터·포매터

`[tool.ruff]` `target-version = "py312"`, `line-length = 100`, lint `E`·`F`·`I`·`N`·`UP`·`B`. 포매터는 `ruff format`. Ruff 0.17은 Markdown 안 코드 블록도 포맷 대상으로 보며(`15 files already formatted`), 모두 통과했다.

### 네이밍 규칙

- `docs/conventions/ai/function-naming.md`: FE·BE 문서와 같은 절 구조(기본 형태 / 작업별 동사 / 조회와 반환 계약 / 도메인 동작 / FastAPI·Pydantic / 비동기 / 참고 및 적용 기준).
- AI 쪽에 맞춘 내용: 파이프라인 단계 동사(`fetch`·`collect`·`detect`·`parse`·`extract`·`validate`·`build`·`run`), `get`/`find`/`list`의 부재 계약(예외 / `None` / 빈 목록), `validate_`는 실패를 결과로 반환, 외부 API의 camelCase는 Pydantic alias로 연결, 초안 용어표(notice·clause·rule·application_route 등, 59에서 함께 확정).
- 약어 대문자는 PEP 8을 따라 BE와 다르게 둔다(`LHNoticeClient`). 문서에 그 차이를 적었다.
- 대소문자는 Ruff `N`이 검사하고 동사·용어는 리뷰로 확인한다.
- 루트 `AGENTS.md`의 "`ai/`, `infra/`는 … 다른 파트의 네이밍 규칙을 가져오지 않는다"에서 `ai/`를 뺐다. 같은 취지의 문장이 남아 있던 `docs/agents-guide.md`(지침 배치 표, "`ai/`에는 아직 별도 언어 규칙을 만들 근거가 없다")와 루트 `README.md`(폴더 구조, "백엔드·프런트엔드 변경 시")도 맞췄다. 이 두 파일은 계획 승인 범위(루트 `AGENTS.md` 한 줄) 밖이라 계획서에 "구현 중 추가"로 적었다.

### CI

`.gitlab-ci.yml`의 AI 부분만 바꿨다. FE·BE job은 그대로다.

- `.ai-rules`의 `exists`: `[ai/requirements.txt, ai/pyproject.toml]` → `[ai/pyproject.toml]`.
- `.ai`
  - 변수: `UV_VERSION: "0.13.5"`(pyproject의 `required-version`과 같은 값), `UV_PYTHON_DOWNLOADS: never`(이미지의 Python만 사용), `UV_CACHE_DIR`·`PIP_CACHE_DIR`을 프로젝트 안으로.
  - cache: 키 `ai/requirements.txt` → `ai/uv.lock`, 경로 `.uv-cache/`·`.pip-cache/`.
  - `before_script`: `pip install "uv==$UV_VERSION"` → `cd ai` → `uv sync --frozen`(lock 그대로, dev 포함).
  - `after_script`: `uv cache prune --ci`(cache 용량 축소, uv 문서의 CI 권장 방식).
- `ai-lint`: `pip install ruff` + `ruff check .` → `uv run ruff check .` + `uv run ruff format --check .`.
- `ai-build`: `python -m compileall -q .` → `uv run python -m compileall -q src`.
- `ai-test`: `pytest` → `uv run pytest`.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `brew install uv` → `uv --version` | `uv 0.13.5 (Homebrew 2026-10-22 aarch64-apple-darwin)` |
| `uv lock` → `uv lock --check` | 32개 패키지, lock과 pyproject 일치 |
| `uv sync --frozen` | 성공, `.venv` 생성 |
| `uv run python --version` | `Python 3.12.2` |
| `required-version`을 `==0.13.4`로 바꾼 사본에서 `uv sync --frozen` | `error: Required uv version ==0.13.4 does not match the running version 0.13.5` — 다른 버전이면 멈추는 것 확인 (원본은 수정하지 않음) |
| `uv run oinkoink-ai-api` → `curl localhost:8000/health` | `{"status":"UP"}` |
| `uv run pytest` | `1 passed` (httpx2로 바꾼 뒤 경고 없음) |
| `uv run ruff check .` | `All checks passed!` |
| `uv run ruff format --check .` | `15 files already formatted` |
| `getNotice` 함수를 임시 파일로 넣고 `uv run ruff check .` | `N802 Function name getNotice should be lowercase` → 파일 삭제 후 다시 통과 |
| `.gitlab-ci.yml` YAML 파싱(`yaml.safe_load`) | 성공, `.ai`·`ai-lint`·`ai-build`·`ai-test` 존재 |
| `python:3.12-slim` 컨테이너에서 수정한 `.ai` job과 같은 순서 실행(`pip install uv==0.13.5` → `uv sync --frozen` → ruff check·format → compileall → pytest → `uv cache prune --ci`) | 모두 성공. 컨테이너 Python `3.12.15`, `uv 0.13.5 (aarch64-unknown-linux-gnu)` |
| `git diff --check` | 공백 오류 없음 |
| 새 파일 인코딩·줄바꿈 | UTF-8/ASCII, CR 없음(LF) |

- `git diff --check`에 새 파일을 포함하려고 `git add -N`(intent-to-add)을 디렉터리 단위로 잠깐 실행한 뒤 바로 `git reset`으로 되돌렸다. 커밋할 파일 staging은 승인 후 파일별로 한다.
- 컨테이너 검증은 이 PC(Apple Silicon, arm64)에서 했다. CI Runner는 x86_64일 수 있다. `uv.lock`은 플랫폼 공통 lock이라 영향이 없을 것으로 보지만, 실제 확인은 push 후 CI에서 한다.
- 생략·실행 불가 항목: 실제 GitLab CI 실행(커밋·push 전). FE·BE job이 `.gitlab-ci.yml` 변경으로 함께 도는지와 그 통과 여부도 push 후 확인한다.
- 최신 기준 브랜치 반영 여부: `git fetch origin` 후 `HEAD...origin/develop` 차이 `0 0`(develop 최신 상태에서 분기, 그 뒤 develop 변경 없음).

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다섯 항목 모두 로컬에서 확인했다. 실제 CI 통과는 push 후 확인이 남았다.
- 남은 작업·위험
  - CI 설정 변경이라 Git 컨벤션 예외 규칙대로 CI 담당(이가은) 승인 후 사람이 머지해야 한다. 변경 설명 문서는 따로 전달한다.
  - Dockerfile(50) 계획서의 `app.main:app`·`python:3.12-slim-bookworm` 가정을 이 결과(`oinkoink_ai.main:app`, uv 0.13.5)에 맞춰야 한다.
  - compose(77)의 `ai` 서비스 주석은 50이 끝난 뒤 푼다.
  - AI 스택 문서는 런타임 HTTP 클라이언트로 `httpx`를 적었다. Starlette가 `httpx2`로 옮겨 가는 흐름이라, 수집·파싱 티켓에서 외부 API 클라이언트를 `httpx`로 할지 `httpx2`로 할지 다시 확인한다.
  - Notion 네이밍 컨벤션 페이지에 AI 하위 페이지를 추가하는 일은 사람이 한다(Drive 사본은 읽기 전용).
  - 팀원 PC에는 uv 0.13.5 설치가 필요하다(README에 공식 설치 방법 링크).
- 전달 상태: 커밋·push·MR 하지 않음. Jira 상태 변경 안 함.
