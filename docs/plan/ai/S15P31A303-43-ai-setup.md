# S15P31A303-43 — AI 서버 프로젝트 생성 및 폴더 구조 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-43](https://ssafy.atlassian.net/browse/S15P31A303-43)
- 브랜치: `chore/S15P31A303-43-ai-setup`
- 완료 기준:
  - [ ] AI 서버 프로젝트 생성
  - [ ] 언어·패키지 매니저 버전 고정
  - [ ] 폴더 구조 생성, 폴더마다 README에 "여기에 무엇을 두는가" 작성
  - [ ] 린터·포매터 설정, 네이밍 룰 반영
  - [ ] README에 로컬 실행 방법 정리

크기: 보통. 설정 파일이 여럿 생기고, 이 프로젝트가 생기는 순간 CI의 AI job(`ai-lint`·`ai-build`·`ai-test`)이 자동으로 켜진다. 그래서 CI `.ai` job 수정을 이 티켓에 포함한다(열린 질문 1 결정). 이후 Dockerfile(50)·compose(77)·파이프라인 기능 티켓이 이 구조 위에서 진행된다.

## 왜 필요한가

`ai/`에는 `.gitkeep`만 있다. 확정된 AI 스택(Python 3.12, FastAPI, uv — AI 기술스택 계획 10/16, AI 기능별 기술 설계 10/23)으로 clone 직후 `uv sync` → `uv run` 한 번에 빈 서버가 뜨고 `/health`가 응답하는 상태로 만든다.

AI 서버의 역할은 10/23 결정으로 정해졌다(AI 기능별 기술 설계, U6).

- 사용자 판정 요청은 AI를 거치지 않는다. 판정 엔진은 backend(Java)에 있다.
- AI는 공고를 미리 처리한다: 수집 → 파싱 → 규칙·데이터 추출 → 자동 검증 → 저장.
- 같은 이미지를 ai-api(FastAPI, 내부망)와 ai-worker(배치, 외부 LLM·Upstage 호출)로 나눠 띄운다(50 계획서).

이 티켓은 그 단계에 맞는 빈 폴더와 실행 뼈대까지만 만든다.

CI의 AI job(75)은 AI 프로젝트가 생기기 전에 pip 기준으로 짜인 틀이다. 스택은 처음부터 uv였으므로, 프로젝트를 만들면서 CI를 uv에 맞춘다.

## 할 일 — 파일 단위

생성 방식: `uv init --package`로 만든 구조를 기준으로 직접 정리한다. 기존 `ai/.gitkeep`은 삭제한다.

### 버전 고정

10/24 PyPI 기준 최신 안정 버전을 하한으로 잡고, 실제 값은 `uv.lock`으로 고정한다(설치 시점 최신 안정 버전으로 다시 확인).

- `ai/.python-version`: `3.12` (uv가 이 버전으로 가상환경을 만든다. CI 이미지 `python:3.12-slim`과 같은 minor).
- `ai/pyproject.toml`
  - `requires-python = ">=3.12,<3.13"`.
  - `[tool.uv] required-version`: uv 버전 고정(조회 시점 0.13.5). 팀원 PC·CI·Dockerfile(50)이 같은 uv를 쓰게 한다.
  - 빌드 백엔드 `uv_build`. Dockerfile(50)의 `uv sync --no-editable`이 프로젝트를 설치할 수 있어야 하기 때문이다.
  - 앱 의존성(최소): `fastapi`(0.162.x), `uvicorn[standard]`(0.54.x). httpx·tenacity·pydantic-settings·S3·DB 드라이버는 쓰는 티켓에서 추가한다.
  - dev 의존성(`[dependency-groups] dev`): `pytest`(9.1.x), `httpx2`(2.16.x, FastAPI `TestClient`가 사용), `ruff`(0.17.x). 구현 중 변경: 처음엔 `httpx`로 잡았으나 Starlette 1.9가 `TestClient`에 `httpx` 사용을 deprecated로 경고하고 `httpx2`를 권장해 바꿨다.
  - 진입점 스크립트: ai-api 실행 명령 하나(열린 질문 2의 패키지 이름 기준).
- `ai/uv.lock`: `uv lock`으로 생성, 커밋한다.

