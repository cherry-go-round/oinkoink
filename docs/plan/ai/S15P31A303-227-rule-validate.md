# S15P31A303-227 — 자동 검증 모듈 구현 (스키마·근거·숫자 대조·규칙 격리)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-227
- 브랜치: `feat/S15P31A303-227-rule-validate`. 226(`feat/S15P31A303-226-rule-extract`, MR !30) 위에서 땄다. 226이 develop에 머지되면 develop으로 rebase한다.
- 완료 기준:
  - [ ] 스키마 검사(형식·단위·날짜)와 근거 확인(가리키는 조항 존재, 숫자가 원문에 있음)
  - [ ] 실패한 규칙만 판정불가로 격리하고 나머지는 통과
  - [ ] 실패 사유 코드로 결과를 돌려준다. 티켓에는 "6개"로 적혀 있지만, 결정 63에 따라 CLAUSE_CONFLICT는 판정 결과 사유라 검증 코드는 `FailureReason` 5개다(SCHEMA_INVALID·NO_EVIDENCE·REF_UNRESOLVED·UNSUPPORTED·EXTERNAL_DEPENDENCY). 조항 충돌은 실패로 세지 않고 conflict_group·certainty로 표시한다
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

사람 검수가 없으므로(결정 8) 추출 결과가 멀쩡한지는 코드만 확인한다. 226은 변환에 필요한 검사만 한다: 조건식 문법, 컬럼 목록, 근거 id가 있는지. 그래서 원문에 없는 숫자, 빠뜨린 조항, 다른 계층 규칙이 그대로 통과한다. 227은 파이프라인 ver1.3 P6 표(①~⑩)의 나머지 검사를 붙인다. 실패한 규칙만 UNRESOLVED로 격리하고, 검사마다 사유 코드와 묶음별 검증 보고를 돌려준다.

## 검사 범위 — P6 표 기준

| # | 검사 | 지금(226) | 227에서 | 재추출 | 끝내 남으면 |
| --- | --- | --- | --- | --- | --- |
| ① | 스키마·조건식 문법·값 목록, 숫자 아닌 const에 unit | 있음 | 날짜 const 형식(`YYYY-MM-DD`) 검사 추가 | ○ | UNRESOLVED(SCHEMA_INVALID) |
| ② | 근거 id가 입력에 있음 | 있음 | 그대로 | ○ | UNRESOLVED(NO_EVIDENCE) |
| ③ | 숫자·날짜가 근거 원문에 있음 | 없음 | **새로 만든다**(아래 숫자 대조) | ○ | UNRESOLVED(NO_EVIDENCE) |
| ④ | 같은 묶음 안 같은 대상(natural_key)의 다른 값 | 없음 | 조건식이 같으면 하나로 합치고 근거도 합친다. 다르면 같은 conflict_group을 달고 certainty = NEEDS_REVIEW로 둔다. validation_status는 PASSED 그대로 둔다 | × | 실패 아님(결정 63) |
| ⑤ | 미해결 참조 | 있음(`apply_validation_statuses`) | 그대로 | × | UNRESOLVED(REF_UNRESOLVED) |
| ⑥ | 엔진·질문으로 못 만듦 / 외부 결과 필요 | 없음 | method = UNSUPPORTED → UNSUPPORTED. 외부 결과가 필요한 규칙은 effect·method만으로는 구분되지 않는다. 그래서 이번에는 UNSUPPORTED로만 두고 EXTERNAL_DEPENDENCY를 가를 칸은 열린 질문 3으로 남긴다 | × | UNRESOLVED |
| ⑦ | 빠뜨림: 본문 조항·항목마다 근거로 쓴 객체나 unextracted 기록이 있음 | 없음 | **새로 만든다**(PoC `coverage` 이식) | ○ | 열린 질문 2 |
| — | 재추출까지 출력이 없는 묶음(`is_output_missing`) | 결과가 비어 있음 | 파이프라인 9절 임시안대로, 그 묶음 본문 항목마다 ⑦과 같은 UNSUPPORTED 규칙을 만든다. 공고 전체를 FAILED로 만들지 않는다 | — | 열린 질문 2와 같이 정함 |
| ⑧ | 다른 계층 규칙 섞임 | 없음 | **새로 만든다**(PoC `out_of_scope` 이식) | ○ | 그 규칙을 버린다 |
| ⑨ | 뭉친 표 칸 | 없음 | 숫자 칸에 숫자가 둘 이상이고 같은 열 다른 칸은 하나면, 그 행을 근거로 쓴 규칙과 그 표를 쓰는 규칙을 certainty = NEEDS_REVIEW로 둔다 | × | 실패 아님 |
| ⑩ | 재추출 뒤 규칙 수가 크게 줄어듦 | 없음 | 1차 규칙이 4개 이상인데 재추출 뒤 절반 미만이면 그 묶음 규칙을 모두 certainty = NEEDS_REVIEW로 둔다(154 B20: 7개 → 0개) | — | 실패 아님 |
| — | 컬럼 목록에 없는 컬럼 | SCHEMA_INVALID로 재추출 | 재추출 지시는 그대로 둔다(LLM이 SELF_CHECK 질문을 쓰게). 재추출 뒤에도 남으면 실패로 두지 않고 method = SELF_CHECK로 바꾼다. 질문은 "{source_label}에 해당하나요?"로 만든다 | ○ | 실패 아님 |

