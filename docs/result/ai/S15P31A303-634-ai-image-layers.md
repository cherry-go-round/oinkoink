# S15P31A303-634 — AI 이미지 가상환경 층을 의존성·코드로 나누기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-634
- 브랜치: `chore/S15P31A303-634-ai-image-layers`
- 계획서: [S15P31A303-634-ai-image-layers.md](../../plan/ai/S15P31A303-634-ai-image-layers.md)
- 한 줄 요약: 실행 이미지가 가상환경을 의존성 층과 우리 코드 층으로 나눠 받게 했다. 코드 한 줄을 바꾼 다시 빌드에서 새로 생기는 층이 211MB에서 4.13MB로 줄었다. 가상환경 안 파일·소유자·권한은 이전 이미지와 같고, ai-api `/health`·worker CLI가 그대로 돈다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/Dockerfile` | 빌드 단계를 `deps`(의존성)와 `build`(프로젝트 설치)로 나눔. `build`에서 설치가 더한 파일만 `/opt/project`로 모음. 실행 단계는 `COPY --from=deps /opt/venv` 다음 `COPY --from=build /opt/project/ /opt/venv/` |
| `ai/README.md` | 이미지 설명에 층을 나눈 내용 한 줄 |

`.gitlab-ci.yml`·`infra/deploy/`는 바꾸지 않았다. COPY 대상 파일이 같아 `deploy-ai`의 `changes` 목록도 그대로다.

## 3. 코드

- **문제:** 프로젝트 설치(`uv sync --no-editable`)가 `/opt/venv`를 바꾸고 실행 단계가 그 가상환경을 통째로 복사해서, 코드가 바뀔 때마다 의존성까지 든 층(압축 211MB, 풀면 약 280MB)이 새로 생겼다. 11/10 개발 서버 빌드 캐시 77.6GB 중 약 28GB가 이 층이었다.
- **나눈 방법:**
  - `deps` 단계는 지금의 의존성 설치(`--no-install-project`)까지다. 실행 단계는 이 단계의 `/opt/venv`를 받으므로 이 층은 `uv.lock` 등이 바뀔 때만 새로 생긴다.
  - `build` 단계(`FROM deps`)는 설치 전에 `/opt/venv` 파일 목록과 sha256을 남기고, 설치 뒤 다시 재서 **더하거나 바뀐 파일만** 가상환경 안 경로 그대로 `/opt/project`로 복사한다. 실행 단계는 이것을 `/opt/venv/` 위에 얹는다.
- **이름을 정해 두지 않은 이유:** `oinkoink_ai`·`dist-info`·`bin/oinkoink-ai-api`를 경로로 적으면 패키지·스크립트가 늘 때 빠진다. 설치 전후 목록으로 고르면 무엇이 생겨도 따라온다.
- **설치가 파일을 지우면 빌드를 멈춘다.** 의존성 층에 지워졌어야 할 파일이 남기 때문이다(지금은 0개).
- **정렬:** `comm`은 줄 전체 기준으로 정렬된 입력이 필요하다. 처음에 경로 순서로 정렬했더니 바뀌지 않은 `openpyxl` 파일 86개가 섞여 들어왔다(내용은 같아 동작에는 영향 없음). 줄 단위 C 정렬(`LC_ALL=C sort`)로 고쳤다. 로캘은 비교 명령에만 쓰고 `uv sync`에는 적용하지 않는다.

## 4. 검증 결과

로컬 Docker 29.6으로 지금 develop(`37b676ea`)의 Dockerfile과 새 Dockerfile을 빌드해 비교했다.

| 확인 | 결과 |
| --- | --- |
| 이미지 크기 | 이전 1.47GB, 새 1.47GB |
| 가상환경 층 | 이전 `COPY /opt/venv` 211MB 하나 → 새 의존성 207MB + 코드 4.13MB |
| 코드 한 줄 바꾼 다시 빌드(같은 빌드 폴더, `__init__.py`에 주석 한 줄) | 이전: 새 층 211MB(가상환경 전체) + 8kB(`WORKDIR`) → 새: **4.13MB**(코드) + 8kB(`WORKDIR`) |
| 코드 층에 모인 파일 | 289개: `site-packages/oinkoink_ai/`, `oinkoink_ai-0.1.0.dist-info/`, `bin/oinkoink-ai-api`뿐 |
| 이전·새 이미지 `/opt/venv` 비교 | 파일 10,885개로 같음. 소유자·권한·종류 차이 0. 내용이 다른 파일은 빌드마다 새로 생기는 `oinkoink_ai`의 `.pyc` 133개와 `RECORD`·`uv_cache.json`뿐이고 `.py`는 같음 |
| 동작 | `import oinkoink_ai.main, oinkoink_ai.worker`(엔진 0.6.6), `python -m oinkoink_ai.worker --help`, `bin/oinkoink-ai-api`(shebang `/opt/venv/bin/python`), 사용자 `app`(10001), LibreOffice 25.2.3.2, `uvicorn` 기동 후 `/health` → `{"status":"UP"}` |
| `uv run pytest -q`(`ai/`), `uv run ruff check .` | 1914 passed, 54 skipped / 통과(파이썬 코드는 바뀌지 않음) |

- 로컬 시험 이미지(`ai634-*`)는 지웠다.

## 5. 남은 것·위험

- **미충족 완료 기준:** 리뷰·develop 머지.
- **배포에서 볼 것:** 머지 뒤 `deploy-ai`가 새 이미지로 ai-api `/health`와 ai-worker 유지를 확인한다. 실패하면 스크립트가 이전 이미지로 되돌린다.
- **첫 배포는 의존성 층도 새로 만든다.** 단계 이름과 COPY가 바뀌어 첫 빌드 한 번은 207MB 층이 새로 생긴다. 그다음부터 코드만 바뀐 배포는 약 4MB다.
- **빌드 캐시 자동 정리·백엔드 Dockerfile**은 이 티켓 밖이다(가은님께 전달).
