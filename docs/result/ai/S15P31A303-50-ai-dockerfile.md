# S15P31A303-50 — AI 서버 Dockerfile 작성

## 1. 머리말

- 티켓: [S15P31A303-50](https://ssafy.atlassian.net/browse/S15P31A303-50)
- 브랜치: `chore/S15P31A303-50-ai-dockerfile` (`origin/develop` 위. 43 머지 후 rebase)
- 계획서: [S15P31A303-50-ai-dockerfile.md](../../plan/ai/S15P31A303-50-ai-dockerfile.md)
- 한 줄 요약: uv 0.13.5로 가상환경을 만들고 실행 단계에는 가상환경만 담는 멀티 스테이지 이미지(`oinkoink-ai`, 186MB)를 만들었다. 컨테이너에서 `/health`가 `UP`이고, 전용 사용자로 실행되며 dev 의존성·소스·uv는 이미지에 없다.

## 2. 구조

```
ai/
├── Dockerfile       # 신규
├── .dockerignore    # 신규
└── README.md        # "Docker 이미지" 절 추가
```

계획서는 10/24 결정(43 위에서 검증, 이미지 이름, worker 수, 베이스 이미지)을 반영했다.

## 3. 코드

### 단계 구성

| 단계 | 이미지 | 하는 일 |
| --- | --- | --- |
| `uv` | `ghcr.io/astral-sh/uv:0.13.5` | `uv` 바이너리만 제공 |
| `build` | `python:3.12.15-slim-trixie` | 의존성 설치 → 프로젝트 설치, 가상환경 `/opt/venv` |
| 실행 | `python:3.12.15-slim-trixie` | `/opt/venv`만 복사, 전용 사용자 `app`, `uvicorn` 실행 |

- 버전 고정: uv는 `ai/pyproject.toml`의 `required-version`과 같은 0.13.5. 다르면 빌드 중 `uv sync`가 멈춘다. Python은 CI의 `python:3.12-slim`이 지금 가리키는 것과 같은 Debian 13 trixie · 3.12.15로 고정했다(두 태그의 digest가 같음을 pull할 때 확인).
- 캐시: `pyproject.toml`·`uv.lock`·`.python-version`만 먼저 복사해 `uv sync --frozen --no-dev --no-install-project`로 의존성을 설치하고, 그다음 `README.md`·`src/`를 복사해 프로젝트를 설치한다. 백엔드(76)와 같이 `RUN --mount` 없이 레이어 캐시만 쓴다.
- `README.md` 복사: 빌드 백엔드 `uv_build`가 pyproject의 `readme`를 읽기 때문에 프로젝트 설치 전에 필요하다(43에서 없을 때 빌드 실패를 확인).
- `--no-editable`: 프로젝트가 소스를 가리키지 않고 `/opt/venv/lib/python3.12/site-packages/oinkoink_ai`로 복사 설치된다. 그래서 실행 단계에는 소스가 필요 없다.
- uv 환경 변수: `UV_COMPILE_BYTECODE=1`(빌드 때 .pyc 생성), `UV_LINK_MODE=copy`, `UV_PYTHON_DOWNLOADS=never`, `UV_PROJECT_ENVIRONMENT=/opt/venv`.
- 실행 환경 변수: `PATH`에 `/opt/venv/bin`, `PYTHONUNBUFFERED=1`, `PYTHONDONTWRITEBYTECODE=1`, `LANG=C.UTF-8`, `TZ=Asia/Seoul`. 베이스 이미지에 `tzdata`가 있어 `TZ`가 적용된다(컨테이너 `date`가 KST).
- 사용자: `groupadd --system app && useradd --system --gid app --no-create-home app`, `USER app`. 가상환경도 `--chown=app:app`으로 복사.
- `EXPOSE 8000`, `CMD ["uvicorn", "oinkoink_ai.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]`. `HEALTHCHECK`는 넣지 않았다(같은 이미지를 HTTP가 없을 수 있는 worker도 쓰므로 compose에서 ai-api에만 건다).

### .dockerignore

`.venv/`, `__pycache__`·`*.py[cod]`, `.pytest_cache`·`.ruff_cache`·`.mypy_cache`·`.coverage`·`htmlcov/`, `tests/`, `.env`·`.env.*`, `data/`·`eval/`·`*.pdf`·`*.hwp`·`*.hwpx`, `build/`·`dist/`, IDE·OS 파일, `Dockerfile`·`.dockerignore`. 빌드에 필요한 `README.md`·`uv.lock`·`.python-version`은 제외하지 않았다.

### README

`ai/README.md`에 backend README와 같은 형식으로 "Docker 이미지" 절을 넣었다: 빌드·실행·확인·삭제 명령, 단계 구성, 실행 사용자, 기본 명령과 worker 실행 방식, 포트는 확인용이라는 안내.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `docker manifest inspect` (`ghcr.io/astral-sh/uv:0.13.5`, `python:3.12.15-slim-trixie`) | 두 태그 모두 존재 |
| 베이스 이미지 확인(`/etc/os-release`, `python --version`, `/usr/share/zoneinfo/Asia/Seoul`, `groupadd`·`useradd`) | Debian 13 trixie, 3.12.15, tzdata 있음, 사용자 도구 있음 |
| `docker build -t oinkoink-ai:local ai` | 성공. 프로젝트 설치 단계에서 `Bytecode compiled 459 files` |
| `docker run -d -p 8000:8000 oinkoink-ai:local` → `curl localhost:8000/health` | `{"status":"UP"}`, 로그에 worker 2개의 `Application startup complete` |
| 컨테이너 `id` | `uid=999(app) gid=999(app)` — root 아님 |
| 컨테이너 `date`, `$LANG` | KST, `C.UTF-8` |
| `python -c "import pytest"` / `ruff` / `httpx2` | 셋 다 import 실패 — dev 의존성 미포함 |
| `python -c "import oinkoink_ai; print(oinkoink_ai.__file__)"` | `/opt/venv/lib/python3.12/site-packages/oinkoink_ai/__init__.py` |
| 이미지 안 `/app`, `/workspace`, `uv`, `test_health.py`, `.env` | `/app` 비어 있음, `/workspace` 없음, uv 없음, 테스트·`.env` 없음 |
| `docker image ls` | `oinkoink-ai:local` 186MB (베이스 145MB) |
| 사본에서 `main.py` 한 줄만 바꾸고 다시 빌드 | 의존성 설치(`build 5/8`)·사용자 생성 단계 `CACHED`, `src` 복사·프로젝트 설치·venv 복사만 다시 실행 |
| `ai/`에서 `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest` | 통과(README 변경 후 재확인) |
| `git diff --check` | 공백 오류 없음 |

- 새 파일을 `git diff --check`에 넣으려고 `ai/Dockerfile`·`ai/.dockerignore`를 `git add -N`했다가 바로 `git reset`으로 되돌렸다.
- 이미지는 이 PC(Apple Silicon, arm64)에서 빌드했다. 개발 서버(x86_64로 예상)에서의 빌드는 배포(78) 때 확인한다.
- 생략·실행 불가 항목: 없음.
- 최신 기준 브랜치 반영 여부: 43(MR !15)이 develop에 머지된 뒤(`8d9b8fd`) `origin/develop`으로 rebase했다. 충돌 없음, 뒤처짐 0. rebase 후 10/25에 다시 확인했다: `uv run ruff check .`·`uv run ruff format --check .`·`uv run pytest`(1 passed) 통과, `docker build` 성공, 컨테이너 `/health` → `{"status":"UP"}`, `id` → `uid=999(app)`, 이미지 186MB.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 두 항목 모두 로컬에서 확인했다.
- 남은 작업·위험
  - **push 방법**: rebase로 원격의 이 브랜치(`b59c22c`, 계획서 커밋 1개)와 이력이 달라졌다. 계획서 내용은 rebase된 첫 커밋과 같으므로 `--force-with-lease`로 push한다(별도 허락).
  - 코드가 바뀌면 실행 단계의 `/opt/venv` 레이어(의존성 포함)가 통째로 다시 만들어진다. 지금 크기로는 문제가 없고, 배포가 잦아져 전송이 느려지면 의존성과 프로젝트를 다른 레이어로 나누는 방법을 검토한다.
  - compose(77)의 `ai` 서비스 주석 해제, ai-api/ai-worker 네트워크 분리, `mem_limit`, `HEALTHCHECK`: 77.
  - 이미지 레지스트리·자동 배포(`deploy-ai`): 78.
  - CI의 `python:3.12-slim`은 움직이는 태그라, 나중에 다른 Debian·Python patch를 가리키면 CI와 이미지의 환경이 달라진다. 그때 Dockerfile 태그를 함께 올린다.
- 전달 상태: 로컬 커밋까지. push·MR 하지 않음. Jira 상태 변경 안 함.
