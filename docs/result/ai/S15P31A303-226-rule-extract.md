# S15P31A303-226 — 규칙 추출 모듈 구현 (Sonnet 구조화 출력)

## 1. 머리말

- 티켓: [S15P31A303-226](https://ssafy.atlassian.net/browse/S15P31A303-226)
- 브랜치: `feat/S15P31A303-226-rule-extract`
- 계획서: [S15P31A303-226-rule-extract.md](../../plan/ai/S15P31A303-226-rule-extract.md)
- 한 줄 요약: PoC 154(`poc_bundle.py`·`poc_extract.py`·`poc_schema.py`)를 `ai/src/oinkoink_ai/extract/`로 옮겼다. 225 조항 → 묶음(분류·참조) → GMS Sonnet 5.5 구조화 출력 → 스키마 `Rule`·`LookupTable`·`HouseholdScope` → 실패하면 그 묶음만 1회 재추출. 제주 청년매입 자격 절 3묶음을 실제로 뽑아 모든 객체가 스키마 모델을 통과했고, 그 출력은 fixture로 넣었다.

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/` (새 파일 7개) | `__init__.py`, `bundles.py`(P3 ①②·P4), `llm_models.py`, `prompts.py`, `columns.py`, `convert.py`, `rules.py`(P5·재추출) |
| `ai/src/oinkoink_ai/extract/README.md` | 진입점·파일 표·미룬 것 |
| `ai/src/oinkoink_ai/parse/sections.py` | `find_title_level(title)` 추가(묶음 경계를 제목 글로 정할 때 씀). 기존 동작은 그대로 |
| `ai/pyproject.toml` | ruff `per-file-ignores`: `extract/prompts.py`만 E501 제외(지시문 한 줄 = 지시 하나) |
| `ai/README.md` | 테스트 트리에 `extract/` |
| `ai/tests/extract/` (새 파일 5개) | `conftest.py`, `test_bundles.py`(10), `test_convert.py`(8), `test_rules.py`(11), `test_jeju_extraction.py`(5) |
| `ai/tests/fixtures/upstage_responses/jeju-youth-purchase-qna.json` (새 파일, 158KB) + README 행 | 제주 Q&A HWPX의 PoC Upstage 응답(10/27, 요소 109개, 한 줄에 하나) |
| `ai/tests/fixtures/llm_outputs/` (새 폴더) | 실제 GMS 출력 3개(B04·B06·B07, 시도별 응답 그대로) + README |
| `docs/plan/ai/…`, `docs/result/ai/…` | 계획서·이 문서 |

## 3. 코드

- **묶기**(`bundles.py`, `build_bundles(notice, related)`): 입력은 225 `ParseResult`의 조항·처리용 칸(`SourceDocument`)이다. 공고문 + 같은 공고 버전의 Q&A·별표 문서를 받는다.
  - 단위: 제목 경로를 기호 2단계(○·■)까지 자른 키가 같은 블록끼리 묶는다. 5쪽을 넘으면 쪼갠다. 300자 미만 조각은 같은 상위 제목 아래의 바로 뒤 묶음 앞에 붙인다. 제주에서는 "2 입주자격…" 제목과 "■ 입주자격"(본문 블록 300자 미만)이 "■ 입주순위"에 합쳐졌다.
  - 분류: 225 `classify_clause_kind`(제목 낱말)를 묶음 단위로 쓴다. 안내로 나뉜 묶음은 금지 문형("신청할 수 없·불가·부적격·당첨 취소·제외·중복")이 있으면 조건으로 올린다(`kind_basis = PROHIBITION`). `relabel_clause_kinds`로 본문 조항(하위 항목·표 행 포함)의 clause_kind를 덮어쓴다.
  - 참조(조건 묶음만):
    - 공통 기준 절: 묶음 글에 월평균소득·자산·배점 말이 나오면 붙인다. 제목은 기호·공백을 지우고 맞춘다("■ 소득 · 자산 기준" → "소득자산기준").
    - 용어 정의, 같은 쪽 각주: 묶음이 걸친 쪽에서 아래 20%에 있는 `*`·※ 블록.
    - 명시 참조: 별표·붙임 n은 공고문 제목 → APPENDIX 문서 앞부분 순서로 찾는다. Q&A Ⅰ-1은 Q&A 문서의 장·질문 번호로, ○쪽은 인쇄 쪽으로, "공고문(절 이름) 참고"는 제목으로 찾는다.
    - 명시 참조는 본문과 **위에서 붙인 조항까지 한 단계** 따라간다. 제주의 "부모 범위는 Q&A Ⅰ-1 참조"는 소득·자산 기준 절의 각주(0032)에 있어서, 이렇게 해야 입주순위 묶음에 Q&A가 붙는다.
    - 데이터·안내 묶음에는 명시 참조만 붙인다. 못 찾은 참조는 `UnresolvedRef(kind, target, reason, from_clause_id)`.
  - 공통 기준 절은 다른 조건 묶음의 참조로 들어가면 `skip_reason`을 단다. 데이터 묶음(230)·안내 묶음도 `skip_reason`이 있다. 226 추출 대상은 `is_extract_target`인 묶음이다.
  - 렌더링: 조항마다 `[id · 쪽]`. 표는 표 id 아래에 **행 id와 행 글**(225의 "머리글: 값")을 적는다. PoC는 표 전체를 한 덩어리로 넣었다. 행 단위로 바꿔 규칙 근거를 표 행으로 가리키게 했다(EVD-02 형광펜). 재분할 항목은 블록 아래에 항목 id로 적는다.
- **구조화 출력 모델**(`llm_models.py`): 조건식·기준일은 JSON 문자열, 빈 칸은 "", 임시 키 R1·LT1·HS1. 코드값 칸(stage·effect_kind 등 12개)도 **문자열**이다. enum으로 넣었더니 GMS가 `The compiled grammar is too large`(HTTP 400)로 거절했다. 허용 값은 `CODE_FIELDS`를 지시문에 넣고(코드와 함께 바뀜), 틀린 값은 변환에서 SCHEMA_INVALID가 된다.
- **지시문**(`prompts.py`, `PROMPT_VERSION = "226-v1"`): PoC v2 지시를 대문자 코드로 옮겼다. 161·164 교훈(대상을 정하는 각주는 그 세대범위를 쓰는 모든 규칙 근거에, RESERVE_HOLD는 별도 제한)을 넣었다. 통합 요구사항 명세서에서 가져온 것: 사실 날짜 + `date_diff`와 기준일(공고일·신청일), 신청자 유형은 컬럼이 아님, 충돌하면 둘 다 + `conflict_group`, 순위·배점이 없으면 만들지 않음, 감점은 SUBTRACT_POINTS, SELF_CHECK와 UNSUPPORTED 구분, 중복신청 제한과 데이터는 unextracted("(230)").
- **컬럼 후보**(`columns.py`): 222 샘플 README의 임시 컬럼 + PoC 목록. 사실값만 둔다. U1 확정 때 이 파일만 바꾼다.
- **변환**(`convert.py`, `convert_extraction`):
  - 임시 키를 `R-{해시 8자}-{묶음 id}-{nn}`(LT·HS도 같다)로 바꾼다. 조건식 안의 scope·lookup 키도 바꾼다.
  - 조건식은 `schema.expr`로 검사한다. 목록에 없는 컬럼·파생값·키는 SCHEMA_INVALID, 입력에 없는 근거 id는 NO_EVIDENCE다(없는 id는 빼고 남은 근거로 만든다).
  - 모델을 만들 수 없는 객체(조건식이 깨졌거나 맞는 근거가 하나도 없음)는 빠지고 실패 목록에만 남는다. 값참조표 원본 id로 행 id를 주면 표 id로 고친다.
  - `apply_validation_statuses`: 실패가 걸린 규칙은 UNRESOLVED + 사유를 단다. 미해결 참조가 나온 조항을 규칙 근거나 그 규칙이 쓰는 세대범위의 근거에 쓴 규칙은 REF_UNRESOLVED다(161). 나머지는 PASSED.
  - natural_key는 임시로 `경로 표기|적용단위|stage|topic_code`다(경로 id가 생기면 P6b에서 다시 만든다).
- **추출·재추출**(`rules.py`, `extract_rules(bundle, *, llm, model, notice_version_id, validate=None)`):
  - `messages.parse`(effort medium, max_tokens 16000) → 변환 → `validate` 콜백 → 실패가 있으면 실패 이유("R1 NO_EVIDENCE: …")를 붙여 **그 묶음만 1회** 다시 부른다. 3회째는 없다.
  - 재추출이 출력을 못 내면 1차 결과를 쓴다. 둘 다 없으면 `is_output_missing`. 거절·max_tokens·출력 형식 불통과는 묶음 전체 SCHEMA_INVALID로 보고 재추출한다.
  - `create_extract_client`는 224 클라이언트에 `with_options(max_retries=0)`를 건다. 429·5xx·타임아웃·연결 오류는 `ExternalServiceError(retryable=True)`, 그 밖의 상태 코드는 `retryable=False`다. 오류 메시지에 응답 본문을 넣지 않는다.
  - 호출마다 모델·지시 판·stop_reason·토큰·초·추정 크레딧(40/1k 토큰, PoC 역산)·request_id를 남긴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run pytest` | 234 passed (225까지 200 + 새 34) |
| `uv run ruff check .` · `uv run ruff format --check .` | 통과 · 69 files already formatted |
| `uv run python -m compileall -q src` | 통과 |
| 묶기 — 제주 공고문 + Q&A 응답(`test_bundles.py`) | 29묶음. 226 추출 대상 중 자격 절은 B04 입주자격+입주순위(3,630자), B06 소득·자산 산정방법, B07 경합 배점 3개. B05 소득·자산 기준은 B04·B06·B07·B18·B19의 참조로만 들어간다. B04에 소득·자산 기준 표(0031)·각주(0032)·Q&A Ⅰ-1 조항(C-52279bd5-0003~0005)이 붙는다. Q&A 문서를 빼면 `Q&A Ⅰ-1`이 0032에서 미해결로 남는다 |
| **실제 GMS 추출** — B04·B06·B07, `claude-sonnet-5-5`, effort medium, 10/28 | 묶음별로 B04 1회(68초, 입력 11.6k·출력 12.8k 토큰, 추정 975크레딧), B06 1회(41초, 727크레딧), B07 2회(112초, 1,696크레딧). 합계 추정 약 **3,400크레딧**. 첫 실행은 HTTP 400(grammar)으로 거절돼 과금이 없었다(위 3절). 스키마 확인용 작은 호출 1회(max_tokens 200)가 따로 있었다 |
| 스키마 통과(`test_jeju_extraction.py`, 기록된 출력으로 다시 돎) | 규칙 32·값참조표 3·세대범위 8, 변환 실패 0, 모두 `ExtractionResult`를 통과. 재추출 판단(B07만 2회)이 기록 때와 같다 |
| 재추출 실제 사례 | B07 1차: `{"context": …}`에 `apply_date`가 아닌 값 → SCHEMA_INVALID 1건 → 실패 이유를 붙인 2차에서 고쳐짐 |
| 원문·222 샘플과 눈으로 대조 | B04: 무주택·미혼·나이(1986-10-03~2007-10-02)·대학생·취업준비생(졸업 2년 이내)·외국인(SELF_CHECK)·1순위 3종·2순위 소득(본인+부모 합산 ≤ 표)·자산 34,500만원·자동차 4,542만원·3순위 4,576,036원·25,100만원. 소득표 1~3인 4,576,036 / 6,452,897 / 8,168,429원으로 222 샘플과 같다. 2순위 규칙은 부모 세대범위를 쓰고 근거에 Q&A Ⅰ-1이 들어갔다(161). B07: 배점 10개(3·3·2·2·1·3·3·3·2·1점), 50% 소득표 2,669,354 / 3,519,762 / 4,084,215원, 1순위·2·3순위 경합 범위를 scope_unit으로 냈다 |
| 재추출·오류 경로(`test_rules.py`, 가짜 LLM) | 1차 실패 → 2차 성공이면 호출 2회이고 실패 문구가 2차 입력에 들어간다. 2차도 실패면 UNRESOLVED이고 3회째 호출이 없다. 거절·max_tokens는 재추출 뒤 출력 없음이다. 429·529는 retryable, 400은 아니다. 타임아웃은 retryable. `create_extract_client`의 max_retries = 0 |

- 생략·실행 불가 항목과 이유: 실제 S3·DB 저장은 하지 않았다(228·229 범위). Haiku 걸러 올리기는 미뤘다(계획서).
- 최신 기준 브랜치 반영 여부: `origin/develop`이 `bb81cff`(225 머지) 그대로임을 10/28에 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준: "리뷰와 대상 브랜치 Merge"(사람이 함)
- 실제 출력에서 본 것(227·230·P6b 입력):
  - **공통 기준 절을 참조로 받은 묶음이 같은 순위 규칙을 다시 뽑는다.** B06(산정방법)이 소득·자산 기준을 보고 B04와 같은 2·3순위 규칙 6개를 다시 냈다. stage를 SELECT로, topic_code를 다르게(INCOME_R2 / INCOME_RANK2) 냈다. 같은 규칙을 합치는 natural_key 맞춤(P6b)이 topic_code만으로는 안 된다. 지시문에서 "대상이 없는 절(산정방법)은 참조의 규칙을 뽑지 않는다"를 더하거나, 공통 기준 절을 붙이는 조건을 좁혀야 한다
  - 입주자격 ①②③을 신청 경로 표기 3개(원문 항목 글)로 나눠 냈다. 222 샘플은 경로 1개 + `any`다. 경로 맞추기(P2c·P6b)에서 정한다
  - 2순위 자동차가액을 `agg: max`로 냈다(산정방법 "가장 높은 차량가액"). B04에는 산정방법 절이 붙지 않았는데도 그렇게 냈다. 숫자·근거 대조는 227이 본다
  - 부모 범위 중 이혼·비혼·재혼 규칙 일부는 세대원 컬럼으로 다 표현하지 못해 unextracted에 남고, 해당 규칙은 NEEDS_REVIEW가 됐다(지시대로)
- 금지 문형만으로 올리면 개인정보 동의·서류 유의사항 같은 안내 절 10개도 조건이 된다(제주 29묶음 중). 공고 1건 전체를 돌리면 B18·B19(주택 소유 판정 기준, 9천·1.4만 자) 같은 큰 묶음도 들어간다. 저가 모델 걸러 올리기 또는 문형 좁히기가 필요하다(229 전에 정할 것)
- SDK 재시도 0회는 파이프라인 ver1.3 P5 "타임아웃·5xx·429 → 3회 재시도"와 다르다. 파이프라인 다음 판에 "추출 호출은 SDK 재시도 없음, 다시 부를지는 배치가 정함"으로 고쳐야 한다(재현)
- 출력 형식이 맞지 않아 `messages.parse`가 예외를 내면 그 호출의 토큰 수를 알 수 없어 기록이 0이다(과금은 됐을 수 있음)
- Notion 문서 판 어긋남(10/28 Drive 동기화본 기준): Notion「AI 기능별 기술 설계」 페이지에 평가 계획 ver1.3 본문이,「파이프라인」 페이지에 스키마 ver1.4 본문이 들어 있다.「스키마」 페이지는 ver1.3이다. 기술 설계 ver1.3·파이프라인 ver1.3은 Notion에 없다(shim 작업본은 맞음)
- 전달 상태: 커밋·push·MR 전. 커밋 승인 필요
