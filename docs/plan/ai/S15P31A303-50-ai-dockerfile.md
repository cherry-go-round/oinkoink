# S15P31A303-50 — AI 서버 Dockerfile 작성

## 티켓·완료 기준

- 티켓: [S15P31A303-50](https://ssafy.atlassian.net/browse/S15P31A303-50)
- 브랜치: `chore/S15P31A303-50-ai-dockerfile`
- 완료 기준:
  - [ ] Dockerfile 작성
  - [ ] 로컬에서 이미지 빌드 후 서버 응답 확인

크기: 보통. 파일은 2개지만 이후 docker-compose(77)·자동 배포(78)가 이 이미지를 그대로 쓴다.

**선행 조건**: 티켓 참고란에 "AI 서버 프로젝트 생성 이후 진행"이라고 되어 있으나 S15P31A303-43(AI 서버 프로젝트 생성)은 `해야 할 일`이고 현재 `ai/`에는 `.gitkeep`만 있다. 따라서 이 티켓은 **Dockerfile 초안 작성**까지를 먼저 하고, 빌드·응답 확인(완료 기준 2)은 43이 develop에 들어온 뒤 진행한다. → 열린 질문 1

## 왜 필요한가

개발 서버(EC2 한 대)는 모든 서비스를 Docker로 띄우는 구조다. AI 서버도 이미지가 있어야 compose(77)에서 backend·DB와 함께 실행할 수 있다. AI 서버는 외부 API(GMS·Upstage·S3)만 호출하고 로컬 모델·GPU가 없으므로 slim 이미지로 충분하다.

## 할 일 — 파일 단위

- `ai/Dockerfile` (신규) — 멀티 스테이지. ai-api·ai-worker가 같은 이미지를 쓰고 실행 명령만 다르게 한다.
  - **uv 단계**: `ghcr.io/astral-sh/uv:<버전>`에서 `uv` 바이너리만 복사. 버전은 43에서 고정하는 uv 버전과 맞춘다(움직이는 태그 금지).
  - **빌드 단계**: `python:3.12-slim-bookworm`(CI `.ai` 이미지와 같은 3.12).
    - `pyproject.toml`·`uv.lock`만 먼저 복사 → `uv sync --frozen --no-dev --no-install-project`로 의존성 설치. 코드만 바뀌면 이 레이어를 캐시로 재사용한다.
    - 소스 복사 후 `uv sync --frozen --no-dev --no-editable`로 프로젝트 설치. 가상환경은 `/opt/venv`.
    - 백엔드(76)와 같은 이유로 **BuildKit 캐시·bind 마운트(`RUN --mount`)는 쓰지 않고 레이어 캐시**만 쓴다. 참고자료 초안의 `--mount` 부분은 일반 `COPY`로 바꾼다.
    - `UV_COMPILE_BYTECODE=1`, `UV_LINK_MODE=copy`, `UV_PYTHON_DOWNLOADS=never`(이미지의 Python만 사용).
  - **실행 단계**: `python:3.12-slim-bookworm`. `/opt/venv`와 앱 패키지만 복사하고 uv·소스 외 파일은 넣지 않는다.
    - root가 아닌 전용 사용자 `app`으로 실행.
    - `PYTHONUNBUFFERED=1`, `PYTHONDONTWRITEBYTECODE=1`, `LANG=C.UTF-8`(한국어 공고문 로그·파일명), `TZ=Asia/Seoul`, `PATH`에 `/opt/venv/bin`.
    - `EXPOSE 8000`(내부망 전용. 호스트 publish 여부는 compose에서 정한다).
    - 기본 `CMD`는 ai-api: `uvicorn <모듈>:app --host 0.0.0.0 --port 8000 --workers 2`. `--proxy-headers`는 붙이지 않는다(AI는 nginx 바로 뒤가 아님).
  - 모듈 경로(`app.main:app` 가정)와 복사할 패키지 디렉터리는 43의 실제 구조에 맞춘다.
- `ai/.dockerignore` (신규): `.venv/`, 캐시(`__pycache__`, `.pytest_cache`, `.ruff_cache` 등), `.env`·`.env.*`, `tests/`, 평가·원문 데이터(`data/`, `eval/`, `*.pdf`, `*.hwp`, `*.hwpx`), IDE 파일. 비밀값·대용량 데이터가 이미지에 들어가지 않게 한다.
- `ai/README.md`: 이미지 빌드·실행 명령 추가(43에서 README가 생긴 뒤. 없으면 이 티켓에서 해당 절만 추가).

## 검증 — 단계 → 확인 방법

43 반영 후, Docker Desktop을 켠 로컬 PC에서 진행한다. (현재 이 PC는 Docker 클라이언트만 있고 엔진이 꺼져 있다.)

- 이미지 빌드 → `docker build -t oinkoink-ai:local ai` 성공.
- 서버 응답 → `docker run -d -p 8000:8000 oinkoink-ai:local` 후 `curl localhost:8000/health`(또는 43이 정한 경로)가 200. 확인용 임시 publish이며 compose에서는 publish하지 않는다.
- dev 의존성 제외 → 컨테이너 안에서 `python -c "import pytest"` 실패.
- 비 root 실행 → 컨테이너 안 `id`가 root가 아님.
- 비밀값 미포함 → `docker run --rm --entrypoint ls oinkoink-ai:local -a /app`에 `.env` 없음.
- 이미지 크기 → `docker image ls oinkoink-ai`로 확인해 결과 문서에 기록.
- 캐시 → 소스 한 줄만 바꾸고 다시 빌드하면 의존성 설치 단계가 `CACHED`.

## 하지 않을 것

- docker-compose(ai-api·ai-worker 서비스, `internal`/`egress` 네트워크, `mem_limit`, `env_file`): S15P31A303-77. 참고자료의 compose 예시와 "외부 호출은 worker만, ai-api는 internal 네트워크만" 원칙은 77 담당자에게 결과 문서로 전달한다.
- `HEALTHCHECK` 지시어: 같은 이미지를 HTTP 서버가 없을 수 있는 ai-worker도 쓰므로 Dockerfile에 넣으면 worker가 unhealthy가 된다. 백엔드(76)와 같이 compose(77)에서 ai-api에만 건다.
- ai-worker 실행 명령: 큐·주기 실행·HTTP 여부가 미정. Dockerfile에는 ai-api 기본 `CMD`만 두고 worker는 compose에서 `command`로 덮어쓴다.
- AI 서버 프로젝트 생성·`/health` 구현·uv 버전 결정: S15P31A303-43.
- 레지스트리 push·자동 배포·CI 이미지 빌드: S15P31A303-78.
- CI(`.ai` job)의 pip → uv 전환: CI 담당 범위. 단, 43이 uv로 가면 CI가 `pip install .`로 도는지 결과 문서에 위험으로 적는다.

## 열린 질문

1. ~~43(프로젝트 생성)이 아직 없는데 어떻게 진행할까?~~ → 결정: 지금 Dockerfile·.dockerignore 초안만 작성해 두고, 43이 develop에 머지되면 rebase 후 경로·버전을 맞추고 빌드 검증한다. (43을 먼저 끝내는 안, 검증용 최소 앱을 이 티켓에 넣는 안은 택하지 않음)
2. **이미지 이름**: 백엔드가 `oinkoink-backend`이므로 `oinkoink-ai`로 맞출지(참고자료 초안은 `eodisalkka/ai`). 추천: `oinkoink-ai`.
3. **uvicorn `--workers 2`**: t2.xlarge 한 대를 나눠 쓰는 것을 감안한 출발값. 그대로 둘지.
