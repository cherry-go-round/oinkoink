# U4 판정 정답 JSON (S15P31A303-182)

판정 엔진(Python, 결정 82)의 정답 테스트(238)와 평가 실행기(165)가 쓰는 **입력 → 기대 판정 응답** 쌍이다. U4 테스트 표(ELG-03 참고, 10/27 1차 확정)의 결과를 183 판정 API 계약(`oinkoink_ai.judgment.contract`) 모양으로 옮겼다. 1차 10개이고, 나머지 21개는 231에서 더한다.

조건별 결과는 사람이 공고 규칙과 사람 정보를 보고 손으로 적었다. 엔진이 낸 값이 아니다.

## 파일 모양

케이스 1개 = 파일 1개(`<case_id>.json`).

| 칸 | 뜻 |
| --- | --- |
| `case_id`, `title`, `u4_ref` | 케이스 id, 한 줄 설명, U4 표의 몇 번인지 |
| `note` | 정답을 이렇게 쓴 까닭(있을 때만) |
| `base` | 바탕 샘플 이름. `../extraction_samples/<base>.json` |
| `patch` | 바탕 샘플에서 바꿀 것. 객체 종류(`rule`·`clause` …)마다 `remove`(id 목록) → `replace`(같은 id 행을 통째로 바꿈) → `add`(새 행) 순서로 입힌다. 바탕 샘플 파일은 고치지 않는다 |
| `request` | 판정 API 상세 요청(`DetailRequest`) |
| `expected` | 기대 판정 응답(`DetailResponse`) |

## 정답으로 보는 칸과 빼는 칸

183 결과 보고서 5.4절에 따라 아래 칸이 정답이다. 엔진 정답 테스트(238)는 이 칸만 비교한다.

- 경로: `tracks[].result`, `best_scope_unit`, `main_reason`, `scope_units[]`
- 조건: `conditions[]`의 `result`, `reasons`, `main_reason`, `tags`, `evidence_clause_ids`, `counted`, `scope_unit`
- `fields_to_ask[]`, `rank`, `notice`

아래 칸은 계약 모델을 통과할 만큼만 채웠고 정답이 아니다.

- `conditions[].display`(사유 문구 재료), `missing_fields`의 표기, `decisive_rule_ids`, `identification`, `judged.engine_version`(`case-0`)
- `documents`, `points`, `applies`(비움)

## 임시 이름과 정한 것

- 사용자 사실 칸 이름은 222 샘플의 임시 컬럼이다(U1 확정 전). `study_work_status`의 `EMPLOYED`, 표기 태그 5개도 183 임시 코드다.
- 세대원 칸이 빠졌으면 `missing_fields`에 `"<member_id>.<칸 이름>"`(예: `M1.monthly_income`)으로 적는다. 본인 칸은 칸 이름만 적는다.
- **R1 기준**: 한 순위 묶음 안의 순위 부여 규칙(`effect.kind = ASSIGN_RANK`)끼리는 OR로 먼저 합치고, 그 값을 공통 필수 조건과 AND로 합친다(183 R1, 석호·재현 확인 전). U4-06R은 R1이 결과를 바꾸는 케이스다. R1이 바뀌면 U4-06R을 고친다.
- 사람 정보는 183 예시의 민수(본인 소득 2,800,000원, 부모 2명, 자산 합산 300,000,000원)를 바탕으로 케이스마다 몇 칸만 바꿨다.

## 케이스

| 케이스 | U4 | 바탕 | 기대 |
| --- | --- | --- | --- |
| U4-01 | 1 필수 조건 전부 충족 | 제주 | 부모 소득 4,000,000원 → 2순위 합산 6,800,000 ≤ 8,168,429(3인). RANK 2 ELIGIBLE, 예상 2순위 |
| U4-02 | 2 본인 소득 미입력 | 제주 | RANK 2·3 NEEDS_INPUT → 경로 NEEDS_INPUT(RANK 2), 본인 `monthly_income`을 묻는다 |
| U4-03 | 3 나이 미충족 + 소득 미입력 | 제주 | 만 40세 → 모든 묶음 INELIGIBLE. 소득은 묻지 않는다 |
| U4-06 | 6 1순위 미충족, 2순위 충족 | 제주 | 3순위는 본인 소득 초과. RANK 2 ELIGIBLE, 예상 2순위 |
| U4-06R | 6 변형(R1) | 제주 | 부모 수급 여부 미입력 → RANK 1 NEEDS_INPUT(AND면 INELIGIBLE), 부모 2명의 수급 여부를 묻는다. 경로는 RANK 2 ELIGIBLE |
| U4-07 | 7 3순위 소득 미충족, 2순위 부모 소득 미입력 | 제주 | 경로 NEEDS_INPUT(RANK 2), 부모 2명의 소득을 묻는다 |
| U4-08 | 8 3순위 충족, 2순위 부모 소득 미입력 | 제주 | 183 예시 01(민수). 경로 ELIGIBLE(RANK 3) + RANK 2 NEEDS_INPUT, 부모 소득을 묻는다 |
| U4-21 | 21 조항 충돌, 두 해석 모두 충족 | 구리·남양주 | 1쪽·7쪽 생년월일 규칙(같은 `conflict_group`) 둘 다 MET + `CONFLICT_SAME_RESULT` → ELIGIBLE |
| U4-23 | 23 참조 미해결, 나머지 충족 | 제주 + patch | 2순위 규칙 `UNRESOLVED`·`REF_UNRESOLVED` → RANK 2 NEEDS_REVIEW. 경로는 RANK 3 ELIGIBLE |
| U4-24 | 24 사유 2개 | 제주 + patch | 무주택 규칙 `UNSUPPORTED` + 사용자가 "모름" → NEEDS_REVIEW, 대표 사유 `USER_UNKNOWN`. NEEDS_REVIEW는 묻지 않는다 |

U4-12(세대원 주택 소유)는 222 샘플 세 건에 "세대원 전원 무주택" 같은 필수 세대 규칙이 없어 231로 넘겼다.

## 검사

```sh
cd ai
uv run pytest tests/judgment/test_cases.py
```

`tests/judgment/test_cases.py`가 검사하는 것:

- `base` + `patch`가 스키마 모델(`ExtractionResult`)을 통과하고, `request`·`expected`가 계약 모델을 통과한다
- 참조: 응답의 규칙·조항·경로·모집단위·세대원 id가 입력에 있고, `judged`가 요청·공고 버전과 같다
- 조건: 경로의 필수 규칙이 모두 실리고(가점 규칙은 빠짐), 순위 묶음·단계·등급·근거·충돌 묶음이 규칙과 같다. 미해결 규칙은 NEEDS_REVIEW이고 실패 사유가 사유에 있다. 빠진 칸은 요청에 정말 없다
- 결합: 조건별 결과 → 순위 묶음 → 경로 → 공고 대표를 U4 결합 규칙 + R1로 다시 계산한 값과 같다
- 물을 칸: 확정 미충족 묶음과 NEEDS_REVIEW 조건의 칸은 없고, 나머지 NEEDS_INPUT 조건의 빠진 칸은 모두 있다. 높은 순위 묶음부터 묻는다
- 예상 순위: 경로 결과에 맞는 상태이고, 근거는 그 묶음에서 충족한 순위 부여 규칙이다

조건별 결과 자체가 맞는지는 판정 엔진 정답 테스트(238)가 본다. 그 전까지 `tests/judgment/test_evaluate.py`(271)가 엔진의 조건식 해석 결과를 정답 조건마다 비교한다(표기 태그 중 INPUT_BASED는 -272에서 정답을 고친 뒤 비교).
