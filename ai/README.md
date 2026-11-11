# 어디살까 — AI

공고를 미리 처리해 판정 규칙을 만들고, 그 규칙으로 판정하는 서버다. 공고 수집 → 파싱 → 규칙·데이터 추출 → 자동 검증 → 저장까지 맡고, 판정 API도 여기 둔다(결정 82).

- 사용자의 판정 요청은 앱 → backend(Java) → ai-api 판정 API(내부망)로 온다. 앱은 ai-api에 직접 닿지 않는다.
- 같은 이미지를 두 가지로 띄운다. **ai-api**(FastAPI, 내부망 전용, backend만 호출)와 **ai-worker**(배치, 외부 LLM·Upstage 호출). ai-api에는 `/health`와 판정 API(`/internal/judgments`, -273)가 있다. 판정 API는 개발 DB의 공개 차수로 계산한다(-276). `JUDGMENT_SAMPLE_DIR`를 정하면 샘플 추출 JSON을 읽는다.
- 외부 LLM·파서에는 공개 공고문만 보낸다. 사용자 개인정보를 넣지 않는다.

처음 본다면 아래 셋부터 읽는다.

| 문서 | 내용 |
| --- | --- |
| [파이프라인 한 장 요약](docs/pipeline.md) | 수집부터 판정 API까지 단계·모듈·저장 위치 |
| [서버 운영 절차](docs/operations.md) | 배치·서버 명령·적재·재추출·판정 개방 |
| [결과 문서 색인](docs/result-index.md) | AI 결과 문서를 영역별로 찾기 |

## 요구 버전

| 항목 | 버전 | 비고 |
| --- | --- | --- |
| Python | 3.12 | `.python-version`. uv가 맞는 Python을 찾거나 내려받는다 |
| uv | 0.13.5 | `pyproject.toml`의 `required-version`으로 고정. 다른 버전이면 실행이 멈춘다 |
| FastAPI · Uvicorn · anthropic · httpx2 | `uv.lock` 기준 | 라이브러리 버전은 `uv.lock`이 고정한다 |
| Ruff | `uv.lock` 기준 | 린터·포매터 |

