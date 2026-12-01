# S15P31A303-461 — 옛 이름 공개 차수를 모두 바꾼 뒤 판정 엔진 규칙 변환층 지우기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-461
- 브랜치: `refactor/S15P31A303-461-remove-legacy-rule-fields` (`origin/develop` a5d92241에서 땄다)
- 완료 기준:
  - [ ] 옛 이름 공개 차수 0건 확인 결과(조회와 실행 시각)를 결과 문서에 남긴다
  - [ ] 변환층을 지운 뒤 182 정답·엔진 테스트 통과, 평가셋 재실행에서 잘못된 지원 가능 0
  - [ ] 리뷰와 develop Merge

## 왜 필요한가

-414 D1에서 넣은 `judgment/legacy_fields.py`는 -415 전 옛 칸 이름으로 공개된 규칙을 번들을 만들 때 카탈로그 이름으로 바꿔 읽는다. 공개 차수가 모두 카탈로그 이름이면 이 층은 하는 일이 없다. 오히려 새 규칙의 칸 이름이 옛 이름과 겹치면 잘못 바꿀 위험만 남는다. 0건을 확인한 뒤 지운다.

## 티켓 본문과 달라지는 것

티켓 2번은 `UNSUPPORTED|` 접두어 처리(`context.py`·`evaluate.py`·`display.py`)도 지우라고 한다. 하지만 이 접두어는 지금 추출도 쓴다.

- `extract/convert.py`: 카탈로그 밖 칸 이름 앞에 `UNSUPPORTED|`를 붙인다(-415).
- `validate/finalize.py`: 빠뜨린 조항 규칙의 `natural_key`를 `UNSUPPORTED|{조항 id}`로 만든다. `display.py`가 이 키를 보고 주제를 `OTHER_UNSUPPORTED`로 둔다.
- BE `JdbcNoticeQueryRepository`도 이 키 접두를 읽는다.

그래서 **접두어 처리는 그대로 두고**, 「옛 이름 변환이 붙인 것」이라고 적힌 주석만 「카탈로그 밖 칸」으로 고친다. 지우는 것은 변환층과 그 호출, 변환층 테스트다.

## 할 일 — 파일 단위

### 1. 0건 확인(지우기 전에, 읽기 전용)

- 일회용 스크립트(저장소 밖, 결과 문서에 전문을 남긴다)를 만든다.
  - 모든 공고 버전의 현재 공개 차수를 `get_extraction_result(with_sources=False)`로 읽는다. 판정 API가 읽는 범위와 같다.
  - `replace_legacy_rule_fields`가 바꾸는 것이 있는지 본다. 원본과 결과의 `model_dump`를 비교한다.
  - 공고 버전 id, 차수, 공개 시각, 바뀐 칸 이름을 출력한다. 판정 미지원 상품, 스키마 버전이 다른 차수도 따로 센다.
  - 연결은 `read_only = True`로 연다.
- 칸 이름 글자 검색(SQL)은 쓰지 않는다. 세대원 칸 `monthly_income`·`car_value`·`owns_house`처럼 옛 이름과 카탈로그 이름이 같은 칸이 있어 오탐이 난다. 변환 함수를 그대로 돌리면 엔진이 실제로 바꾸는 것만 센다.
- **1건이라도 나오면 여기서 멈추고 알린다.** 지우기는 하지 않고, 해당 공고를 고칠 방법(재추출 또는 공개 차수 복사 후 새 차수)을 따로 정한다.
- 결과(11/19): 129건 중 3건(`NV-QA07-1`·`NV-QA13-1`·`NV-QA17-1`)이 옛 이름이었다. 셋 다 11/16에 서비스에서 내린 QA 공고(`notice.hidden_at`)라 BE가 판정 입력에서 뺀다. 재현님 결정으로 이 3건은 빼고 진행한다(다시 보이게 하면 판정이 틀릴 수 있다).

### 2. 변환층 지우기

- `ai/src/oinkoink_ai/judgment/legacy_fields.py`: 지운다.
- 호출 3곳은 추출 결과를 그대로 쓴다. 캐시와 「한 번만 바꾼다」 주석도 정리한다.
  - `ai/src/oinkoink_ai/judgment/bundle.py`(`NoticeBundle.create`)
  - `ai/src/oinkoink_ai/store/bundle_store.py`
  - `ai/src/oinkoink_ai/api/bundles.py`(샘플 로더)
- 주석·문서를 고친다.
  - `judgment/context.py`·`judgment/classify.py`·`judgment/household.py`: `UNSUPPORTED|` 설명을 「카탈로그 밖 칸(추출 -415)」으로 고친다.
  - `judgment/README.md`: `legacy_fields.py` 줄을 지운다.
  - `api/README.md`: 옛 이름 변환 설명을 지운다.
  - `catalog/README.md`: 「임시 목록 → 카탈로그」 표는 기록으로 두고, 「`legacy_fields.py`가 이 표로 바꿔 읽는다」는 문장만 고친다.
