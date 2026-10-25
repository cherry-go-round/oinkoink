# 어디살까 — AI

공고를 미리 처리해 판정 규칙을 만드는 서버다. 공고 수집 → 파싱 → 규칙·데이터 추출 → 자동 검증 → 저장까지 맡는다.

- 사용자의 판정 요청은 AI를 거치지 않는다. 판정 엔진은 backend에 있고, AI가 저장한 규칙을 읽어 계산한다.
- 같은 이미지를 두 가지로 띄운다. **ai-api**(FastAPI, 내부망 전용, backend만 호출)와 **ai-worker**(배치, 외부 LLM·Upstage 호출). 지금은 ai-api의 `/health`만 있다.
- 외부 LLM·파서에는 공개 공고문만 보낸다. 사용자 개인정보를 넣지 않는다.

## 요구 버전

| 항목 | 버전 | 비고 |
| --- | --- | --- |
| Python | 3.12 | `.python-version`. uv가 맞는 Python을 찾거나 내려받는다 |
| uv | 0.13.5 | `pyproject.toml`의 `required-version`으로 고정. 다른 버전이면 실행이 멈춘다 |
| FastAPI · Uvicorn | `uv.lock` 기준 | 라이브러리 버전은 `uv.lock`이 고정한다 |
| Ruff | `uv.lock` 기준 | 린터·포매터 |

uv만 PC에 설치하면 된다. 설치 방법은 [uv 공식 문서](https://docs.astral.sh/uv/getting-started/installation/)를 따른다(macOS는 `brew install uv`도 가능). 설치 후 `uv --version`이 0.13.5인지 확인한다.

## 로컬 실행

```bash
cd ai
uv sync                    # 가상환경(.venv) 생성 + 의존성 설치 (dev 포함)
uv run oinkoink-ai-api     # http://127.0.0.1:8000
```

코드를 고치면서 띄울 때는 자동 재시작을 켠다.

```bash
uv run uvicorn oinkoink_ai.main:app --reload
```

서버가 뜨면 상태를 확인한다.

```bash
curl http://localhost:8000/health
# {"status":"UP"}
```

의존성을 추가할 때는 `uv add <패키지>`(dev는 `uv add --dev <패키지>`)를 쓰고, 바뀐 `pyproject.toml`과 `uv.lock`을 함께 커밋한다.

## 검사 명령

| 명령 | 역할 | CI job |
| --- | --- | --- |
| `uv run ruff check .` | 린트 (import 정렬·PEP 8 대소문자 포함) | `ai-lint` |
| `uv run ruff format --check .` | 포맷 확인. 고치려면 `uv run ruff format .` | `ai-lint` |
| `uv run python -m compileall -q src` | 문법 오류 확인 | `ai-build` |
| `uv run pytest` | 테스트 | `ai-test` |

CI는 `uv sync --frozen`으로 설치한다. `uv.lock`이 `pyproject.toml`과 어긋나면 CI가 실패하므로, 의존성을 바꾸면 `uv lock`을 다시 실행한다.

## Docker 이미지

저장소 루트에서 실행한다. Docker Desktop이 켜져 있어야 한다.

```bash
docker build -t oinkoink-ai:local ai
docker run -d --name oinkoink-ai-test -p 8000:8000 oinkoink-ai:local
curl http://localhost:8000/health
docker rm -f oinkoink-ai-test
```

- 빌드 단계(uv 0.13.5)에서 `/opt/venv`에 가상환경을 만들고, 실행 단계(`python:3.12.15-slim-trixie`)에는 그 가상환경만 담는다. 소스·테스트·uv·dev 의존성은 이미지에 없다.
- 전용 사용자 `app`으로 실행한다.
- 기본 명령은 ai-api(`uvicorn oinkoink_ai.main:app`, 포트 8000, worker 2개)다. ai-worker는 같은 이미지에서 compose의 `command`로 바꿔 띄운다.
- `-p 8000:8000`은 확인용이다. 개발 서버에서는 포트를 열지 않고 내부망으로만 접근한다.

## 폴더 구조

```
ai/
├── pyproject.toml · uv.lock · .python-version
├── src/oinkoink_ai/
│   ├── main.py      # ai-api 앱과 /health
│   ├── api/         # ai-api 라우터 (backend가 부르는 내부 트리거)
│   ├── worker/      # ai-worker 배치 진입점 (매일 05:00 등)
│   ├── collect/     # 기관별 공고 수집, 정정 감지 (SYS-01~03)
│   ├── parse/       # Upstage 파싱 → 조항 (SYS-04)
│   ├── extract/     # LLM 규칙·데이터 조항 추출 (SYS-05, NTC-05, PRE-02~04)
│   ├── validate/    # 자동 검증, 사유 코드 (SYS-06)
│   ├── store/       # DB·S3 저장, 의존 역인덱스 (SYS-07, SYS-10 일부)
│   ├── schema/      # LLM 추출 결과 형식 (Pydantic 모델)
│   └── core/        # 설정, 로깅, 공통 예외
└── tests/
```

각 폴더의 README에 "여기에 두는 것 / 두지 않는 것"이 있다. 파이프라인 단계는 U6 공고 데이터 처리 문서(10/23)를 따른다.

## 컨벤션

- 함수 이름: [Python/FastAPI 함수 네이밍](../docs/conventions/ai/function-naming.md)
- 코드 스타일: Ruff 기본 규칙 + `pyproject.toml`의 `[tool.ruff]`. 들여쓰기 4칸·LF는 저장소 루트 `.editorconfig`와 같다.