값참조표·세대범위에는 validation_status 칸이 없다. 그래서 이 객체들의 실패는 그 객체를 쓰는 규칙에 옮긴다. 조건식이 `lookup`이나 `scope`로 가리키거나 household_scope_id로 쓰는 규칙이 UNRESOLVED가 되고, 사유도 같이 옮겨진다. 226은 이 옮기기를 하지 않는다. 그래서 지금은 소득표 숫자가 틀려도 그 표를 쓰는 규칙이 PASSED로 남는다. 숫자 대조를 넣으면 이 빈틈이 바로 드러나므로 227에서 같이 고친다.

### import 방향

파이프라인 ver1.3 10.3 ①에는 "단계 폴더끼리는 서로 import하지 않는다"고 적혀 있다. 실제 코드는 이미 그렇지 않다. `extract/bundles.py`가 `parse`의 타입·함수를 쓰고(226), `parse/document.py`가 `store.object_store`의 저장소 인터페이스를 쓴다(225, 머지됨). 227의 `validate/`도 `extract`의 `Bundle`·`ObjectFailure`·`Validator`를 써야 한다. 그래서 규칙을 다음처럼 고친다(ai-doc 파이프라인 10.3에 반영).
- 뒤 단계는 앞 단계의 출력 타입과 그 단계가 정한 콜백 계약을 import할 수 있다.
- 거꾸로(앞 단계가 뒤 단계를 import)는 하지 않는다. 같은 순위끼리 서로 import하는 것도 하지 않는다.
- store/의 저장소 인터페이스(Protocol)는 어느 단계든 인자로 받아 쓸 수 있다.

227에서는 `extract`가 `validate`를 import하지 않는다. 검증 함수는 worker(229)나 테스트가 `extract_rules(validate=...)`에 넘긴다.

### 숫자 대조(③)

- PoC 154 `unit_values`·`source_numbers`를 옮긴다. 숫자 바로 뒤 단위(천원·만원·만·억·%)를 따른다.
  - 표 행은 그 표의 머리글 칸이 (천원)·(만원)이면 그 배수만 허용한다.
  - 글에 "단위: 천원" 같은 표기가 있으면 단위 없는 숫자에 천원·만원 환산도 허용한다.
  - 154 사례: 181,600(천원) → 181,600,000은 통과하고, 181,600과 18,160,000은 잡는다.
- 대상:
  - 규칙 조건식의 숫자 const(`unit`이 percent이면 % 숫자). 0~3은 순위·플래그로 흔해서 PoC처럼 뺀다.
  - 값참조표 cells: 원본 표 조항과 그 표 행들에서 찾는다.
