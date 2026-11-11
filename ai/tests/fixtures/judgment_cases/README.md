# U4 판정 정답 JSON (S15P31A303-182)

판정 엔진(Python, 결정 82)의 정답 테스트(238)와 평가 실행기(165)가 쓰는 **입력 → 기대 판정 응답** 쌍이다. U4 테스트 표(ELG-03 참고, 10/27 1차 확정)의 결과를 183 판정 API 계약(`oinkoink_ai.judgment.contract`) 모양으로 옮겼다. 1차 10개다. 2차 21개(231)는 Jira에서 완료로 닫혔지만 이 폴더에는 들어오지 않았다(11/11 develop 기준). 여러 경로 정답 2건(`MT-01`·`MT-02`)은 U4 표 밖이고 -272에서 더했다(판정 엔진 설계 -270 D20~D24·D30).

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
- `fields_to_ask[]`(경로별), 응답 맨 위 `fields_to_ask[]`(공고 단위, -270 C2), `rank`, `notice`
  - 가점 칸(purpose `POINTS`, -275)은 자격·순위 칸 뒤에 붙는다. 조건 정합 검사(`test_cases.py`)는 가점 칸을 빼고 본다
- 여러 경로 정답(MT)은 `identification`도 정답이다

아래 칸은 계약 모델을 통과할 만큼만 채웠고 정답이 아니다.

- `conditions[].display`(사유 문구 재료)·`conditions[].topic_code`, MT의 `identification.display`(-284, 단위 케이스로 봄), `missing_fields`의 표기, `decisive_rule_ids`, U4의 `identification`, `judged.engine_version`(`case-0`)
- `documents`, `points`, `applies`(비움). 가점 정답은 `tests/judgment/test_points.py`(-275), 적용 대상 조건·모집단위별 결과는 `tests/judgment/test_applies.py`(-386), 서류 선별은 `tests/judgment/test_documents.py`(-385)가 샘플로 본다

## 임시 이름과 정한 것

- 요청의 사람 칸 이름은 카탈로그 식별자다(-414). 대응 칸이 없는 옛 칸(`alive`·`parents_divorced`·`lived_with_before_split`·세대원 수급·`family_type`·`is_disabled` 등)은 지웠다. 표기 태그 5개는 183 임시 코드다.
- 규칙(바탕 샘플·patch)은 개발 DB에 공개된 규칙처럼 옛 칸 이름 그대로다. 엔진이 판정 전에 카탈로그 이름으로 바꿔 읽고(`judgment/legacy_fields.py`), 대응 칸이 없는 옛 칸은 판정 불가로 읽는다(-414 D1·D1-2). 그래서 제주 청년매입 부모 세대범위를 쓰는 R-M08-05·07·09는 NEEDS_REVIEW(`UNSUPPORTED`)이고, U4-01·02·06·06R·07·08·23·24의 순위 묶음·경로·공고 대표가 그에 맞춰 바뀌었다(11/05). -415 재추출로 규칙이 카탈로그 이름이 되면 다시 맞춘다.
- 세대원 칸이 빠졌으면 `missing_fields`에 `"<member_id>.<칸 이름>"`(예: `M1.monthly_income`)으로 적는다. 본인 칸은 칸 이름만 적는다.
- **R1 기준**: 한 순위 묶음 안의 순위 부여 규칙(`effect.kind = ASSIGN_RANK`)끼리는 OR로 먼저 합치고, 그 값을 공통 필수 조건과 AND로 합친다(183 R1, 석호·재현 확인 전). U4-06R은 R1이 결과를 바꾸는 케이스다. R1이 바뀌면 U4-06R을 고친다.
- **입력 기준(INPUT_BASED) 태그**: 공적 자료로 확인할 사실(`fact_source = PUBLIC_RECORD`)을 엔진 규칙(`method = ENGINE`)으로 사용자 입력에 기대어 확정했을 때만 붙인다(-270 Q3). 1차 정답은 USER_INPUT 규칙에도 붙였는데 -272에서 21건을 뺐다.
- **물을 칸 목적(`purpose`, -270 C1)**: 경로 식별 칸 `TRACK_ID`, 순위가 없는 공통 조건 칸 `ELIGIBILITY`, 순위 묶음 칸 `RANK`(가점 `POINTS`는 -275). 경로 식별 칸은 규칙이 아니라 유형 구분 조건에서 나와 `for_rule_ids`가 빌 수 있다.
- **규칙이 없는 경로**: 종합에 반영할 조건이 하나도 없으면 검증된 규칙이 없으니 NEEDS_REVIEW(NO_EVIDENCE)다(-272).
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
| MT-01 | — | 행복주택 + patch | 경로 10개. 청년 MATCH·1순위 ELIGIBLE, 대학생 NO_MATCH·INELIGIBLE, 규칙 없는 8경로 NEEDS_REVIEW. 내 신청 경로(대학생)를 지정해도 대표는 청년, n/m은 대학생 기준 0/1 |
| MT-02 | — | 행복주택 + patch | 청년·대학생 모두 NEEDS_INPUT → MATCH인 청년이 대표. 대학생 학업 상태를 경로 식별 칸으로 먼저 묻고, 공고 단위 물을 칸을 단계·경로 순서로 합친다 |