### 코드

- `ai/src/<패키지>/__init__.py`
- `ai/src/<패키지>/main.py`: FastAPI 앱 객체 + `GET /health` → `{"status": "UP"}`(backend `/actuator/health`와 같은 표기). 50 계획서의 `uvicorn <모듈>:app` 기본 CMD가 이 경로를 가리킨다.
- `ai/tests/test_health.py`: `TestClient`로 `/health` 200 확인. 테스트가 0개면 pytest가 exit 5로 실패하므로 최소 1개를 둔다.

### 폴더 구조 (README만 두는 폴더 포함)

U6 파이프라인 단계와 1:1로 맞춘다. 각 README에 "두는 것 / 두지 않는 것"과 관련 기능 ID를 적는다. 결정 출처는 U6(10/23 17:54).

| 폴더 | 두는 것 | 두지 않는 것 | 기능 ID |
| --- | --- | --- | --- |
| `api/` | ai-api 라우터: health, backend가 부르는 내부 트리거(재처리 등) | 사용자 요청, 관리자·점검 화면 API(U6 "만들지 않기로"), 평가용 엔드포인트(평가 계획상 backend 엔진 쪽) | — |
| `worker/` | ai-worker 배치 진입점. 매일 05:00, 접수 시작 D-3 이내 공고는 하루 2번. 수집상태가 "완료"가 아닌 공고를 다음 배치에서 다시 시도 | 스케줄러 종류·실행 위치 결정(범위 밖) | SYS-01 주기 |
| `collect/` | 기관별 수집기 플러그인(LH API / SH / GH, "LH 먼저, 기관 추가 가능 설계"), 공급유형 매핑표(22행 + 미분류), 수집시도 기록, 정정 감지(공고명 정규화 + 공고일 + 공고문 해시) | 파일 내용 해석 | SYS-01~03 |
| `parse/` | Upstage 호출, 블록 하나 = 조항 1행(쪽·좌표·섹션경로), 2-up PDF는 PDF 쪽 그대로, HWP→PDF 변환(예외 경로), 파싱 결과 S3 저장(재추출 때 Upstage 재호출 없음) | 조건 해석 | SYS-04 |
| `extract/` | LLM 추출: 규칙·선정방식·세대범위정의(조건 조항), 값참조표·임대조건·서류·일정(데이터 조항), 프롬프트, 스키마·근거없음 실패 시 그 섹션만 1회 재추출. 조항 종류(조건/데이터/안내) 분류를 어느 단계에서 할지는 미정(10/27 추출 단위 결정과 함께) | 사용자 개인정보 | SYS-05, NTC-05, PRE-02~04 |
| `validate/` | 자동 검증(코드만). 사유 6개(스키마·근거없음·조항충돌·참조미해결·미지원·외부의존), 규칙 단위 격리. "컬럼없음"은 판정불가가 아니라 판정방식을 본인확인으로 바꾸는 처리로 구분 | LLM 자기 평가로 통과 처리, 사람 검수 | SYS-06 |
| `store/` | 문서 테이블 + S3, 규칙·근거 저장, 의존 역인덱스 생성, 정정 시 조항 원문 해시 비교(변경 알림용), 이전 버전 무기한 보관 | 재판정 실행(SYS-10·CHG-02·03의 재판정은 backend 엔진) | SYS-07, SYS-10 일부 |
| `schema/` | LLM 추출 결과의 형식과 검증용 Pydantic 모델(규칙·선정방식·세대범위정의·값참조표 등) | DB 테이블 정의·마이그레이션(담당 미정, 열린 질문 6) | SYS-05~06 |
| `core/` | 설정, 로깅, 공통 예외 | 단계별 업무 코드 | — |

`main.py`는 패키지 루트에 둔다. 라우터가 늘면 `api/`로 옮긴다.

### 린터·포매터

- `ai/pyproject.toml`의 `[tool.ruff]`: `target-version = "py312"`, `line-length`(열린 질문 4), lint 규칙 `E`·`F`·`I`(import 정렬)·`N`(PEP 8 대소문자)·`UP`·`B`, `ruff format`을 포매터로 사용. 들여쓰기 4칸·LF는 루트 `.editorconfig`와 일치.

