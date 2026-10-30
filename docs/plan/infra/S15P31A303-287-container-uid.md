# S15P31A303-287 — BE·AI 컨테이너 실행 사용자 uid 고정

## 티켓·완료 기준

- 티켓: [S15P31A303-287](https://ssafy.atlassian.net/browse/S15P31A303-287)
- 브랜치: `chore/S15P31A303-287-container-uid`(origin/develop `c70ce15`에서 새로 만듦)
- 완료 기준:
  - [ ] backend·ai 이미지에서 `id app` 결과가 uid=10001, gid=10001
  - [ ] develop 머지 후 개발 서버에서 backend·ai-api·ai-worker 컨테이너가 정상 실행(health UP)

크기: 보통. 바뀌는 줄은 Dockerfile 두 곳이지만 배포 이미지의 실행 사용자를 바꾸므로 작은 작업으로 보지 않는다.

## 왜 필요한가

- 두 Dockerfile은 `groupadd --system app && useradd --system --gid app ...`으로 실행 사용자를 만든다. 번호를 정하지 않아 시스템 범위(999부터 아래로)에서 자동으로 배정된다.
- 개발 서버의 `gitlab-runner`(docker 그룹)도 uid 999다(-130 결과 문서). 리눅스는 이름이 아니라 번호로 사용자를 구분하므로, 컨테이너를 탈출한 공격자는 서버에서 Docker를 다룰 수 있는 `gitlab-runner`로 취급된다.
- 서버에 없는 번호로 고정하면 탈출해도 권한 없는 사용자가 된다.

## 할 일 — 파일 단위

- `backend/Dockerfile`: `groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app --no-create-home app`. 주석에 번호를 고정한 이유 한 줄.
- `ai/Dockerfile`: 같은 변경.

10001을 고른 이유: 일반 사용자(1000~)·시스템 사용자(~999) 범위를 피하고, 컨테이너 사용자 번호로 흔히 쓰는 값이다. 두 기반 이미지(`eclipse-temurin:*-noble`의 `ubuntu`=1000, `python:*-slim-trixie`)에 겹치는 사용자가 없다.

## 영향 확인

- 배포 compose(`infra/deploy/compose.yaml`, `ai-compose.yaml`)와 루트 `compose.yaml`은 두 컨테이너에 볼륨을 붙이지 않는다. 파일 소유자 번호가 바뀌어 생기는 권한 문제가 없다.
- 이미지 안 파일은 `COPY --chown=app:app`으로 이름을 따라가므로 그대로 동작한다.

## 검증 — 단계 → 확인 방법

- 빌드 → `docker build -t oinkoink-backend:uid-check backend`, `docker build -t oinkoink-ai:uid-check ai`
- 번호 → `docker run --rm --entrypoint id oinkoink-backend:uid-check`, `docker run --rm --entrypoint id oinkoink-ai:uid-check` → `uid=10001(app) gid=10001(app)`
- 실행 → 루트 `compose.yaml`로 `docker compose up -d --build` → backend `/actuator/health` UP, ai-api `/health` UP
- 서버(머지 후) → develop 파이프라인의 `deploy-backend`·`deploy-ai` 성공, 서버에서 `docker exec <컨테이너> id`

## 하지 않을 것

- 서버 `gitlab-runner`의 uid 변경(서버 계정 작업은 범위 밖)
- user namespace remap 등 Docker 데몬 설정 변경
- 프런트 웹(Nginx 정적 파일)·DB·모니터링 컨테이너(공식 이미지 기본 사용자 유지)

## 열린 질문

- 없음
