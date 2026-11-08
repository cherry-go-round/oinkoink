# AI 서버 이미지. 빌드 단계(uv)에서 가상환경을 만들고, 실행 단계에는 그 가상환경만 담는다.
# 빌드: docker build -t oinkoink-ai ai   (저장소 루트에서)
# ai-api와 ai-worker가 같은 이미지를 쓴다. 기본 CMD는 ai-api이고, worker는 compose에서 command로 바꾼다.
# Python은 CI(python:3.12-slim → Debian 13 trixie · 3.12.15)와 같은 버전으로 고정한다 (latest 등 움직이는 태그를 쓰지 않음)

# ===== uv 바이너리 =====
# ai/pyproject.toml의 [tool.uv] required-version과 같은 버전. 다르면 아래 uv sync가 멈춘다
FROM ghcr.io/astral-sh/uv:0.13.5 AS uv

# ===== 1단계: 빌드 =====
FROM python:3.12.15-slim-trixie AS build
COPY --from=uv /uv /usr/local/bin/uv

# UV_COMPILE_BYTECODE: 실행할 때 .pyc를 만들지 않도록 미리 컴파일한다
# UV_LINK_MODE: 캐시와 가상환경이 다른 파일시스템이어도 경고 없이 복사한다
# UV_PYTHON_DOWNLOADS: 이 이미지의 Python만 쓰고 다른 Python을 내려받지 않는다
# UV_PROJECT_ENVIRONMENT: 실행 단계로 통째로 옮길 수 있게 가상환경을 고정된 경로에 만든다
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/opt/venv

WORKDIR /workspace

# 의존성 목록을 소스보다 먼저 복사해 설치해 둔다.
# 코드만 바뀌었을 때 이 단계는 캐시를 재사용해서 다시 빌드할 때 의존성을 새로 받지 않는다
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --frozen --no-dev --no-install-project

# 프로젝트 설치. uv_build는 pyproject의 readme(README.md)가 있어야 빌드된다.
# --no-editable: 소스를 가리키지 않고 가상환경 안에 복사해 설치하므로, 실행 단계에 소스가 필요 없다
COPY README.md ./
COPY src src
RUN uv sync --frozen --no-dev --no-editable

# ===== 2단계: 실행 =====
# 가상환경이 이 경로의 Python을 가리키므로 빌드 단계와 같은 이미지를 쓴다. uv·소스·테스트는 넘어오지 않는다
FROM python:3.12.15-slim-trixie

# HWP·HWPX 첨부를 보기용 PDF로 바꾸는 도구(523). 코드보다 먼저 두어 이 층(약 700MB)은 버전이 바뀌어도
# 다시 쌓이지 않는다. LibreOffice Writer(MPL) + Java(H2Orestart가 Java 확장) + 한글 글꼴.
# fonts-noto-cjk는 나눔에 없는 기호(반각 가운뎃점 U+FF65 등)를 채운다.
# H2Orestart(HWP·HWPX 읽기 확장, GPLv3)는 우리 코드와 링크하지 않고 soffice가 읽기만 한다
ARG H2ORESTART_VERSION=0.8.0
ARG H2ORESTART_SHA256=f36c19fa6b7dff1cf34114d926bdc088e6bcfa7fdc93d67eaafd3f572be1d62c
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        libreoffice-writer-nogui libreoffice-java-common default-jre-headless \
        fonts-nanum fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/* \
    && python -c "import urllib.request; urllib.request.urlretrieve('https://github.com/ebandal/H2Orestart/releases/download/v${H2ORESTART_VERSION}/H2Orestart.oxt', '/tmp/H2Orestart.oxt')" \
    && echo "${H2ORESTART_SHA256}  /tmp/H2Orestart.oxt" | sha256sum -c - \
    && unopkg add --shared /tmp/H2Orestart.oxt \
    && rm -f /tmp/H2Orestart.oxt

# root로 실행하면 컨테이너가 뚫렸을 때 피해가 커지므로 전용 사용자로 실행한다
# uid·gid는 서버에 없는 10001로 고정한다. 자동 배정(999)은 서버의 gitlab-runner와 겹쳐 탈출 시 같은 사용자로 취급된다
RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app
COPY --from=build --chown=app:app /opt/venv /opt/venv

# PYTHONUNBUFFERED: 로그를 버퍼 없이 바로 내보내 docker logs에 즉시 보이게 한다
# PYTHONDONTWRITEBYTECODE: 빌드 때 컴파일했으므로 실행 중에 .pyc를 쓰지 않는다
# LANG: 한국어 공고문·파일명을 UTF-8로 다룬다
ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    LANG=C.UTF-8 \
    TZ=Asia/Seoul

WORKDIR /app
USER app

# 내부망 전용. 호스트에 포트를 열지는 compose에서 정한다
EXPOSE 8000
# 서버 하나에 BE·AI·DB·CI Runner가 같이 돌아서 worker 수는 2로 시작한다
CMD ["uvicorn", "oinkoink_ai.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