### 네이밍 규칙

FE·BE 네이밍 문서(Notion과 저장소 내용 동일)는 대소문자보다 **동사 + 대상과 반환 계약**을 정하는 문서다. AI 문서도 같은 결로 만든다. 대소문자는 ruff `N`이 강제하고, 동사 규칙은 문서와 리뷰로 지킨다.

- `docs/conventions/ai/function-naming.md` (신규) — "함수 네이밍 컨벤션 — Python / FastAPI". FE·BE와 같은 절 구조:
  1. 기본 형태: `snake_case` + 동사 + 대상(`get_notice`, `list_notices`), 단수·복수, 같은 개념 같은 용어, 모호한 이름 금지, 외부 라이브러리 이름 유지.
  2. 작업별 동사 표: Azure Python SDK 관례(`get_`·`list_`·`create_`·`update_`·`delete_`)를 기준으로 하고 Python 내장 의미(`list.append`, `list.remove`, `set.add`, `dict.get`)를 지킨다.
  3. 조회와 반환 계약: 없을 때 `X | None`인지 예외인지 타입으로 밝힌다. 네트워크·외부 API 오류를 `None`·빈 목록으로 바꾸지 않는다.
  4. 파이프라인 단계 동작: 수집·파싱·추출·검증·저장 단계 동사를 정해 같은 역할에 다른 동사를 섞지 않는다.
  5. FastAPI·Pydantic: 경로 함수, 모델 클래스 `PascalCase`·필드 `snake_case`, 외부 SDK 이름 유지.
  6. 비동기: `async def`로 표현하고 `_async` 접미사를 붙이지 않는다.
  - 참고 및 적용 기준: PEP 8, FastAPI·Pydantic 공식 문서, Google Python Style Guide, Google AIP-190·136, Azure Python 지침. 우선순위는 Python·프레임워크 공식 규칙 → 보조 지침.
- `ai/AGENTS.md`, `ai/CLAUDE.md`: backend·frontend와 같은 형식(적용 범위 + 함수 네이밍 문서 연결). `CLAUDE.md`는 `@AGENTS.md`만.
- `AGENTS.md`(루트): "`ai/`, `infra/`는 … 별도 스택 규칙이 확정되기 전 다른 파트의 네이밍 규칙을 가져오지 않는다"에서 `ai/`를 뺀다(열린 질문 3).
- 같은 내용이 남아 있는 곳도 함께 맞춘다(구현 중 추가): `docs/agents-guide.md`의 지침 배치 표·"`ai/`에는 아직 별도 언어 규칙을 만들 근거가 없다" 문장, 루트 `README.md`의 폴더 구조·"백엔드·프런트엔드 변경 시" 문장.

### CI (결정: 이 티켓에서 uv 기준으로 수정)

- `.gitlab-ci.yml`의 `.ai`:
  - `before_script`: `pip install uv==<고정 버전>` → `cd ai` → `uv sync --frozen`(dev 포함). `UV_PYTHON_DOWNLOADS=never`로 이미지의 Python 3.12만 쓴다.
  - cache: 키를 `ai/uv.lock`으로, 경로를 uv 캐시 디렉터리(`UV_CACHE_DIR`를 프로젝트 안으로)로 바꾼다. 기존 `PIP_CACHE_DIR`는 제거.
  - `ai-lint`: `uv run ruff check .` + `uv run ruff format --check .`(별도 `pip install ruff` 제거).
  - `ai-build`: `uv run python -m compileall -q src`.
  - `ai-test`: `uv run pytest`.
  - `.ai-rules`의 `exists`를 `ai/pyproject.toml`로 정리(`ai/requirements.txt`는 쓰지 않음).
- CI 설정 변경이므로 Git 컨벤션의 예외 규칙대로 CI 담당(이가은) 승인 후 사람이 머지한다. 변경 내용 설명 문서는 별도로 작성해 전달한다.

### 문서

