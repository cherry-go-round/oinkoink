# S15P31A303-765 — Python 주석과 안 쓰는 코드 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-765](https://ssafy.atlassian.net/browse/S15P31A303-765)
- 브랜치: `refactor/S15P31A303-765-ai-comment-cleanup`
- 완료 기준
  - [ ] `ai/src`·`ai/tests` 주석과 docstring에서 작업 날짜·변경 경위·코드를 그대로 다시 말하는 주석을 기준대로 정리한다(주석만 바꾸는 커밋)
  - [ ] 아래 「안 쓰는 코드」에서 지우기로 한 것을 지운다(코드 커밋은 따로)
  - [ ] pytest·ruff 통과, 결과 문서, develop Merge

## 왜 필요한가

- 팀 주석 정리 기준(코드만 봐서는 알 수 없는 것은 남기고, 코드나 git 이력으로 아는 것은 지운다)을 AI 파트에도 맞춘다. BE는 S15P31A303-756에서 한다.
- 조사 결과(develop `a69a1d75`): 서버·worker 경로에 print가 없고, 본문을 통째로 찍는 로그도 없다. print 12곳은 모두 명령줄 도구의 결과 출력이라 그대로 둔다. 그래서 이 티켓은 주석과 안 쓰는 코드만 다룬다.

## 할 일 — 파일 단위

### 1. 주석 정리(커밋 1, 주석·docstring만)

- 작업 날짜가 붙은 줄(`src` 약 40줄, `tests` 약 20줄): 근거·수치는 남기고 날짜만 뺀다.
  - 예: 「(11/01 실제 응답)」 → 「(실제 응답)」, 「11/08 표본에서 1~7일 일렀다」 → 「표본에서 1~7일 일렀다」.
  - 결정자 이름이 붙은 꼬리(「(11/05 지영 결정)」「(지영 답)」)는 통째로 뺀다. 티켓 번호는 남긴다.
  - 대상 파일: `collect/`(attachments·gh·lh·lh_client·products·sh), `extract/`(bundles·llm_models·rules), `judgment/`(context·contract·derived·documents·legacy_fields), `evaluation/empty_fields.py`, `floor_plan/lh_web.py`, `parse/document.py`, `worker/__main__.py`, 그리고 `tests/` 아래 같은 꼴의 줄.
- 변경 경위 줄: 이유는 남기고 경위만 뺀다.
  - 「PoC 154 `…`를 옮겼다」(`extract/bundles.py`, `parse/coords.py`, `validate/checks.py`, `validate/numbers.py`): 출처 문장을 뺀다.
  - 「자가 확인은 없앴다(-392)」(`extract/convert_docs.py:135`, `extract/llm_models.py:415`, 테스트 2곳) → 「자가 확인은 쓰지 않는다」.
  - 「…로 옮겼다」(`parse/document.py:98`, `tests/catalog/test_column_catalog.py:30`·`141`, `tests/judgment/test_newlywed_youth_rules.py:121`) → 지금 상태만 적는다.
  - 「예전에는 …」(`tests/parse/test_postprocess.py` 3곳, `extract/unit_tables.py:291`) → 테스트가 막는 오류를 지금 시제로 적는다.
  - `collect/lh_client.py:3`의 「예전 PoC의 …」 → 「`PAN_NT_ST_DT`·`CLSG_DT`는 API가 무시한다」.
- 코드를 그대로 다시 말하는 주석: 파일을 읽으며 찾는다. 기준의 「헷갈릴 때」 세 물음으로 판단하고, 애매하면 남긴다.
- 남기는 것
  - 「옛 칸 이름」「옛 처리 기록」「시·도 옛 이름」처럼 지금 코드가 다루는 대상을 가리키는 말. 경위가 아니다.
  - 테스트 자료 안의 날짜(`"11/08"` 라벨, 파일 경로, 「10/15에 300만 원으로 고친 사람」 같은 시나리오 날짜).
  - `extract/prompts.py` 머리의 지시 판 기록(「304-v3 …」「415-v2 …」). 판 이름과 바뀐 내용은 남기고 괄호 안 날짜만 뺀다. LLM에 보내는 지시 문자열은 건드리지 않는다.
  - 티켓 번호 꼬리표, 구분선, 도구 지시문.

### 2. 안 쓰는 코드(커밋 2, 코드만)

| 위치 | 대상 | 확인한 것 | 결정 |
| --- | --- | --- | --- |
| `extract/bundles.py` `_mark_skips` | 인자 `titles` | 함수 안에서 안 쓰는 모듈 안쪽 함수다 | 인자를 뺀다 |
| `tests/collect/test_base.py:82`, `tests/parse/test_document.py:191` | `# noqa: ANN001, ANN202` | 켜지 않은 규칙이다 | 지운다 |
| `schema/codes.py` | enum `LegalTypeBasis`·`DependencyTargetKind` | 코드에서는 안 쓰지만 스키마의 보조 객체(매핑표·의존 역인덱스) 코드 목록이다. 의존 역인덱스는 아직 만들지 않았다(`store/README.md`) | 남긴다 |
| `validate/finalize.py` | 속성 `is_retried`·`reason_counts` | 테스트 3곳이 확인에 쓴다 | 남긴다 |
| `catalog/models.py` | 속성 `auto_judgment` | `catalog/README.md`가 사용법으로 안내한다 | 남긴다 |

- 남기는 것: `fill_old_record`·`self_check_question`(옛 처리 기록 재생), `MemoryObjectStore`(테스트가 쓴다), `validate/checks.py:164`의 `bundle` 인자와 `object_store.py`의 `content_type`(인터페이스를 맞추는 인자), pydantic 검증 메서드와 FastAPI 라우트(도구가 안 쓴다고 잘못 짚은 것).

## 검증 — 단계 → 확인 방법

- 커밋 1이 주석만 바꿨는지 → `git diff`를 본 뒤, 바뀐 파일마다 주석·docstring을 뺀 AST가 전과 같은지 스크립트로 비교한다(docstring은 AST에 들어가므로 따로 뺀다).
- `extract/prompts.py`의 지시 문자열이 그대로인지 → 지시 상수 값을 전후로 비교한다. 바뀌면 LLM 캐시 키가 달라진다.
- 전체 검사(`ai/`) → `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- 커밋 2 뒤 → 같은 검사를 다시 돌린다.

## 하지 않을 것

- 티켓 번호 꼬리표 지우기, 구분선·도구 지시문 변경
- print·로그 변경(조사에서 문제 없음)
- 동작이 바뀌는 리팩터링, ruff 규칙 추가(`pyproject.toml` 변경)
- `ai/` 밖 파일, `README.md`·`docs/` 문서의 날짜·경위

## 열린 질문

- 없음. 확인받은 것: 확실히 지워도 되는 것만 지운다. 결정자 이름은 날짜와 함께 뺀다.
