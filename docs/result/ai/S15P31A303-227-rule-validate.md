# S15P31A303-227 — 자동 검증 모듈 구현 (스키마·근거·숫자 대조·규칙 격리)

## 1. 머리말

- 티켓: [S15P31A303-227](https://ssafy.atlassian.net/browse/S15P31A303-227)
- 브랜치: `feat/S15P31A303-227-rule-validate` (226 브랜치 위에서 시작, 226 머지 뒤 develop `f2fece1`로 rebase)
- 계획서: [S15P31A303-227-rule-validate.md](../../plan/ai/S15P31A303-227-rule-validate.md)
- 한 줄 요약: `ai/src/oinkoink_ai/validate/`를 만들었다. 파이프라인 P6 ①~⑩ 가운데 226에 없던 검사를 넣었다. 숫자·날짜 원문 대조, 빠뜨림, 계층 섞임은 재추출 대상이고, 충돌 합치기·뭉친 칸·급감·UNSUPPORTED 규칙은 최종 처리다. 실패한 규칙만 UNRESOLVED로 격리하고 묶음별 보고를 돌려준다. 226의 제주 실제 GMS 출력에 검증을 켜고 다시 돌렸다(크레딧 0). 금액·날짜·소득표 칸·빠뜨림에서 오탐은 없었고, B07의 횟수 경계 바꿈 2건을 잡았다.

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/validate/` (새 파일 4개) | `__init__.py`, `numbers.py`(③ 원문 숫자·날짜), `checks.py`(재추출 대상 검사, `ClauseIndex`, `create_bundle_validator`), `finalize.py`(재추출 뒤 처리, `BundleValidation`, `validate_bundle_extraction`) |
| `ai/src/oinkoink_ai/validate/README.md` | 쓰는 법, 파일 표, 사유 코드 5개, UNSUPPORTED 규칙 모양 |
| `ai/src/oinkoink_ai/extract/convert.py` | `ObjectFailure.reason`이 `FailureReason \| str`(사유 코드가 아닌 검사 이름), `is_code`. 목록에 없는 컬럼만 가리키는 규칙은 SELF_CHECK로 바꾸고 UNKNOWN_COLUMN으로 재추출 지시. `ConvertedBundle.track_labels` |
| `ai/src/oinkoink_ai/extract/rules.py` | `LLMCallRecord.rule_count`, `BundleExtraction.keys`·`track_labels`. 모듈 설명에 검증 함수를 worker가 넘긴다고 적음 |
| `ai/src/oinkoink_ai/extract/README.md` | `validate` 콜백, 컬럼없음 → SELF_CHECK |
| `ai/tests/conftest.py` | `tests/extract/conftest.py`를 옮김(git mv). `make_document(extras=)`, `jeju_documents` 추가 |
| `ai/tests/extract/test_convert.py` | 컬럼없음 테스트를 "없는 키 = SCHEMA_INVALID"와 "컬럼없음 = SELF_CHECK" 두 개로 나눔 |
| `ai/tests/validate/` (새 파일 5개) | `conftest.py`(가짜 LLM, LLM 출력 만들기), `test_numbers.py`(10), `test_checks.py`(7), `test_finalize.py`(11), `test_jeju_validation.py`(3) |
| `ai/README.md` | 테스트 트리에 `conftest.py`·`validate/` |

저장소 밖(shim, 커밋 대상 아님): ai-doc 파이프라인 ver1.3 P6 ⑦ 문구, README의 UNSUPPORTED 규칙 모양 행.

## 3. 코드

**흐름**

```
documents → create_bundle_validator(documents) ─┐
bundle → extract_rules(..., validate=검증 함수) ─┴→ BundleExtraction
       → validate_bundle_extraction(result, bundle, ClauseIndex(documents), notice_version_id=…)
       → BundleValidation(rules·lookup_tables·household_scopes·failures·marks …)
```

- 검사를 두 곳에 나눴다. 재추출로 고칠 수 있는 검사(③⑦⑧, 날짜 형식)는 226의 `validate` 콜백에 꽂아 그 묶음만 1회 다시 뽑게 한다. 재추출로 고치지 않는 처리(④⑥⑨⑩, 버리기, 옮기기, UNSUPPORTED 규칙)는 재추출이 끝난 뒤 한 번만 한다.
- import 방향은 파이프라인 10.3 ①(10/29 고침)대로다. `validate/`는 `extract/`의 타입(`Bundle`·`ObjectFailure`·`Validator`·`BundleExtraction`)을 쓴다. `extract/`는 `validate/`를 모른다. 검증 함수는 worker(229)·테스트가 넘긴다.

**`numbers.py` (③)**

PoC 154 `unit_values`·`source_numbers`를 옮겼다.
- 표 행 조항(225, "머리: 값 | 머리: 값")은 머리글 단위를 칸마다 쓴다. 머리글이 (천원)이면 바꾸지 않은 값은 허용하지 않는다(154 사례 테스트).
- 마크다운 표 블록은 첫 줄을 머리글로 본다.
- 글에 "천원·만원" 표기가 따로 있으면 단위 없는 숫자에 환산값도 허용한다.
- PoC에 없던 것: "3억 4,500만원" 합치기, 부동소수 오차 반올림(3.45억 = 344999999.99999994), 날짜 4가지 표기 → ISO.
- 표 행인지는 글 모양이 아니라 `locator_kind`로 가른다. "※ 단위: 천원" 같은 글이 행으로 읽히지 않게 하려는 것이다.

**`checks.py` (재추출 대상)**

- ③: 규칙 조건식·기준일의 숫자 const는 근거 원문(규칙 근거 + 세대범위 근거)에 있어야 한다. 0~3은 PoC처럼 뺀다. 날짜 const는 ISO면 원문에 있어야 하고(NO_EVIDENCE), 날짜처럼 보이는데 ISO가 아니면 SCHEMA_INVALID다. 값참조표 칸은 원본 표 블록과 그 행들에서 찾는다.
- ⑦: 재분할된 블록은 항목마다, 표는 블록 1개(블록이나 행 중 하나가 쓰이면 덮인 것)를 대상으로 본다. 제목·머리말·20자 미만은 뺀다. unextracted 글에 그 id가 나오면 덮인 것으로 본다.
- ⑧: PoC의 계층 표(TIERS)를 그대로 쓴다. LLM이 적은 경로 표기는 변환에서 `track_labels`로 넘겨받는다(규칙 모델에는 경로 표기 칸이 없음).

**`finalize.py` (재추출 뒤)**

- 값참조표·세대범위의 실패는 그 객체를 쓰는 규칙에 옮긴다. 규칙 조건식의 `lookup`·`scope`와 `household_scope_id`로 찾는다. 만들지 못해 빠진 객체를 가리키는 규칙은 SCHEMA_INVALID다. 226에서는 이것이 빠져 있어서, 소득표가 틀려도 그 표를 쓰는 규칙이 PASSED였다.
- ④: natural_key가 같으면 조건·기준일·효과·세대범위·방식·단계를 비교한다. 모두 같으면 하나로 합치고 근거를 합친다. 다르면 `CG-{묶음}-{nn}`(LLM이 준 conflict_group이 있으면 그것)과 NEEDS_REVIEW를 단다. validation_status는 PASSED 그대로다.
- ⑨: 같은 열의 숫자 칸 가운데 숫자 둘 이상인 칸이 있고, 나머지 숫자 칸이 모두 숫자 하나면 뭉친 행으로 본다. 그 행을 근거로 쓴 규칙과 그 표에서 나온 값참조표를 쓰는 규칙에 NEEDS_REVIEW를 단다.
- ⑩: 1차 규칙이 4개 이상인데 최종이 절반 미만이면 그 묶음 규칙 전체에 NEEDS_REVIEW를 단다(154 B20: 7개 → 0개).
- UNSUPPORTED 규칙: 끝내 덮이지 않은 조항과, 재추출까지 출력이 없는 묶음의 본문 항목마다 1개씩 만든다.
  - id: `R-{해시}-{묶음}-U{nn}`
  - condition: 항상 참(`cmp const true == const true`). Expr 맨 위에 const만 올 수 없다.
  - 그 밖의 값: effect OTHER, UNRESOLVED(UNSUPPORTED), NEEDS_REVIEW, natural_key `UNSUPPORTED|{조항 id}`
- **계획과 달라진 점:** LLM이 unextracted에 이유를 적은 조항은 UNSUPPORTED 규칙으로 만들지 않는다(계획서 열린 질문 2에 적음). 그 조항들은 이미 해당 규칙의 certainty로 표시된다. 적용단위 없는 규칙으로 만들면 제주 공고 전체가 NEEDS_REVIEW가 된다.

**`convert.py`의 컬럼없음**

실패 정책(P6 표 마지막 행)상 컬럼없음은 실패가 아니다. 226은 SCHEMA_INVALID로 보고 condition이 없어 규칙 자체가 빠졌다. 지금은 다음처럼 처리한다.
- 문제가 "목록에 없는 컬럼"뿐이면 규칙을 SELF_CHECK로 만든다. 질문은 LLM이 쓴 것을 쓰고, 없으면 "{source_label}에 해당하나요?"로 만든다.
- 재추출 지시에는 UNKNOWN_COLUMN으로 넣어 LLM이 질문을 쓰게 한다.
- 세대범위 구성원 조건의 없는 컬럼은 본인확인으로 바꿀 수 없어서 SCHEMA_INVALID 그대로다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest` | 266개 통과(226 시점 234개 + 새 32개: validate/ 31, extract/ 1) |
| `uv run ruff check .` | 통과 |
| `uv run ruff format --check .` | 통과(78파일) |
| `uv run python -m compileall -q src` | 통과 |
| 제주 실제 GMS 출력 다시 돌리기(`test_jeju_validation.py`, 크레딧 0) | 재추출 판단이 기록과 같다(B04·B06 1회, B07 2회). 아래 표 |

| 묶음 | 규칙 | 검증 결과 |
| --- | --- | --- |
| B04 입주순위 | 15 | 모두 PASSED. 자산 34,500만원 → 345,000,000, 자동차 4,542만원, 생년월일 1986-10-03 등 오탐 없음. 빠뜨림 없음 |
| B06 소득·자산 산정방법 | 7 | 모두 PASSED |
| B07 동일 순위 경합 시 우선순위 | 10 | 8 PASSED, 2 UNRESOLVED(NO_EVIDENCE): 원문 "12회 이상 24회 미만", "6회 이상 12회 미만"을 `between` 상한 23·11로 바꿨다. 재추출 뒤에도 남음 |

- B07 2건은 오탐으로 보지 않았다. 원문에 없는 숫자를 LLM이 만든 것이고, `>= 12`와 `< 24`로 써야 원문과 맞는다. 다만 의미는 맞으므로, 지시 개정 때 "미만·초과는 between이 아니라 cmp로" 한 줄을 넣으면 재추출 비용 없이 줄일 수 있다(229 메모의 지시 개정 목록에 더할 것).
- 생략: 실제 GMS 재호출(열린 질문 4, Jira 227 메모). `docker build`는 안 돌림(의존성 변경 없음).
- 최신 기준 브랜치 반영 여부: 226이 머지된 develop(`f2fece1`, 270 판정 엔진 설계 머지)으로 rebase했다. 충돌은 없었다(그 사이 develop 변경은 docs·infra뿐). rebase 뒤 위 4개 검사를 다시 돌려 같은 결과를 확인했다.
- 판정 엔진 설계(270 D10)와 맞는지 확인했다. method UNSUPPORTED → NEEDS_REVIEW(UNSUPPORTED), UNRESOLVED → NEEDS_REVIEW + failure_reasons 전부, 두 경우 모두 조건식은 계산한다. 그래서 UNSUPPORTED 규칙의 항상 참 조건과 맞는다.

## 5. 남은 것·위험

- 미충족 완료 기준: "리뷰와 대상 브랜치 Merge"(MR 전).
- 남은 작업·위험:
  - UNSUPPORTED 규칙 모양은 판정 엔진(지영, 271·272)이 읽는다. 270 설계 D10과는 맞지만, 실제 엔진 구현에서 항상 참 조건과 natural_key `UNSUPPORTED|…`를 그대로 받는지는 271·272에서 확인해야 한다.
  - EXTERNAL_DEPENDENCY는 아직 아무 검사도 붙이지 않는다. LLM 출력에 가를 칸이 없기 때문이다(열린 질문 3).
  - topic_code가 자유 문자열이라 ④는 natural_key가 같을 때만 본다. B04·B06처럼 같은 규칙인데 topic_code가 다르면 P6b(229)에서 조건식으로 합쳐야 한다(열린 질문 5, Jira 229 메모).
  - ⑦ 표 행은 블록 단위로만 본다. 배점표 행 하나를 빠뜨려도 다른 행이 쓰이면 잡지 못한다. PoC와 같은 기준이다.
  - 숫자 대조의 0~3 제외는 PoC를 그대로 따른 것이다. 1·2·3점 배점 효과나 가구원수 1~3인은 검사하지 않는다.
  - 226 fixture에 의존하는 테스트(`test_jeju_validation.py`)는 묶기나 지시가 바뀌면 fixture와 같이 다시 받아야 한다.
- 전달 상태: 사용자 승인 후 커밋함(feat·test·docs 3개, develop `f2fece1` 위). push·MR은 별도 승인 전이다. 머지는 사람이 한다.