- `ai/README.md`: 요구 환경(uv 설치, Python은 uv가 처리), 설치·실행·검사 명령(`uv sync`, `uv run uvicorn …`, `uv run pytest`, `uv run ruff check`, `uv run ruff format --check`), health 주소, 폴더 구조 표, 네이밍 문서 링크.
- `docs/result/ai/S15P31A303-43-ai-setup.md`: 결과 문서.
- `docs/README.md`: 문서 색인에 AI 파트 지침·네이밍 문서·계획·결과 추가.

## 검증 — 단계 → 확인 방법

전제: 이 PC에 uv가 없다(`uv not found`). 검증 전에 uv를 설치한다(열린 질문 5).

- 설치 → `ai/`에서 `uv sync --frozen` 성공, `.venv` 생성.
- 버전 고정 → `uv run python --version`이 3.12.x. 다른 uv 버전으로 실행하면 `required-version` 오류가 나는지 확인.
- 빈 서버 기동 → `uv run uvicorn <모듈>:app --port 8000` 후 `curl localhost:8000/health`가 `{"status":"UP"}`.
- 테스트 → `uv run pytest` 통과(1개).
- 린터·포매터 → `uv run ruff check .`, `uv run ruff format --check .` 통과. camelCase 함수를 일부러 넣으면 `N802`로 실패하는지 확인 후 되돌림.
- CI와 같은 명령 → `python:3.12-slim` 컨테이너 안에서 수정한 `.ai` job과 같은 순서(`pip install uv==…` → `uv sync --frozen` → lint·build·test)로 실행해 통과 확인. Docker 엔진이 꺼져 있으면 켠 뒤 진행.
- 실제 CI → push 후 `ai-lint`·`ai-build`·`ai-test`가 생성되고 통과. `.gitlab-ci.yml`이 바뀌므로 FE·BE job도 함께 돌며 기존처럼 통과하는지 확인.
- 형식 → `git diff --check`, 생성 파일 LF·UTF-8.

## 하지 않을 것

- Dockerfile·`.dockerignore`: S15P31A303-50(계획서는 `chore/S15P31A303-50-ai-dockerfile` 브랜치에 있음).
- compose의 ai 서비스 주석 해제: S15P31A303-77.
- 파이프라인 기능 코드(수집·파싱·추출·검증·저장), 외부 API 키 설정(GMS·Upstage·S3), DB 연결.
- 규칙 스키마 내용 정의: S15P31A303-59. 이 티켓은 `schema/` 폴더와 README만 만든다.
- 재판정 로직: SYS-10·CHG-02·CHG-03은 U6 담당 범위에 있지만 재판정 실행은 backend 엔진이다.
- ai-worker 실행 방식(스케줄러 종류·실행 위치) 결정.
- 배포 job(`deploy-ai`): S15P31A303-78 범위.
- Notion 네이밍 페이지에 AI 하위 페이지 추가: Drive 사본은 읽기 전용이라 사람이 Notion에서 한다.
- 커밋·push·MR은 각각 허락 후 수행. 머지는 사람이 한다. Jira 상태 변경은 하지 않는다.

## 열린 질문

1. ~~CI `.ai` job을 어떻게 맞출까~~ → 결정: 이 티켓에서 uv 기준으로 수정하고 CI 담당(이가은) 승인 후 머지. 스택은 처음부터 uv였고 CI만 pip 틀로 먼저 만들어져 있었다.
2. ~~패키지 이름~~ → 결정: `oinkoink_ai` (`ai/src/oinkoink_ai/`). backend `com.oinkoink`, 이미지 `oinkoink-ai`와 맞춘다. 50의 CMD는 `oinkoink_ai.main:app`으로 바뀐다.
3. ~~루트 `AGENTS.md` 수정~~ → 결정: 이 티켓에서 "`ai/`, `infra/`는 …" 문장을 한 줄 수정해 `ai/`는 AI 파트 문서를 따르게 한다.
4. ~~ruff `line-length`~~ → 결정: 100.
5. ~~uv 설치 방법~~ → 결정: 이 PC는 `brew install uv`. 팀원 안내는 README에 공식 설치 방법으로 적는다.
6. ~~DB 9테이블 정의·마이그레이션 담당~~ → 결정: 이 티켓에서 정하지 않고 S15P31A303-59·55에서 정한다. `schema/` README에 "DB 정의는 여기 두지 않음"만 적는다.
