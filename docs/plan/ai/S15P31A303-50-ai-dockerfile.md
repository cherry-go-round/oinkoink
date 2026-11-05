# S15P31A303-50 — AI 서버 Dockerfile 작성

## 티켓·완료 기준

- 티켓: [S15P31A303-50](https://ssafy.atlassian.net/browse/S15P31A303-50)
- 브랜치: `chore/S15P31A303-50-ai-dockerfile`
- 완료 기준:
  - [ ] Dockerfile 작성
  - [ ] 로컬에서 이미지 빌드 후 서버 응답 확인

크기: 보통. 파일은 2개지만 이후 docker-compose(77)·자동 배포(78)가 이 이미지를 그대로 쓴다.

**선행 조건 (10/24 갱신)**: S15P31A303-43은 MR !15로 올라가 CI 담당 승인을 기다리고 있다(develop 미머지). 이 브랜치는 **43 브랜치 위에서** 작업해 빌드·응답 확인까지 지금 끝내고, MR은 43이 develop에 머지된 뒤 `origin/develop`으로 rebase해서 올린다. → 열린 질문 1

43에서 정해진 값(이 계획의 전제):

- 패키지·실행 모듈: `oinkoink_ai`, `oinkoink_ai.main:app`, 상태 확인 `GET /health` → `{"status":"UP"}`.
- uv `0.13.5`(`ai/pyproject.toml`의 `required-version`, CI `UV_VERSION`과 같은 값).
- 빌드 백엔드 `uv_build`: 프로젝트를 설치할 때 `ai/README.md`가 있어야 한다(없으면 빌드 실패를 43에서 확인).
- 의존성 원본 `ai/pyproject.toml` + `ai/uv.lock`, dev 그룹 `pytest`·`ruff`·`httpx2`.

## 왜 필요한가

개발 서버(EC2 한 대)는 모든 서비스를 Docker로 띄우는 구조다. AI 서버도 이미지가 있어야 compose(77)에서 backend·DB와 함께 실행할 수 있다. AI 서버는 외부 API(GMS·Upstage·S3)만 호출하고 로컬 모델·GPU가 없으므로 slim 이미지로 충분하다.

## 할 일 — 파일 단위

- `ai/Dockerfile` (신규) — 멀티 스테이지. ai-api·ai-worker가 같은 이미지를 쓰고 실행 명령만 다르게 한다.
  - **uv 단계**: `ghcr.io/astral-sh/uv:0.13.5`에서 `uv` 바이너리만 복사(태그 존재 확인함). 버전이 `required-version`과 다르면 빌드 중 `uv sync`가 멈추므로 어긋남이 바로 드러난다.
  - **빌드 단계**: `python:3.12.15-slim-trixie`(열린 질문 4). patch·배포판까지 고정한다.
    - `pyproject.toml`·`uv.lock`·`.python-version`만 먼저 복사 → `uv sync --frozen --no-dev --no-install-project`로 의존성 설치. 코드만 바뀌면 이 레이어를 캐시로 재사용한다.
    - `README.md`·`src/` 복사 후 `uv sync --frozen --no-dev --no-editable`로 프로젝트 설치. 가상환경은 `/opt/venv`(`UV_PROJECT_ENVIRONMENT`).
    - 백엔드(76)와 같은 이유로 **BuildKit 캐시·bind 마운트(`RUN --mount`)는 쓰지 않고 레이어 캐시**만 쓴다. 참고자료 초안의 `--mount` 부분은 일반 `COPY`로 바꾼다.
    - `UV_COMPILE_BYTECODE=1`, `UV_LINK_MODE=copy`, `UV_PYTHON_DOWNLOADS=never`(이미지의 Python만 사용).
  - **실행 단계**: 빌드 단계와 같은 `python:3.12.15-slim-trixie`(가상환경의 Python 경로가 같아야 한다). `/opt/venv`만 복사한다. 프로젝트는 `--no-editable`로 venv 안에 설치되므로 uv·소스·`tests/`는 넣지 않는다.
    - root가 아닌 전용 사용자 `app`으로 실행.
    - `PYTHONUNBUFFERED=1`, `PYTHONDONTWRITEBYTECODE=1`, `LANG=C.UTF-8`(한국어 공고문 로그·파일명), `TZ=Asia/Seoul`, `PATH`에 `/opt/venv/bin`.
    - `EXPOSE 8000`(내부망 전용. 호스트 publish 여부는 compose에서 정한다).
    - 기본 `CMD`는 ai-api: `uvicorn oinkoink_ai.main:app --host 0.0.0.0 --port 8000 --workers 2`. `--proxy-headers`는 붙이지 않는다(AI는 nginx 바로 뒤가 아님).
- `ai/.dockerignore` (신규): `.venv/`, 캐시(`__pycache__`, `.pytest_cache`, `.ruff_cache` 등), `.env`·`.env.*`, `tests/`, 평가·원문 데이터(`data/`, `eval/`, `*.pdf`, `*.hwp`, `*.hwpx`), IDE 파일. 비밀값·대용량 데이터가 이미지에 들어가지 않게 한다. `README.md`·`uv.lock`·`.python-version`은 빌드에 필요하므로 제외하지 않는다.
- `ai/README.md`: "Docker 이미지" 절 추가(backend README와 같은 형식: 빌드·실행·확인·삭제 명령과 이미지 구성 설명).

## 검증 — 단계 → 확인 방법

43 브랜치 위에서, Docker Desktop을 켠 로컬 PC에서 진행한다. 43 머지 후 rebase하면 같은 검증을 다시 한 번 돌린다.

- 이미지 빌드 → `docker build -t oinkoink-ai:local ai` 성공.
- 서버 응답 → `docker run -d -p 8000:8000 oinkoink-ai:local` 후 `curl localhost:8000/health`가 `{"status":"UP"}`. 확인용 임시 publish이며 compose에서는 publish하지 않는다.
- dev 의존성 제외 → 컨테이너 안에서 `python -c "import pytest"`, `python -c "import ruff"` 실패.
- 소스 미포함 → 이미지 안에 `src/`·`tests/`·`uv`가 없고, `oinkoink_ai`는 `/opt/venv` site-packages에서 import됨.
- 비 root 실행 → 컨테이너 안 `id`가 root가 아님.
- 비밀값 미포함 → `docker run --rm --entrypoint ls oinkoink-ai:local -a /app`에 `.env` 없음.
- 이미지 크기 → `docker image ls oinkoink-ai`로 확인해 결과 문서에 기록.
- 캐시 → 소스 한 줄만 바꾸고 다시 빌드하면 의존성 설치 단계가 `CACHED`.

## 하지 않을 것

- docker-compose(ai-api·ai-worker 서비스, `internal`/`egress` 네트워크, `mem_limit`, `env_file`): S15P31A303-77. 참고자료의 compose 예시와 "외부 호출은 worker만, ai-api는 internal 네트워크만" 원칙은 77 담당자에게 결과 문서로 전달한다.
- `HEALTHCHECK` 지시어: 같은 이미지를 HTTP 서버가 없을 수 있는 ai-worker도 쓰므로 Dockerfile에 넣으면 worker가 unhealthy가 된다. 백엔드(76)와 같이 compose(77)에서 ai-api에만 건다.
- ai-worker 실행 명령: 큐·주기 실행·HTTP 여부가 미정. Dockerfile에는 ai-api 기본 `CMD`만 두고 worker는 compose에서 `command`로 덮어쓴다.
- AI 서버 프로젝트 생성·`/health` 구현·uv 버전 결정: S15P31A303-43(완료, MR !15).
- 레지스트리 push·자동 배포·CI 이미지 빌드: S15P31A303-78.
- CI(`.ai` job)의 pip → uv 전환: S15P31A303-43에서 처리했다.

## 열린 질문

1. ~~43(프로젝트 생성)이 아직 없는데 어떻게 진행할까?~~ → 결정(10/23): 초안만 작성하고 43 머지 후 검증. → **변경 결정(10/24)**: 이 브랜치를 43 브랜치 위에 두고 지금 빌드·응답 검증까지 끝낸다. MR은 43 머지 뒤 `origin/develop`으로 rebase해서 올린다(원격의 이 브랜치는 기준이 바뀌므로 그때 `--force-with-lease`로 push, 별도 허락). 43이 리뷰에서 바뀌면 다시 rebase하고 검증한다.
2. ~~이미지 이름~~ → 결정: `oinkoink-ai`. compose(77) 초안의 `oinkoink-ai:local`과 같다.
3. ~~uvicorn `--workers 2`~~ → 결정: 2로 시작한다.
4. ~~베이스 이미지 배포판~~ → 결정: `python:3.12.15-slim-trixie`. CI의 `python:3.12-slim`(10/24 기준 Debian 13 trixie · Python 3.12.15)과 같은 OS·Python이다.
