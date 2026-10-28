# S15P31A303-182 — U4 판정 테스트 케이스 정답 JSON 작성 (1차 10개)

## 티켓·완료 기준

- 티켓: [S15P31A303-182](https://ssafy.atlassian.net/browse/S15P31A303-182) (담당 임지영 → 열린 질문 1)
- 브랜치: `feat/S15P31A303-182-judgment-test-cases`
- 완료 기준:
  - [ ] 10개가 R5(152) 스키마를 통과한다. 입력 규칙은 `ExtractionResult`(= `ai/schema/extraction-result-1.2.schema.json`), 요청·기대 결과는 183 판정 API 계약 모델
  - [ ] 6~8은 순위 = 적용단위(순위 묶음 `scope_unit`)로 고쳐 쓴다
  - [ ] 21(조항 충돌, 결과 동일)·23(참조 미해결) 포함
  - [ ] 정답 JSON 위치를 재현과 정하고(ai 쪽 테스트 폴더), 리뷰와 대상 브랜치 Merge

크기: 큼. 판정 엔진(Python, 결정 82)의 정답 테스트(238)와 평가 실행기(165)가 이 파일을 입력 계약으로 쓰고, 183 계약 모델을 저장소에 처음 들인다.

## 왜 필요한가

판정 엔진이 Python으로 왔고(결정 82), 엔진 정답 테스트(238)·평가 실행기(165)·2차 21개(231)가 모두 이 케이스를 기다린다. U4 테스트 표(ELG-03 참고, 10/27 은진 1차 확정)는 결과만 적혀 있어 엔진이 읽을 수 없다. 각 케이스를 **입력(공고 규칙 + 사람 정보) → 기대 판정 응답** JSON으로 옮긴다. 기대 응답의 모양은 지영님 183 판정 API 계약(`contract.py`)을 그대로 따른다.

## 케이스 파일 모양

케이스 1개 = 파일 1개. 공고 규칙은 222 샘플을 바탕으로 쓰고, 케이스에 필요한 부분만 바꾼다(222 샘플 원본은 고치지 않는다).

```json
{
  "case_id": "U4-08",
  "title": "청년매입: 3순위 충족, 2순위 부모 소득 미입력",
  "u4_ref": "ELG-03 U4 테스트 8",
  "base": "jeju-youth-purchase",
  "patch": {"rule": {"replace": [...], "remove": ["R-…"]}, "clause": {"add": [...]}},
  "request": { 183 DetailRequest },
  "expected": { 183 DetailResponse }
}
```

- `base` + `patch`를 합친 결과가 `ExtractionResult`를 통과해야 한다. `patch`는 객체 종류별 `add`·`replace`(id가 같은 행을 바꿈)·`remove`(id)만 쓴다.
- `expected`는 판정 응답 전체다. 182가 정답으로 확인하는 칸은 183 5.4절대로 `tracks[].result`·`best_scope_unit`·`main_reason`·`scope_units[]`·`conditions[]`(결과·사유·대표 사유·태그·근거·`counted`·`scope_unit`)·`fields_to_ask[]`·`rank`, 그리고 `notice`다. `display`(사유 문구 재료)·`documents`·`points`·`applies`는 계약상 필요한 칸만 채우고, 정답 비교 대상에서 뺀다(README에 표시).
- 표기 태그·`application_status`·사용자 사실 칸 이름은 183과 같이 임시 이름이다(U1·U2·R8 확정 전).

## 1차 10개

| 케이스 | U4 | 바탕 | 사람 정보(요점) | 기대(요점) |
| --- | --- | --- | --- | --- |
| U4-02 | 2 소득 미입력, 나머지 충족 | 제주 | 본인 소득 없음(키 빠짐) | 소득 조건 NEEDS_INPUT·FIELD_MISSING → 경로 NEEDS_INPUT, 물을 칸 = 본인 `monthly_income` |
| U4-03 | 3 나이 미충족(확정) + 소득 미입력 | 제주 | 만 40세, 소득 없음 | 나이 NOT_MET → INELIGIBLE. 소득은 물을 칸에 없음 |
| U4-06 | 6 1순위 미충족, 2순위 충족 | 제주 | 수급·한부모·차상위 아님, 본인 + 부모 소득·자산 기준 이하 | RANK 1 INELIGIBLE, RANK 2 ELIGIBLE → 경로 ELIGIBLE, `best_scope_unit` RANK 2, 예상 2순위 |
| U4-06R | 6 변형(R1) | 제주 | 본인 수급자 아님, **부모 수급 여부 미입력**, 한부모·차상위 아님 | 1순위 순위 부여 규칙 3개를 OR로 합쳐 RANK 1 = NEEDS_INPUT(AND면 NOT_MET). 물을 칸 = 부모 수급 여부. 183 R1이 결과를 바꾸는 케이스 |
| U4-07 | 7 3순위 소득 미충족, 2순위 부모 소득 미입력 | 제주 | 본인 소득 > 100%, 부모 소득 없음 | RANK 3 INELIGIBLE, RANK 2 NEEDS_INPUT → 경로 NEEDS_INPUT, 물을 칸 = 부모 `monthly_income` |
| U4-08 | 8 3순위 충족, 2순위 부모 소득 미입력 (민수 예) | 제주 | 183 예시 01과 같은 민수 | RANK 3 ELIGIBLE, RANK 2 NEEDS_INPUT → 경로 ELIGIBLE(RANK 3) + 2순위 묶음 함께. 183 예시 응답 01의 판정 칸과 같다 |
| U4-01 | 1 필수 조건 전부 충족 | 제주 | 183 예시 02(민수가 부모 소득 4,000,000원 입력) | RANK 2 묶음 안 조건 전부 MET(2순위 소득 합산 6,800,000 ≤ 8,168,429, `INPUT_BASED`) → 경로 ELIGIBLE(RANK 2) |
| U4-21 | 21 조항 충돌, 두 해석 모두 충족 | **구리·남양주 행복주택(새 바탕, 아래)** | 1990년생 청년 | 생년월일 규칙 2개(1쪽 1986-08-06~2007-08-05 / 7쪽 1986-08-05~2007-08-04), 같은 `conflict_group` → 둘 다 충족이라 MET + `CONFLICT_SAME_RESULT` → ELIGIBLE |
| U4-23 | 23 Q&A 참조 미해결, 나머지 충족 | 제주 + patch(2순위 규칙 `UNRESOLVED`·`REF_UNRESOLVED`, PoC 161 차수 0) | 2순위 요건을 모두 갖춘 사람 | 2순위 조건 NEEDS_REVIEW·REF_UNRESOLVED → RANK 2 NEEDS_REVIEW. 경로는 다른 묶음 결과에 따름(결정 61·62) |
| U4-24 | 24 사유 2개(USER_UNKNOWN + UNSUPPORTED) | 제주 + patch(한 규칙 `method` 미지원 표시) | 그 규칙이 쓰는 값을 "모름" | NEEDS_REVIEW, `reasons` 둘 다, `main_reason` = USER_UNKNOWN(사용자 쪽 우선, 계약 모델이 검사) |

- U4-12(세대원 주택 소유)는 222 샘플 세 건 모두 "세대원 전원 무주택" 같은 필수 세대 규칙이 없어(본인 무주택만) 정직하게 쓸 수 없다. 231로 넘기고 U4-01을 넣었다(10/28 계획 변경).
- 2순위·3순위 기준값은 제주 샘플(3인 소득 8,168,429원 등)을 쓴다. 183 검사 ④와 같은 값이다.
- **U4-21 새 바탕**: `ai/tests/fixtures/extraction_samples/guri-namyangju-happy-housing.json`. LH 구리·남양주시 행복주택(26.08.05, `2015122300020519`)의 1쪽·7쪽 조항 7개, 청년 신청 경로 1개, 단지 모집단위 4개, 규칙 4개(무주택·미혼·생년월일 2개)만 담은 작은 샘플이다(PoC 161 C4 결과). 10/28 구현 중 변경: 처음 계획은 조항 4개·생년월일 규칙 2개였으나, 공고 대표 n/m과 충돌이 아닌 조건을 함께 보려고 단지·무주택·미혼을 더했다. 기존 `test_extraction_samples.py` 검사(모델·참조·숫자 원문 대조)도 통과시킨다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/judgment/__init__.py`, `ai/src/oinkoink_ai/judgment/contract.py`: 지영님 183 `contract.py`를 그대로 들인다(→ 열린 질문 2). 바꾸는 것은 머리 주석("PoC라 옮기지 않는다" → 출처·기준 문서)과 함수 네이밍 규칙이 요구하는 부분뿐
- `ai/tests/fixtures/judgment_cases/U4-*.json` 10개: 위 표
- `ai/tests/fixtures/judgment_cases/README.md`: 파일 모양, `base`·`patch` 규칙, 정답 비교 칸과 뺀 칸, 임시 이름, 케이스 목록
- `ai/tests/fixtures/extraction_samples/guri-namyangju-happy-housing.json` + 그 폴더 README 표에 한 줄
- `ai/tests/test_extraction_samples.py`: `test_samples_exist`의 샘플 이름 목록에 새 샘플을 더한다(10/28 계획 변경)
- `ai/tests/test_judgment_cases.py`:
  1. `base` + `patch` → `ExtractionResult` 통과
  2. `request` → `DetailRequest`, `expected` → `DetailResponse` 통과
  3. 참조: `expected`의 `rule_id`·`evidence_clause_ids`·`apply_track_id`가 합친 입력에 있다
  4. 결합 일관성: 조건별 결과 → 순위 묶음 → 경로 → 공고 대표가 U4 결합 규칙(ELG-03, 결정 5·12·13·61) + R1로 다시 계산한 값과 같다. 확정 미충족 묶음과 NEEDS_REVIEW 조건의 칸이 `fields_to_ask`에 없다
- `docs/plan/ai/S15P31A303-182-judgment-test-cases.md`(이 문서), `docs/result/ai/S15P31A303-182-judgment-test-cases.md`

판정 엔진은 만들지 않는다. 4번은 엔진이 아니라 "정답끼리 앞뒤가 맞는지"만 본다(183 검사 ⑤와 같은 수준).

## 검증 — 단계 → 확인 방법

- 모델 통과 → `cd ai && uv run pytest tests/test_judgment_cases.py tests/test_extraction_samples.py`
- 결합 일관성 검사가 틀린 정답을 잡는지 → 케이스 2개의 값을 일부러 바꿔 실패하는지 본 뒤 되돌린다(183 3.2와 같은 방식). 결과는 결과 문서에 적는다
- 전체 회귀 → `cd ai && uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- JSON Schema 파일 영향 없음 → `tests/test_schema_export.py` 통과(스키마 모델은 고치지 않는다)
- 원문 대조 → U4-08이 183 예시 응답 01과 같은지, U4-21·23의 규칙 값이 PoC 161 결과(구리·남양주 원문, 제주 차수 0)와 같은지 눈으로 확인

## 하지 않을 것

- 판정 엔진 구현, 정답 테스트 CI 연동(238)
- 2차 21개(231). U4 4·5·9~20·22·25~31·35는 231
- 183 계약 자체를 고치기(칸 추가·이름 변경). 모자란 점이 나오면 결과 문서에 적고 지영님께 넘긴다
- 222 샘플 3건 원본 수정
- Notion·Jira 수정(상태 변경 포함, → 열린 질문 4)

## 열린 질문

1. **담당**: 182는 지영님 티켓이다. 재현이 가져와 진행하는 것으로 지영님과 정했는지. 정했다면 Jira 담당자 변경은 누가 할지
2. **183 `contract.py` 들이기**: 지영님 파일 머리에 "PoC 코드라 팀 저장소로 옮기지 않는다"고 적혀 있다. `ai/src/oinkoink_ai/judgment/contract.py`로 들이는 것을 지영님께 확인받는다. 안 되면 테스트 폴더에 임시로 두고 엔진 티켓에서 옮긴다
3. **R1(순위 부여 규칙 OR)**: 183 추천안이고 석호·재현 확인 전이다. U4-06R은 R1을 따라 쓰고 README에 "R1 기준"이라고 적는다. R1이 바뀌면 이 케이스만 고친다
4. **Jira 상태**: 작업 시작 시 182를 "진행 중"으로 바꿀지(지금 "해야 할 일"). 직접 바꾸실지, 제가 바꿀지
5. **구리·남양주 새 바탕 샘플**: `extraction_samples`에 네 번째 샘플로 넣어도 되는지(BE·FE가 보는 폴더라 README에 "판정 테스트용 작은 샘플"로 표시). 아니면 `judgment_cases/bases/`에 따로 둔다