- `ai/src/oinkoink_ai/judgment/engine.py`: `ENGINE_VERSION` 0.8.3 → 0.8.4.
- `backend/src/main/resources/application.yml`: `engine-version` 기본값 0.8.3 → 0.8.4.

### 3. 테스트·샘플

- `ai/tests/judgment/test_legacy_fields.py`: 지운다.
- `ai/tests/extract/test_columns.py`: 변환층을 쓰는 시험(샘플을 바꿔 카탈로그 칸만 남는지 보는 것 등)을 지운다. 바꾼 샘플이 카탈로그 칸만 쓰는지 보는 시험은 남긴다.
- 샘플을 카탈로그 이름으로 바꾼다. 지우기 전에 지금 변환 함수로 한 번 기계적으로 바꿔 쓴다(일회용 스크립트). 조건식 노드만 바꾸고 나머지 JSON 모양·순서는 그대로 둔다.
  - 대상: `ai/tests/fixtures/extraction_samples/*.json`(4개), `ai/tests/fixtures/judgment_cases/*.json`의 규칙 patch(MT-01·MT-02·U4-24 등 옛 이름이 든 파일)
  - 대응 칸이 없는 옛 칸(세대원 `alive`·`parents_divorced` 등)은 지금처럼 `UNSUPPORTED|alive` 그대로 적는다. 엔진이 읽는 값이 지금과 같아, 182 정답(R-M08-05·07·09의 NEEDS_REVIEW 등)이 바뀌지 않는다.
- 샘플을 읽을 때 변환을 거치던 테스트는 `ExtractionResult.model_validate`로 바로 읽는다.
  - `tests/judgment/test_evaluate.py`·`tests/store/test_bundle_store_db.py`·`tests/conftest.py` 등
  - 테스트 안에 옛 이름으로 직접 쓴 규칙(`test_engine.py`·`test_household_scope.py`)은 카탈로그 이름으로 고친다.
- 문서를 고친다.
  - `tests/fixtures/extraction_samples/README.md`: 「옛 이름 그대로 둔다」 절과 칸 목록을 카탈로그 이름으로 고친다.
  - `tests/fixtures/judgment_cases/README.md`: 「엔진이 바꿔 읽는다」 문단을 고친다.

## 검증 — 단계 → 확인 방법

- 0건 확인 → 1번 스크립트 출력(실행 시각, 공고 버전 수, 바뀌는 차수 0)을 결과 문서에 남긴다
- 샘플 변환이 뜻을 바꾸지 않음 → 바꾼 샘플을 그대로 읽은 추출 결과와, 바꾸기 전 샘플을 변환층으로 읽은 결과의 `model_dump`가 같은지 (지우기 전 한 번)
- 182 정답·엔진 → `ai/`에서 `uv run pytest`(정답 케이스 `tests/judgment/test_cases.py` 포함), `uv run ruff check .`, `uv run ruff format --check .`
- BE 버전 → 설정 기본값 한 줄이고 이 값을 읽는 BE 테스트가 없다. AI `ENGINE_VERSION`과 같은 값인지 diff로 확인한다
- 평가셋 재실행 → 현재 공개 차수를 `revision_metrics export --revision current`로 내보낸 뒤 `python -m oinkoink_ai.evaluation --extraction-dir …`를 새 엔진으로 돌린다. 잘못된 지원 가능(FP) 0, 결과가 지우기 전 엔진과 같은지 비교한다

## 하지 않을 것

- `UNSUPPORTED|`·`NO_COLUMN|` 접두어 처리 지우기(지금 추출이 쓴다, 위 절)
- 추출 쪽 LLM 출력 샘플(`tests/fixtures/llm_outputs`)의 칸 이름. 카탈로그 밖 칸을 `UNSUPPORTED|`로 바꾸는 변환(`convert.py`)을 시험하는 입력이라 그대로 둔다
- BE 테스트 데이터의 옛 이름(`sample-notices.sql`, `judgment/api/*.request.json`, `*AssemblerTest`). BE는 판정 엔진을 돌리지 않고, `sample-notices.sql`은 다시 만들려면 테스트 PostgreSQL이 필요하다. 이름이 맞지 않아도 BE 테스트 뜻은 그대로다
- 재추출·공개 차수 바꾸기(0건이 아니면 따로 정한다)

## 열린 질문

- 없음. 0건 확인과 평가셋 내보내기는 SSH로 서버 `oinkoink-ai-api` 컨테이너에서 읽기 전용으로 돌린다.
