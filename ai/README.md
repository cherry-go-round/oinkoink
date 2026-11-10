# 어디살까 — AI

공고를 미리 처리해 판정 규칙을 만들고, 그 규칙으로 판정하는 서버다. 공고 수집 → 파싱 → 규칙·데이터 추출 → 자동 검증 → 저장까지 맡고, 판정 API도 여기 둔다(결정 82).

- 사용자의 판정 요청은 앱 → backend(Java) → ai-api 판정 API(내부망)로 온다. 앱은 ai-api에 직접 닿지 않는다.
- 같은 이미지를 두 가지로 띄운다. **ai-api**(FastAPI, 내부망 전용, backend만 호출)와 **ai-worker**(배치, 외부 LLM·Upstage 호출). ai-api에는 `/health`와 판정 API(`/internal/judgments`, -273)가 있다. 판정 API는 DB 로더(-276) 전까지 샘플 추출 JSON으로 계산한다.
- 외부 LLM·파서에는 공개 공고문만 보낸다. 사용자 개인정보를 넣지 않는다.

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

## 운영 점검 — 배치 뒤 새 공고 품질 지표

일일 배치가 끝나면 서버에서 그 배치가 저장한 공고의 품질 지표를 본다(S15P31A303-544). DB는 읽기 전용으로 열고 S3 처리 기록(`runs/{공고 버전}/{차수}/report.json`)만 읽는다. 크레딧은 들지 않는다.

```bash
sudo docker exec oinkoink-ai-worker python -m oinkoink_ai.evaluation.notice_quality --batch-job <batch_job_id>
```

- `--batch-job`을 빼면 공개 차수 전체를 싣는다. `--json`은 JSON, `--out <파일>`은 파일로 쓴다.
- 배치 id는 `housing.batch_job`의 최신 행(`slot_key = DAILY:<날짜>`)이다.
- 기준선은 늘 공개 차수 전체의 중앙값이다. 「사람이 볼 공고」에 오른 공고만 원문과 대조한다.
- 지표와 표시 기준은 `evaluation/notice_quality.py` 맨 위 상수와 [결과 문서](../docs/result/ai/S15P31A303-544-new-notice-quality.md)에 있다.

## 운영 — 일부 묶음만 다시 부르기

지시를 고친 뒤 공개 차수에서 문제 모양(`validate/shapes.py`)에 맞는 묶음만 GMS로 다시 부른다(S15P31A303-500). 나머지 묶음은 그 차수를 만든 처리 기록(`runs/{공고 버전}/{차수}/llm/`)을 재생한다. 서버 ai-worker 컨테이너에서 돈다.

```bash
# 1. 계획: 대상 공고·묶음·처리 기록 유무·예상 크레딧(읽기만)
sudo docker exec oinkoink-ai-worker python -m oinkoink_ai.worker reextract-plan > plan.json
# 2. 점검: GMS 없이 전부 재생해 공개 차수와 같은지(0크레딧)
sudo docker exec -i oinkoink-ai-worker python -m oinkoink_ai.worker reextract --plan - < plan.json
# 3. 실행: 계획한 묶음만 GMS로 부르고 새 차수를 저장·공개(예상 크레딧을 확인받은 뒤)
sudo docker exec -i oinkoink-ai-worker python -m oinkoink_ai.worker reextract --plan - --apply < plan.json
```

- 처리 기록이 없는 공고는 계획에 「기록 없음」으로 나오고 실행하지 않는다. 손으로 적재한 차수는 `reextract-backfill <공고 버전> --records <로컬 처리 기록 폴더> [--apply]`로 기록을 채운다. 재생 결과가 공개 차수와 같을 때만 올린다.
- 그 차수 뒤에 코드가 새로 만든 묶음(예: 497 LEASE)은 기록이 없다. 점검은 빈 출력으로 두고 이름을 남기며, 실행은 GMS로 부른다.
- 실행은 처리 기록·보고를 `runs/{공고 버전}/{새 차수}/`에 남겨, 다음에도 그 차수를 다시 쓸 수 있다. 판정 개방 값은 건드리지 않는다.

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
├── src/oinkoink_ai/
│   ├── main.py      # ai-api 앱과 /health
│   ├── api/         # ai-api 라우터 (판정 API·배치 트리거 등 backend가 부르는 내부 API)
│   ├── worker/      # ai-worker 배치 진입점 (Java 트리거로 시작)
│   ├── collect/     # 기관별 공고 수집, 정정 감지 (SYS-01~03)
│   ├── parse/       # Upstage 파싱 → 조항 (SYS-04)
│   ├── extract/     # LLM 규칙·데이터 조항 추출 (SYS-05, NTC-05, PRE-02~04)
│   ├── validate/    # 자동 검증, 사유 코드 (SYS-06)
│   ├── store/       # DB·S3 저장, 의존 역인덱스 (SYS-07, SYS-10 일부)
│   ├── schema/      # LLM 추출 결과 형식 (Pydantic 모델)
│   ├── judgment/    # 판정 API 요청·응답 계약 (183)
│   ├── catalog/     # 컬럼 카탈로그 200개: 추출·엔진·BE가 같이 읽는 칼럼 기준 파일 (413)
│   └── core/        # 설정, 외부 호출 클라이언트(Upstage·GMS), 로깅, 공통 예외
└── tests/           # src 패키지 구조를 따른다 (pytest --import-mode=importlib)
    ├── conftest.py  # extract/·validate/가 함께 쓰는 조항·묶음 fixture(제주 공고문 + Q&A)
    ├── test_health.py
    ├── core/        # 설정·재시도·로그 가림
    ├── parse/       # 파싱 후처리 단계별·제주 청년매입 공고 전체
    ├── extract/     # 묶기·LLM 출력 변환·재추출(가짜 LLM), 제주 실제 GMS 출력 다시 돌리기
    ├── validate/    # 숫자·날짜 대조, 재추출 대상 검사, 최종 처리, 제주 실제 출력에 검증 켜고 다시 돌리기
    ├── store/       # S3 저장 (botocore Stubber, 실제 S3 호출 없음)
    ├── schema/      # 스키마 모델·JSON Schema·추출 샘플
    ├── judgment/    # 판정 정답 케이스
    ├── catalog/     # 카탈로그 개수·B1 저장 위치·참조 검사·BE 복사본
    └── fixtures/    # 테스트·FE·BE·평가가 함께 쓰는 데이터 (폴더마다 README)
```

테스트를 추가할 때는 대상 코드의 패키지 이름과 같은 폴더(`tests/<패키지>/`)에 둔다. 폴더가 달라도 같은 파일 이름을 쓸 수 있다.

각 폴더의 README에 "여기에 두는 것 / 두지 않는 것"이 있다. 파이프라인 단계는 U6 공고 데이터 처리 문서(10/23)를 따른다.

## 컨벤션

- 함수 이름: [Python/FastAPI 함수 네이밍](../docs/conventions/ai/function-naming.md)
- 코드 스타일: Ruff 기본 규칙 + `pyproject.toml`의 `[tool.ruff]`. 들여쓰기 4칸·LF는 저장소 루트 `.editorconfig`와 같다.