uv만 PC에 설치하면 된다. 설치 방법은 [uv 공식 문서](https://docs.astral.sh/uv/getting-started/installation/)를 따른다(macOS는 `brew install uv`도 가능). 설치 후 `uv --version`이 0.13.5인지 확인한다.

## 로컬 실행

```bash
cd ai
uv sync                    # 가상환경(.venv) 생성 + 의존성 설치 (dev 포함)
uv run oinkoink-ai-api     # http://127.0.0.1:8000
```

키가 없어도 서버와 테스트는 돌아간다. 키가 필요한 기능(파싱·추출·저장)만 어떤 변수가 비었는지 알려 주며 멈춘다.

외부 API 키·접속 정보는 환경 변수로 받는다. 코드는 파일을 읽지 않는다(`core/config.py`). 로컬에서는 `ai/.env`에 값을 두고 uv가 환경 변수로 넣게 한다. `.env`는 Git에 올라가지 않는다.

```bash
cp .env.example .env                      # 값은 팀 채널에서 받는다. 채팅·커밋에 붙이지 않는다
uv run --env-file .env oinkoink-ai-api    # .env가 없으면 uv가 멈춘다. 키 없이 띄울 때는 --env-file을 뺀다
```

개발 서버에서는 인프라가 서버 env 파일을 compose `env_file`로 넣는다. 변수 목록과 컨테이너별 구분은 `.env.example` 머리말에 있다.

DB·BE와 함께 컨테이너로 띄울 때는 저장소 루트의 `compose.yaml`을 쓴다(루트 `.env`, 루트 README "로컬 개발 환경"). 이때 `ai/.env`는 읽지 않는다.

코드를 고치면서 띄울 때는 자동 재시작을 켠다.

```bash
uv run --env-file .env uvicorn oinkoink_ai.main:app --reload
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

## 운영

배치 뒤 품질 지표(544), 일부 묶음만 다시 부르기(500), 서버 명령, 적재 순서는 [서버 운영 절차](docs/operations.md)에 있다.

## Docker 이미지

저장소 루트에서 실행한다. Docker Desktop이 켜져 있어야 한다.

```bash
docker build -t oinkoink-ai:local ai
docker run -d --name oinkoink-ai-test -p 8000:8000 oinkoink-ai:local
curl http://localhost:8000/health
docker rm -f oinkoink-ai-test
```

- 빌드 단계(uv 0.13.5)에서 `/opt/venv`에 가상환경을 만들고, 실행 단계(`python:3.12.15-slim-trixie`)에는 그 가상환경만 담는다. 소스·테스트·uv·dev 의존성은 이미지에 없다.
- 실행 단계는 가상환경을 두 층으로 받는다(634). 의존성 층(약 207MB)은 `uv.lock`이 바뀔 때만, 우리 코드 층(약 4MB)은 코드가 바뀔 때마다 새로 생긴다. 코드 층은 프로젝트 설치가 가상환경에 더한 파일을 설치 전후 목록으로 골라 모은다(`ai/Dockerfile` 2단계).
- 전용 사용자 `app`으로 실행한다.
- 기본 명령은 ai-api(`uvicorn oinkoink_ai.main:app`, 포트 8000, worker 2개)다. ai-worker는 같은 이미지에서 compose의 `command`로 바꿔 띄운다.
- `-p 8000:8000`은 확인용이다. 개발 서버에서는 포트를 열지 않고 내부망으로만 접근한다.

## 폴더 구조

```
ai/
├── pyproject.toml · uv.lock · .python-version
├── docs/            # AI 파트 입구 문서 (파이프라인·운영·결과 문서 색인)
├── eval/            # 상품 평가셋과 추출 개발셋 (README에 판정 개방 기준·기록)
├── schema/          # 추출 결과 JSON Schema
├── src/oinkoink_ai/
│   ├── main.py      # ai-api 앱과 /health
│   ├── api/         # ai-api 라우터 (판정 API·배치 트리거 등 backend가 부르는 내부 API)
│   ├── worker/      # ai-worker 배치 진입점과 서버 명령 (Java 트리거로 시작)
│   ├── collect/     # 기관별 공고 수집, 정정 감지 (SYS-01~03)
│   ├── parse/       # Upstage 파싱 → 조항 (SYS-04)
│   ├── extract/     # LLM 규칙·데이터 조항 추출 (SYS-05, NTC-05, PRE-02~04)
│   ├── validate/    # 자동 검증, 사유 코드, 재추출 문제 모양 (SYS-06)
│   ├── store/       # DB·S3 저장, 의존 역인덱스 (SYS-07, SYS-10 일부)
│   ├── schema/      # LLM 추출 결과 형식 (Pydantic 모델)
│   ├── judgment/    # 판정 엔진과 판정 API 요청·응답 계약 (270~276)
│   ├── evaluation/  # 평가 실행기·추출 개발셋·빈 칸 보고·새 공고 품질 지표 (171·499·493·544)
│   ├── catalog/     # 컬럼 카탈로그 217개: 추출·엔진·BE가 같이 읽는 칼럼 기준 파일 (413)
│   ├── reference/   # 공고 밖 공통 기준값 (도시근로자 월평균소득, 648)
│   ├── geo/         # 단지 위치·주변 시설·정류장 (505·520·522)
│   ├── floor_plan/  # 주택형별 평면도 찾기 (623)
│   └── core/        # 설정, 외부 호출 클라이언트(Upstage·GMS·Claude API), 로깅, 공통 예외
└── tests/           # src 패키지 구조를 따른다 (pytest --import-mode=importlib)
    ├── conftest.py  # extract/·validate/가 함께 쓰는 조항·묶음 fixture(제주 공고문 + Q&A), DB 테스트 연결
    ├── test_health.py
    ├── api/ · worker/ · collect/ · parse/ · extract/ · validate/ · store/ · schema/
    ├── judgment/    # 판정 엔진·정답 케이스
    ├── eval/        # 평가셋 케이스 파일 형식 검사
    ├── evaluation/ · catalog/ · reference/ · geo/ · floor_plan/ · core/
    └── fixtures/    # 테스트·FE·BE·평가가 함께 쓰는 데이터 (대부분 폴더에 README)
```

테스트를 추가할 때는 대상 코드의 패키지 이름과 같은 폴더(`tests/<패키지>/`)에 둔다. 폴더가 달라도 같은 파일 이름을 쓸 수 있다.

각 폴더의 README에 "여기에 두는 것 / 두지 않는 것"이 있다. 파이프라인 단계는 U6 공고 데이터 처리 문서(10/23)를 따른다.

## 컨벤션

- 함수 이름: [Python/FastAPI 함수 네이밍](../docs/conventions/ai/function-naming.md)
- 코드 스타일: Ruff 기본 규칙 + `pyproject.toml`의 `[tool.ruff]`. 들여쓰기 4칸·LF는 저장소 루트 `.editorconfig`와 같다.