MT의 patch는 샘플에 비어 있는 유형 구분 조건(-270 M6)과 청년·대학생 공급 배정을 넣고, 1차 판정 불가인 청년 세대범위의 `applies_when`을 뺀다(각 파일 `note`).

U4-12(세대원 주택 소유)는 222 샘플 세 건에 "세대원 전원 무주택" 같은 필수 세대 규칙이 없어 231로 넘겼다.

## 검사

```sh
cd ai
uv run pytest tests/judgment
```

`tests/judgment/test_cases.py`가 검사하는 것:

- `base` + `patch`가 스키마 모델(`ExtractionResult`)을 통과하고, `request`·`expected`가 계약 모델을 통과한다
- 참조: 응답의 규칙·조항·경로·모집단위·세대원 id가 입력에 있고, `judged`가 요청·공고 버전과 같다
- 조건: 경로의 필수 규칙이 모두 실리고(가점 규칙은 빠짐), 순위 묶음·단계·등급·근거·충돌 묶음이 규칙과 같다. 미해결 규칙은 NEEDS_REVIEW이고 실패 사유가 사유에 있다. 빠진 칸은 요청에 정말 없다
- 결합: 조건별 결과 → 순위 묶음 → 경로 → 공고 대표를 U4 결합 규칙 + R1로 다시 계산한 값과 같다. 공고 대표 동점은 내 신청 경로 → 식별 MATCH → 공고 순서, n/m은 내 신청 경로(없으면 대표 경로)의 모집단위 기준이다(-270 D20·D23)
- 물을 칸: 확정 미충족 묶음과 NEEDS_REVIEW 조건의 칸, 지원 가능한 묶음보다 낮은 순위 묶음의 칸은 없고, 나머지 NEEDS_INPUT 조건의 빠진 칸은 모두 있다. 높은 순위 묶음부터 묻는다(-270 D15)
- 예상 순위: 경로 결과에 맞는 상태이고, 근거는 그 묶음에서 충족한 순위 부여 규칙이다
- 입력 기준 태그: PUBLIC_RECORD인 ENGINE 규칙이 확정됐을 때만 붙는다

- 파일: 1차 U4 10건과 MT 2건이 있고, 모든 파일 이름이 `U4-<두 자리>[R]` 또는 `MT-<두 자리>`다. 이 규칙만 지키면 파일을 더해도 테스트 코드를 고치지 않는다(238)

엔진 결과와의 비교는 두 곳이다. `tests/judgment/test_evaluate.py`(271)가 조건식 해석 결과를 정답 조건마다 비교하고, `tests/judgment/test_engine.py`(272)가 `judge()` 응답 전체를 「정답으로 보는 칸」으로 비교한다.

CI `ai-test`(`uv run pytest`)가 이 폴더의 정답 파일을 모두 돌린다(238). `test_engine.py`의 정답 비교는 다음과 같이 실패한다.

- 다른 칸마다 한 줄: `U4-07 / AT-M08-youth-general.conditions[R-M08-03].result: 정답 'NOT_MET', 결과 'MET'`. 길이가 다른 목록(경로·조건 수)은 id 목록을 통째로 보인다
- 바탕 샘플 + patch의 `notice_version.schema_version`이 엔진 `SCHEMA_VERSION`과 다르면 건너뛰지 않고 실패한다: `U4-01: schema_version 1.4 ≠ 엔진 1.5`. 스키마를 올리면 정답 파일도 함께 고친다
