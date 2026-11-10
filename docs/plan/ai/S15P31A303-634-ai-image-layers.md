# S15P31A303-634 — AI 이미지 가상환경 층을 의존성·코드로 나누기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-634
- 브랜치: `chore/S15P31A303-634-ai-image-layers`
- 크기: 보통. `ai/Dockerfile` 한 파일이지만 배포 이미지가 바뀐다.
- 완료 기준:
  - [ ] 코드만 바뀐 빌드에서 실행 이미지의 새 층이 수 MB다. 의존성 가상환경 층은 uv.lock이 바뀔 때만 새로 생긴다
  - [ ] 새 이미지에서 ai-api(uvicorn)와 ai-worker(python -m oinkoink_ai.worker)가 지금과 같이 돈다
  - [ ] 이미지 크기와 코드만 바뀐 다시 빌드의 새 층 크기를 전후로 재서 기록한다
  - [ ] 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

지금 빌드 단계는 ① 의존성만 설치(`uv sync --no-install-project`) → ② 소스 복사 → ③ 프로젝트를 `/opt/venv` 안에 설치(`uv sync --no-editable`)하고, 실행 단계가 `COPY --from=build /opt/venv /opt/venv`로 가상환경을 통째로 옮긴다. ③이 `/opt/venv`를 바꾸므로 코드가 한 줄만 바뀌어도 실행 이미지에 의존성까지 든 약 280MB 층이 새로 생긴다. 11/10 개발 서버 빌드 캐시 77.6GB 중 약 28GB가 이 층(약 100개)이었다.

## 할 일 — 파일 단위

- `ai/Dockerfile`:
  - 빌드 단계를 둘로 나눈다. `deps`(지금의 ①까지)와, 그 위에서 ②·③을 하는 `build`.
  - `build` 단계 끝에서 ③이 더한 파일만 따로 모은다(`/opt/project`에 가상환경 안 경로 그대로): `site-packages/oinkoink_ai/`, `site-packages/oinkoink_ai-*.dist-info/`, `bin/oinkoink-ai-api`. 버전·Python 경로는 glob으로 잡는다.
  - 실행 단계: `COPY --from=deps /opt/venv /opt/venv`(의존성, `uv.lock`이 바뀔 때만 새 층) 다음에 `COPY --from=build /opt/project/ /opt/venv/`(우리 코드, 수 MB). LibreOffice 층·사용자·ENV·CMD는 그대로다.
  - 주석에 층을 나눈 이유를 적는다.
- `infra/deploy/README.md`·`.gitlab-ci.yml`: 바꾸지 않는다. COPY 대상 파일(`README.md`·`src`·`pyproject.toml`·`uv.lock`·`.python-version`)이 같아 `deploy-ai`의 `changes` 목록도 그대로다.
- `docs/result/ai/S15P31A303-634-ai-image-layers.md`.

## 검증 — 단계 → 확인 방법

로컬 Docker(29.6)로 한다.

1. **③이 더하는 파일이 위 셋뿐인지** → `deps`와 `build` 단계 이미지를 각각 만들어 `/opt/venv` 파일 목록을 비교한다. 다른 파일이 있으면 모으는 목록에 넣는다.
2. **크기 전후** → 지금 develop과 새 Dockerfile로 각각 빌드한 뒤 `src`의 파일 하나를 바꿔 다시 빌드한다. `docker history`로 새로 생긴 층의 크기와 이미지 크기를 비교한다.
3. **동작** → 새 이미지에서:
   - 가상환경 안 파일 목록이 지금 이미지와 같다(`/opt/venv` 전체 비교).
   - `python -c "import oinkoink_ai.main, oinkoink_ai.worker"`가 된다.
   - `uvicorn oinkoink_ai.main:app`을 띄워 `/health`가 응답한다(DB·S3 없이 뜨는 범위).
   - `python -m oinkoink_ai.worker --help`가 된다.
4. **코드** → `ai/` 코드는 바뀌지 않아 pytest·ruff는 한 번만 돌려 그대로인지 본다.
5. **배포** → 머지 뒤 `deploy-ai` job이 상태 확인(ai-api `/health`, ai-worker 유지)을 통과하는지 본다. 실패하면 스크립트가 이전 이미지로 되돌린다.

## 하지 않을 것

- 백엔드 Dockerfile, 빌드 캐시 자동 정리(가은님께 전달함).
- LibreOffice 층·기본 이미지·uv 버전 변경.

## 열린 질문

- 없음.