- 날짜 const는 근거 원문에 `YYYY.MM.DD`·`YYYY-MM-DD`·`YYYY. M. D.`·`YYYY년 M월 D일` 중 하나로 있어야 한다.
- 근거 원문은 규칙의 evidence_clause_ids에 세대범위 근거를 더한 조항 글자다. 표 행은 `row_cells`, 표 블록은 html을 쓴다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/validate/numbers.py`(새 파일): 조항 → 허용 숫자·날짜 집합(`list_source_numbers`, `list_source_dates`). 조건식에서 숫자·날짜 const를 모은다.
- `ai/src/oinkoink_ai/validate/checks.py`(새 파일): 재추출 대상 검사 ③⑦⑧과 날짜 형식(①)을 담는다. `create_bundle_validator(documents) -> Validator`가 226 `extract_rules(validate=...)` 자리에 꽂힌다. 문서(`SourceDocument`)에서 조항 원문과 처리용 칸(제목·머리말 여부, 표 html, 행 칸)을 찾는다.
- `ai/src/oinkoink_ai/validate/finalize.py`(새 파일): `validate_bundle_extraction(result, bundle, index, *, notice_version_id) -> BundleValidation`. 최종 결과에 재추출 없는 처리를 한다(`index`는 `ClauseIndex(documents)`, UNSUPPORTED 규칙에 공고 버전 id가 필요해 인자로 받음).
  - ④ 충돌 표시·중복 합치기
  - ⑥ UNSUPPORTED
  - ⑧ 버리기
  - ⑨ 뭉친 칸 표시
  - ⑩ 줄어듦 표시
  - 없는 컬럼 → SELF_CHECK
  - 값참조표·세대범위 실패를 규칙으로 옮기기
  - `BundleValidation` 보고(시도 수, 재추출 여부, 객체별 사유·설명, 버린 규칙, 표시만 한 것)
- `ai/src/oinkoink_ai/validate/__init__.py`, `validate/README.md`: 공개 이름을 정리하고 "여기에 두는 것"에 실제 검사 목록을 적는다.
- `ai/src/oinkoink_ai/extract/rules.py`: ⑩ 때문에 `LLMCallRecord`에 시도별 규칙 수를 남긴다.
- `ai/src/oinkoink_ai/extract/convert.py`: 없는 컬럼 실패를 다른 SCHEMA_INVALID와 구분해 `ConvertedBundle`에 남긴다. 실패 이유 문구와 재추출 동작은 그대로다.
- `ai/tests/conftest.py`: `tests/extract/conftest.py`를 옮겼다(git mv). 조항·묶음 fixture를 validate/ 테스트도 쓴다. `make_document`에 처리용 칸(`extras`) 인자, `jeju_documents` fixture를 더했다.
- `ai/tests/validate/`(새 폴더):
  - `test_numbers.py`: 단위 환산 154 사례, %, 날짜 표기 4가지
  - `test_checks.py`: ③⑦⑧ 실패와 재추출 연결(가짜 LLM)
  - `test_finalize.py`: ④⑥⑨⑩, 없는 컬럼, 값참조표·세대범위 실패 옮기기, 격리(실패 규칙만 UNRESOLVED)
  - `test_jeju_validation.py`: 226의 제주 실제 GMS 출력(B04·B06·B07)에 검사를 돌린다. 결과(실패 수·종류)를 고정한다
- `ai/README.md`: 테스트 트리에 `validate/` 줄을 추가한다.
- `docs/result/ai/S15P31A303-227-rule-validate.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 숫자 대조 → `test_numbers.py`. 154 사례 3개(통과 1, 검출 2)와 만원·억·% 환산을 확인한다.
- 재추출 연결 → `test_checks.py`. ③ 실패가 재추출 지시에 들어가고, 재추출로 고쳐지면 PASSED가 되는지 본다.
- 격리 → `test_finalize.py`. 실패 규칙만 UNRESOLVED가 되고, 같은 묶음 다른 규칙은 PASSED인지 본다. 값참조표가 실패하면 그 표를 쓰는 규칙만 UNRESOLVED인지 본다.
- 제주 실제 출력 → `test_jeju_validation.py`. 오탐(원문에 있는 숫자를 없다고 잡음)이 나오면 대조 규칙을 고친다. 남는 실패는 결과 문서에 건별로 적는다.
- 전체 → `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`를 1회 실행한다.
- 실제 GMS 재호출은 기본으로 하지 않는다(열린 질문 4).

## 하지 않을 것

- P6b 공고 단위 마무리: 경로 맞추기, 묶음 사이 충돌, 값참조표·선정방식 합치기, natural_key 최종 중복, 양식 연결. 묶음을 모두 모은 뒤의 일이라 공고 1건 처리(229)에서 한다.
- 데이터 객체(임대조건·일정·선정방식·공고 행동·중복 제한)의 검증 → 230. 객체를 뽑는 쪽이 230이다.
- 효과 방향이 뒤집힌 오류(B19)처럼 코드로 잡을 수 없는 것. LLM 자기 평가 점수로 통과시키는 검사(validate README "두지 않는 것").
- DB 저장(228), 처리 기록 S3 저장(229). 227은 보고 객체를 돌려주기까지만 한다.
- 226 묶기 문제(B06 공통 기준 재추출, 안내 묶음 올림 10개, 입주자격 경로 3개로 갈림) 고치기. 필요하면 따로 티켓을 만든다.
- 재추출 호출이 429·5xx로 실패할 때 1차 결과를 살리는 일. 지금은 예외가 묶음 전체로 올라가 1차 결과도 버려진다. GMS 재시도 위치를 정하는 229에서 같이 다룬다.

