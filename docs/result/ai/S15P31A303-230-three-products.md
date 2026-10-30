# S15P31A303-230 — 상품 3개 공고 추출 (임대조건·일정·선정방식 포함)

## 1. 머리말

- 티켓: [S15P31A303-230](https://ssafy.atlassian.net/browse/S15P31A303-230)
- 브랜치: `feat/S15P31A303-230-three-products` (develop `8ba365b` 위, 229·268·287·288 머지 뒤)
- 계획서: [S15P31A303-230-three-products.md](../../plan/ai/S15P31A303-230-three-products.md)
- 한 줄 요약:
  - 자격 규칙 외에 **모집단위·공급 배정·임대조건·일정**(데이터 묶음)과 **선정방식**(공고당 1회)을 뽑는다.
  - 청년매입(제주)·행복주택(SH)·청년 전세임대(LH) 3건을 실제 Upstage·GMS로 돌려 로컬 DB 저장까지 확인했다.
  - GMS는 실제 **40,098크레딧**을 썼다(Sonnet 3건 39,355 + Haiku 시험 743). SH 한 건이 약 3만이라 비용 구조를 재고 Haiku를 시험했다. 결정은 Sonnet 그대로다.
  - 개발 서버 S3·DB 적재와 BE 공유는 아직이다(5절).

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/llm_models.py` | 데이터 출력 `LLMDataExtraction`(모집단위·공급 배정·임대조건·일정), 선정방식 출력 `LLMSelectionExtraction`(`detail_json`), 선정 단계 임시 목록 `SELECTION_STEPS`, 코드값 목록 2개 |
| `ai/src/oinkoink_ai/extract/prompts.py` | 지시 `230-v1`. 데이터·선정방식 지시를 새로 썼다. 조건 지시는 선정 순서·데이터 문장을 unextracted로 두게 했다 |
| `ai/src/oinkoink_ai/extract/convert_data.py` (새 파일) | 데이터 출력 → `RecruitUnit`·`SupplyAllocation`·`RentCondition`·`ScheduleItem` |
| `ai/src/oinkoink_ai/extract/convert.py` | `convert_selection_extraction`, 경로 자리표시 `PENDING_TRACK_ID`, 가점 항목 이름(단계 글자·순위 괄호 떼기) |
| `ai/src/oinkoink_ai/extract/rules.py` | 재시도·재추출 고리를 세 출력이 함께 쓴다. `extract_data_objects`·`extract_selection_methods`, Haiku 추정 요율 1 → 4 |
| `ai/src/oinkoink_ai/extract/bundles.py` | 데이터 묶음은 일정·임대조건·공급 절만(서류 절은 286), 일정 줄이 있는 안내 묶음 올리기, 8천 자 넘는 데이터 묶음 나누기, 선정방식 묶음 `SELECTION` |
| `ai/src/oinkoink_ai/extract/notice_prep.py` | P2c 계층 찾기: 계층 이름 전체, "계층" 없는 번호 제목("4-5 고령자") |
| `ai/src/oinkoink_ai/validate/checks.py`·`numbers.py` | 데이터 검사 `create_data_validator`(금액·호수·월일 원문 대조), "백만원" 단위, 연도 없는 월·일 |
| `ai/src/oinkoink_ai/validate/notice_data.py` (새 파일) | P6b 데이터 객체·선정방식(아래 3절) |
| `ai/src/oinkoink_ai/validate/notice_finish.py` | 경로 표기로 못 맞춘 규칙은 묶음 제목을 함께 보고 맞춤 |
| `ai/src/oinkoink_ai/worker/pipeline.py` | 묶음 종류별 추출 호출, 결과에 데이터 객체·선정방식, 쪽수 비례 상한, 미뤄진 실행의 크레딧 기록, 처리 기록에 데이터·선정방식 묶음 |
| `ai/src/oinkoink_ai/worker/llm_cache.py` (새 파일) | `CachedLLM`(같은 요청 다시 쓰기), `RecordedLLM`(처리 기록 재생) |
| `ai/src/oinkoink_ai/worker/__main__.py` | run-local `--s3`·`--credit-limit`·`--replay` |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `GMS_NOTICE_CREDIT_LIMIT` → `GMS_NOTICE_CREDIT_BASE`(2,000)·`GMS_NOTICE_CREDIT_PER_PAGE`(500) |
| 테스트 | 새 파일 `tests/extract/test_data_extract.py`·`tests/validate/test_notice_data.py`·`tests/worker/test_llm_cache.py`. 고친 파일 `test_convert.py`·`test_bundles.py`·`test_notice_prep.py`·`test_notice_finish.py`·`test_numbers.py`·`test_pipeline.py`·`test_jeju_extraction.py`·`test_jeju_validation.py` |
| `ai/tests/fixtures/llm_outputs/` | 제주 데이터 묶음 B02·B03·B08과 선정방식의 실제 GMS 출력(230-v1) |
| README | `extract/`·`validate/`·`worker/`·`tests/fixtures/llm_outputs/` |

## 3. 코드

### 묶음 종류별 추출

| 묶음 | 함수 | 출력 | 결과 |
| --- | --- | --- | --- |
| 조건 | `extract_rules` | `LLMExtraction`(229와 같음) | 규칙·세대범위·값참조표 |
| 데이터: 일정·임대조건·공급 절, 일정 줄이 있는 안내 절 | `extract_data_objects` | `LLMDataExtraction` | 모집단위·공급 배정·임대조건·일정 |
| 선정방식(공고당 1개) | `extract_selection_methods` | `LLMSelectionExtraction` | 경로별 선정방식 |

- **GMS 출력 형식 크기 제한:** 처음에는 선정방식을 조건 출력에 더했지만 GMS가 400 "compiled grammar is too large"로 거절했다. 짧은 입력으로 확인해 보니 조건·데이터 형식 모두 칸을 하나만 더해도 거절됐다(기본값 있는 칸 포함, 거절은 무과금). 그래서 선정방식은 따로 부른다.
  - 묶음은 조건 묶음에서 선정 문형·선정 제목("순위"·"선정기준"·"경합" 등) 조항만 모은다(최대 3만 자, 넘치면 로그).
  - 단계 밖의 칸(동점 처리·우선공급 비율·예비자 유지기간 등)은 JSON 문자열 하나로 받는다.
- **데이터 묶음 고르기:** 서류 절은 286으로 넘긴다. 일정표 절이 없는 공고(전세임대)도 "■ 신청기간 : …" 같은 줄이 있는 안내 절을 데이터로 올린다.
- **데이터 묶음 나누기:** 8천 자를 넘는 데이터 묶음은 조항 경계에서 나눈다. SH 임대 대상 표는 2만 자를 B08-1~6으로 나눴다.
- **데이터 지시:** 금액은 원 단위, 연도 없는 날짜는 공고일 연도로 쓰게 한다(입력 끝에 공고일을 붙인다). 전세 지원(SUPPORT_LIMIT)의 deposit은 본인부담금이고 지원한도액은 메모에 적게 한다.

### 변환·검증

- **변환(`convert_data.py`):**
  - 금액·호수는 정수로 바꾸고, 시세 비율이 %로 오면 소수로 바꾼다.
  - 시각에 시간대가 없으면 +09:00을 붙인다.
  - 경로가 필수인 공급 배정은 `PENDING_TRACK_ID`를 넣는다. 모집단위 참조는 묶음 안 임시 id다.
- **검증(`create_data_validator`):**
  - 임대조건 금액·공급 호수가 근거 원문 숫자에 있는지, 일정의 월·일이 원문에 있는지 본다. 연도는 원문에 없는 일이 많아 보지 않는다.
  - 실패하면 1회 재추출하고, 그래도 남으면 그 객체를 버리고 `failures`로 처리 기록에 남긴다. 이 객체들에는 `validation_status` 칸이 없다.

### P6b 데이터 객체·선정방식 (`validate/notice_data.py`)

- **모집단위:** 묶음끼리 같은 natural_key(이름|시·군·구)는 하나로 합친다. 종류는 공급 틀(호별 → 주택군, 단지 → 단지, 물색 → 지역)이고 모집 구분은 P2c의 "전체"다. 하나도 못 뽑으면 P2c의 "전체"를 쓴다.
- **경로:** `match_track`으로 맞춘다.
  - 공급 배정은 공통 표기면 경로마다 한 행을 두고 같은 `allocation_group_id`로 묶는다(3.2 P33). 못 맞추면 버린다.
  - 임대조건·일정은 못 맞추면 공통으로 둔다.
- **같은 natural_key:** 값이 부딪히지 않으면 칸을 채워 합친다. 전세임대는 금리 절과 임대기간 절이 같은 임대조건을 나눠 싣는다. 부딪히면 내용 해시를 붙인다.
- **같은 일정이 둘:** 공고 첫머리 일정 그림과 일정 표가 함께 실으면 표 행 → 시각 있음 순으로 하나만 쓴다. 제주는 그림 쪽이 예비자 순번 발표 12.14를 11.02로 잘못 읽었다.
- **④ 선정방식:** 경로마다 1행이다. 공통 표기는 모든 경로에 준다. 단계는 원문 순서로 합치고, 칸 값이 다르면 앞의 것을 쓰고 처리 기록에 남긴다.

### P2c·경로 맞추기 고침(229 코드)

- SH 행복주택에서 경로를 10개 중 6개만 찾았다.
  - "(예비)신혼부부 · 한부모가족 계층"을 한부모로 읽었다.
  - "4-5 고령자"·"4-6 주거급여수급자"는 제목에 "계층"이 없어 놓쳤다.
- 계층 이름은 "계층" 앞 제목 전체로 잡는다. 번호 제목에 대상 낱말·"수급자"가 있고 "자격"·"공급"이 없으면 계층으로 본다.
- 규칙의 경로 표기만으로 못 맞추면 그 규칙이 나온 묶음 제목을 함께 보고 다시 맞춘다("고령자" + "4-5 고령자 > ○ 우선공급").

### run-local·비용

- **`CachedLLM`:** 같은 요청(모델·지시·입력·출력 형식)이면 GMS를 다시 부르지 않는다(0크레딧).
- **`RecordedLLM`(`--replay DIR`):** 처리 기록의 출력을 묶음 id로 재생한다. 경로 목록이 바뀌면 입력이 달라 캐시를 못 쓰는데, SH를 다시 과금하지 않으려고 넣었다. `--live SELECTION`처럼 지정한 묶음만 실제 GMS를 부른다. 기록이 없는 다른 묶음은 멈춘다.
- **`--s3`:** 원본·파싱·처리 기록을 실제 S3에 쓴다(개발 서버 DB 적재용). `--credit-limit`은 이번 실행의 공고당 상한이다.
- **공고당 상한:** `2,000 + 500 × 쪽수`다. 쪽당 실측은 제주 약 200, 전세임대 약 550, SH 약 480이다. 미뤄진 실행도 쓴 크레딧을 결과에 남긴다(전에는 0으로 남았다).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest` | 451 passed, 29 skipped(DB 테스트) |
| `TEST_DATABASE_URL=… uv run pytest -m db` (로컬 postgres:18.6) | 29 passed. 파이프라인 재생 결과의 임대조건 2·일정·공급 배정 1행 저장, 선정방식 되읽기 |
| `uv run ruff check .`·`uv run ruff format --check .` | 통과 |
| `uv run python -m compileall -q src`·`uv run python -m oinkoink_ai.schema.export` | 통과, JSON Schema 변화 없음 |
| CI와 같은 Docker 검사(작업 트리 → `python:3.12-slim`, uv 0.13.5, `uv sync --frozen`) | ruff·format·compileall·pytest 451 passed |
| 실제 실행: `run-local`(Upstage·GMS, 로컬 저장소) | 아래 표 |

**실제 실행 결과**(결과 파일은 `shim/2026-10-30/230-run/`, Git 밖)

| 공고 | 쪽 | GMS 추정 | 규칙(UNRESOLVED) | 모집단위 | 공급 배정 | 임대조건 | 일정 | 선정방식 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 제주 청년매입 | 29 + Q&A | 5,869 | 26 (0) | 1 제주시 | 1 (23호) | 2 (1순위 100만원·시세 40%, 2·3순위 200만원·50%) | 7 | 순위 → 배점 → 추첨, 예비자 60일 |
| LH 청년 전세임대 | 11 + Q&A | 6,078 | 6 (0) | 1 전체 | 0 | 1 (본인부담 100만원, 금리·임대기간 메모) | 1 (신청기간) | 자격 → 순위 |
| SH 행복주택 | 64 | 30,925 + 선정방식 다시 부름 648·883 | 98 (28) | 32 단지 | 532 (주택형 53 × 경로 10) | 56 | 7 | 경로 10개 모두(대학생·청년 일반: 순위 → 추첨, 우선: 우선 → 순위 → 배점 → 추첨 등) |

- **GMS 실제 사용량:** 74,627 → 113,982(Sonnet 3건 + 출력 형식 확인), → 114,725(Haiku 시험)로 합계 **40,098**이다. 그 뒤 SH 선정방식만 다시 부른 1회가 → 115,133(실제 408), 2회가 → 115,721(실제 588, 추정 883)이다. 230 전체는 **41,094**다. Sonnet 추정 대비 실제는 약 0.9배다. Upstage는 SH 64쪽 + 전세임대 11쪽 + Q&A를 새로 파싱했다(제주는 229 응답 재사용). Upstage 사용량은 다시 재지 않았다.
- **SH 실행 순서:** 공고당 상한 2.5만에 걸려 한 번 미뤄졌고(25묶음), 상한을 올려 나머지 10묶음을 돌렸다(캐시로 앞 25묶음은 0). 그다음 P2c를 고치고 처리 기록을 재생해 다시 계산했다(0크레딧).
- **SH UNRESOLVED 28개:**
  - 참조 미해결 18개
  - 경로 못 맞춤 9개: "고령자 경쟁 시 선정기준" 7개는 일반·우선이 정말 모호하고, 자동차기준 2개
  - UNSUPPORTED 1개
- **SH 선정방식 다시 부르기:** 재생한 출력은 P2c를 고치기 전(경로 6개일 때) 받은 것이라 선정방식이 4개 경로뿐이었다. SH 전체(약 3만)를 다시 돌리지 않고, 선정방식 묶음만 `--live SELECTION`으로 새로 불렀다.
  - 1회(추정 648, 실제 408): 6개 경로까지 채워졌다. 선정방식 묶음 상한 1.2만 자에 고령자 중간·주거급여가 잘렸다.
  - 상한을 3만 자로 올리고(넘치면 로그) 2회(추정 883, 실제 588)째에 10개 경로가 모두 채워졌다. SH 선정방식 묶음은 1.74만 자다.
- **222 샘플과 비교:**
  - 제주: 임대조건·일정·공급 호수가 샘플과 같다.
  - 전세임대: 샘플의 지역 모집단위 3개(수도권·광역시·기타 도)와 공고일·선정 안내 일정이 빠졌다. LLM은 지원한도 표만으로 임대조건을 만들 수 없다고 봤다.
  - SH: 샘플이 단지 2곳만 담아 전체 비교는 하지 않았다.
- **Haiku 시험:** 제주 전체를 Haiku로 돌렸다(743, 요율은 Sonnet의 약 1/10).
  - 조건 묶음 B04·B07은 출력이 16,000토큰에서 두 번 잘려 실패했다.
  - 데이터·선정방식은 거의 같았다(모집단위·공급 배정만 빠짐).
  - 결정은 Sonnet 그대로다. 자세한 내용은 `shim/2026-10-30/model-test/README.md`에 있다.
- **생략·실행 불가 항목과 이유:** 개발 서버 S3·DB 적재는 하지 않았다(5절). Upstage 사용량은 재지 않았다.
- **최신 기준 브랜치 반영 여부:** 커밋 뒤 develop `8ba365b`(287 컨테이너 uid, 288 DB 백업 포함)로 rebase했다. 충돌은 없었다. rebase 뒤 pytest 451 passed, DB 테스트 29 passed, ruff·format 통과를 다시 확인했다.

## 5. 남은 것·위험

- **미충족 완료 기준:**
  - [ ] "행복주택 1건·청년 전세임대 1건도 DB에 들어간다": 로컬 DB 저장 테스트까지 했다. 개발 서버 DB에는 아직 넣지 않았다. 방법은 `run-local --s3 --save-db`(접속 정보는 재현이 EC2에서 받음)이고, 실제 S3·서버 DB 쓰기 직전에 확인을 받는다.
  - [x] "자격 규칙 외에 임대조건·일정·선정방식이 추출된다": 3건 모두 나왔다(위 표).
  - [ ] "제주 청년매입 1건의 조항·규칙·근거가 개발 서버 DB에 있다": 위와 함께 넣는다.
  - [ ] "BE에 데이터 위치 공유": 적재 뒤.
  - [ ] "리뷰와 대상 브랜치 Merge": MR 전.
- **비용:**
  - SH 한 건이 약 3만이다. 경로 10개, 조건 호출 25번(호출당 고정 약 350), 계층 묶음마다 공통 기준 절이 반복으로 붙는다.
  - 규칙 0개 묶음(금지 문형으로 올라온 별표·절차·서류 안내)에 약 4,200을 썼다.
  - 줄이는 방법 후보(데이터·선정방식 Haiku, 공고 사이 같은 본문 재사용, 별표·절차 절 빼기)는 `shim/2026-10-30/model-test/README.md`에 있다.
  - Opus 5.5·GPT 6.1 sol 비교는 230 뒤에 한다.
- **SH 공급 배정:** 표가 주택형별 합계라 공통 물량으로 보고 경로 10개에 같은 묶음으로 복사했다(532행). 실제로 계층별 물량이 따로 있는 주택형이면 틀린다.
- **선정 단계 코드:** 임시 목록이다. FE·BE와 논의해 4.2에 확정한다.
- **SH 처리 결과 재생:** SH의 조건·데이터 묶음 결과는 P2c를 고치기 전에 받은 GMS 출력이다. 경로 표기는 묶음 제목으로 맞췄지만, "고령자 경쟁 시 선정기준" 규칙 7개는 일반·우선이 모호해 UNRESOLVED로 남는다. 새로 돌리면 풀릴 수 있지만 약 3만이 든다.
- **배치 흐름 티켓(새로 만들 것):**
  - ai-api `POST /internal/batches`, 수집 → 공고별 `run_notice`, 스레드 2~4개
  - 쪽수 비례 상한과 배치·월 상한
  - 공고 사이 같은 본문 재사용
  - 처리 대상 상품 한정
- **전달 상태:** 커밋 전. 실행 결과·처리 기록·캐시는 `shim/2026-10-30/230-run/`(Git 밖)에 있다.