## 열린 질문

1. **브랜치 기준**: 226 MR이 아직 머지되지 않아 226 브랜치 위에서 시작했다. 226이 머지되면 develop으로 rebase하고 MR을 낸다. 이렇게 진행해도 될까요?
2. **⑦ 빠뜨림이 끝내 남을 때**(추천: A):
   - A. 정책 문서대로, 덮이지 않은 조항마다 method = UNSUPPORTED 규칙을 하나 만든다.
     - 값: validation_status = UNRESOLVED(UNSUPPORTED), certainty = NEEDS_REVIEW, effect = OTHER, subject_label·source_label = 조항 글 앞부분.
     - condition이 필수라 항상 참인 조건을 둔다. Expr 맨 위에 const 하나만 올 수 없어 `{"cmp": "==", "left": {"const": true}, "right": {"const": true}}`로 썼다(구현 때 바꿈).
     - 엔진은 그 조건을 NEEDS_REVIEW로 내려 '지원 가능'을 막는다.
     - ~~unextracted 중 "데이터(230)"·"중복 제한(230)" 태그가 붙은 것은 규칙이 아니므로 만들지 않는다.~~ **구현 때 좁힘: LLM이 unextracted에 이유를 적은 조항은 태그와 상관없이 만들지 않는다.** 만드는 것은 아무 기록 없이 빠진 조항(⑦)과 출력이 없는 묶음뿐이다. 제주 B04 unextracted에는 부모 이혼·비혼처럼 "세대원 컬럼으로 표현 불가"라고 적은 항목이 있다. 이 항목들은 이미 그 세대범위를 쓰는 규칙의 certainty = NEEDS_REVIEW로 표시된다. 이를 모두 적용단위 없는 UNSUPPORTED 규칙으로 만들면 공고 전체가 NEEDS_REVIEW가 된다. 파이프라인 P6 ⑦ 문구도 같이 고쳤다.
     - 이 규칙 모양은 지영님 엔진(271·272)이 읽는다. 그래서 정하면 지영님께 공유한다.
   - B. 규칙은 만들지 않고 보고에만 남긴다. 그러면 빠뜨린 조건 없이 '지원 가능'이 날 수 있다.
3. **EXTERNAL_DEPENDENCY 구분**: 지금 LLM 출력에는 "외부 결과 필요"를 가를 칸이 없다. 이번에는 UNSUPPORTED로 두고, 230이나 지시 개정 때 `method` 사유 칸을 더할까요? 아니면 이번에 LLM 출력에 칸을 추가할까요? 칸을 추가하면 지시가 바뀌어 제주 출력을 다시 받아야 하고 크레딧이 듭니다.
4. **실제 GMS 재확인**: 제주 3묶음을 검증을 켠 채로 다시 돌리면 재추출이 실제로 일어나는지 볼 수 있다. 추정 3,400~7,000크레딧이 든다. 기본은 기록된 출력으로만 확인한다. 돌려 볼까요?
5. **topic_code가 자유 문자열이라 natural_key가 갈리는 문제**(추천: B):
   - 문제: 226 제주에서 같은 2순위 소득 규칙이 B04는 `INCOME_R2`, B06은 `INCOME_RANK2`로 나왔다. 이러면 ④(묶음 안)와 P6b ②(묶음 사이)가 같은 대상으로 보지 못한다. 두 해석이 달라도 둘 다 PASSED로 남는다.
   - A. 지시문에 topic_code 값 목록을 준다. 지시문이 바뀌면 `PROMPT_VERSION`이 오르고 제주 fixture를 다시 받아야 해서 GMS 크레딧이 든다.
   - B. 227에서는 지시문을 바꾸지 않는다. ④는 natural_key가 같을 때만 비교한다. topic_code 목록은 226 묶기 문제(B06 공통 기준, 안내 묶음 올림)를 고치는 지시 개정 때 한 번에 넣고, fixture도 그때 한 번만 다시 받는다. 그 전까지 P6b(229)는 natural_key에 더해 "경로·적용단위·단계가 같고 조건식이 같은 규칙"도 하나로 합친다.
