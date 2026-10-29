# S15P31A303-271 — 판정 엔진 조건식 해석 구현

## 1. 머리말

- 티켓: [S15P31A303-271](https://ssafy.atlassian.net/browse/S15P31A303-271)
- 브랜치: `feat/S15P31A303-271-judgment-condition-eval`
- 계획서: [S15P31A303-271-judgment-condition-eval.md](../../plan/ai/S15P31A303-271-judgment-condition-eval.md)
- 설계: [S15P31A303-270 판정 엔진 내부 설계](../../plan/ai/S15P31A303-270-judgment-engine-design.md). D 번호는 이 문서의 결정 번호다
- 한 줄 요약: 판정 엔진 2단계(조건 계산)를 `ai/src/oinkoink_ai/judgment/`에 만들었다. 조건식 노드 7종, 피연산자 13종, 세대범위, 값참조표, 기준일, 규칙 상태, 충돌 묶음을 계산해 규칙마다 결과 5종·사유·대표 사유·빠진 칸·태그를 낸다. U4 정답 10건의 조건 85개가 정답과 같다.

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/values.py` (새 파일) | 값 4종(`Known`·`Missing`·`Unknown`·`Unjudgeable`), 조건 결과 `Outcome`, 대표 사유 고르기 |
| `ai/src/oinkoink_ai/judgment/context.py` (새 파일) | `JudgmentContext`(추출 결과 + 판정 요청), 사람(`Subject`) 값 읽기 |
| `ai/src/oinkoink_ai/judgment/household.py` (새 파일) | 세대범위 → 세대원(포함 / 포함 여부 모름) |
| `ai/src/oinkoink_ai/judgment/operands.py` (새 파일) | 피연산자 13종 → 값 |
| `ai/src/oinkoink_ai/judgment/evaluate.py` (새 파일) | 노드 계산, 규칙 평가 `RuleEvaluation`, 경로 규칙 고르기·평가, 충돌 묶음 |
| `ai/src/oinkoink_ai/judgment/__init__.py` | 위 공개 이름 내보내기 |
| `ai/tests/judgment/test_evaluate.py` (새 파일) | U4 10건 비교 + 단위 케이스 14개 |
| `ai/tests/fixtures/judgment_cases/README.md` | 「검사」절에 `test_evaluate.py` 한 줄 |
| `docs/plan/ai/…`, `docs/result/ai/…` | 계획서(구현 중 정정 3곳 표시)·이 문서 |

-272가 쓸 진입점은 다음과 같다.

```python
ctx = JudgmentContext.create(extraction, request)
evaluate_track_rules(ctx, apply_track_id) -> list[RuleEvaluation]  # 경로의 조건 목록(D29)
evaluate_expr(expr, ctx) -> Outcome                                # type_condition 식별(D22)
list_used_fields(expr) -> list[str]                                # 식별의 used_fields
```

`RuleEvaluation`은 `rule`, `result`, `reasons`, `main_reason`, `missing_fields`, `tags`, `counted`를 가진다. 계약 `Condition`으로 옮기기와 `display`는 -272 몫이다.

## 3. 코드

### 값과 결과

- 피연산자 값은 있음 / 빠짐 / 모름 / 판정 불가 넷이다. 계획서는 3종이었는데, 표 밖·단위 다름·`unit_attr`·공고일 미확정을 피연산자 단계에서 결과까지 넘기려고 판정 불가(사유 코드 1개)를 더했다.
- 값이 여럿 섞이면 빠짐 > 모름 > 판정 불가 순서로 하나를 고른다(D2). 빠짐이면 빠진 칸을 모두 모은다.
- 키가 없거나 값이 `None`이면 빠짐, `unknown_fields`에 있으면 모름이다. 0·`false`는 값이다.

### 노드 (D1·D2·D5·D6)

- `all`·`any`는 D1 순서로 합치고 결과를 낸 쪽의 사유·빠진 칸만 모은다. 그래서 세대원 한 명이 주택을 가졌다고 확정되면 나머지의 빠진 칸은 모이지 않는다(명세 4.5).
- `quantify`는 세대원 0명이면 `all` → MET, `any` → NOT_MET이다.
- 포함 여부 모름 세대원은 결과를 못 바꾸는 경우(`all`의 MET, `any`의 NOT_MET)만 그대로 두고, 아니면 구성원 조건의 빠진 칸으로 NEEDS_INPUT이다(D4).
- 비교 전에 값 종류를 맞춘다. 하나라도 날짜면 ISO 문자열을 날짜로 읽고, 종류가 다르면(숫자 vs 문자 등) 판정 불가다. 단위가 둘 이상 붙었는데 다르면 판정 불가다(D9). 사용자 칸에는 단위가 없어 상수·표 단위끼리만 비교된다.
- `date_diff`는 월 차이에서 일이 모자라면 1을 빼고, 년은 그 몫이다. 생일 전날이면 한 살 적다(D6).

### 규칙 (D5·D7·D10·D12·D13·D14)

- 순서: 조건식 계산 → 해당 없음 → 덮기 → 확정도.
- 해당 없음(D5): 조건식이 규칙의 세대범위만 읽고 그 세대범위가 0명이면 NOT_APPLICABLE이다. 본인 값도 읽는 규칙(예: R-M08-05)은 아니다.
- 덮기(D10): method UNSUPPORTED, UNRESOLVED의 `failure_reasons`, 기준일 문제(공고일 확정도 NEEDS_REVIEW → BASE_DATE_UNKNOWN)가 있으면 NEEDS_REVIEW로 덮는다. 계산에서 나온 사용자 쪽 사유는 앞에 남긴다. U4-24의 `[USER_UNKNOWN, UNSUPPORTED]`가 이렇게 나온다.
- 확정도(D12): NEEDS_REVIEW이고 충돌 묶음이 아닌 규칙의 MET은 NEEDS_REVIEW(NO_EVIDENCE)다. 사유 코드는 -270 Q2 임시다.
- SELF_CHECK 답: YES → MET, NO → NOT_MET, UNKNOWN → NEEDS_REVIEW(USER_UNKNOWN), 없음 → NEEDS_INPUT(ANSWER_MISSING). 선택형(CHOICE)은 어떤 선택지가 충족인지 스키마에 칸이 없어 1차는 판정 불가다.
- counted: REQUIRED이고 stage가 CONTRACT가 아니면 true다.
- 태그: SELF_ANSWER, INPUT_BASED(PUBLIC_RECORD인 ENGINE 규칙이 확정됐을 때만, -270 Q3), TODAY_APPLY(기준일이 신청일), CONFLICT_SAME_RESULT.

### 경로·충돌 묶음 (D7·D11·D29)

- 경로의 규칙은 그 경로 규칙 + 공고 공통 규칙이고, 가점·감점 효과 규칙은 뺀다.
- 같은 `conflict_group`의 결과가 모두 같으면 CONFLICT_SAME_RESULT를 단다.
- MET과 NOT_MET이 갈리면 모두 NEEDS_REVIEW다. 묶음 안 `base_date`가 서로 다르면 BASE_DATE_UNKNOWN, 아니면 CLAUSE_CONFLICT다.
- 그 밖(MET + NEEDS_INPUT 등)은 그대로 둔다. 물어서 풀릴 수 있기 때문이다(열린 질문 3).
- 계획서는 "기준일만 다른 규칙 행"을 조건식 비교로 가르려 했다. 그런데 기준일 후보는 조건식 안의 날짜 참조도 함께 달라질 수 있어 `base_date` 칸으로 가른다.

### 세대범위

- 관계로 사람을 고른다(SELF = 본인, 그 밖은 요청 `members`의 `relation`).
- 구성원 조건은 그 사람을 `member`로 두고 같은 해석기로 계산한다. MET → 포함, NOT_MET → 제외, NEEDS_INPUT → 포함 여부 모름(빠진 칸)이다.
- 구성원 조건이 모름이면 D2와 맞춰 NEEDS_REVIEW(USER_UNKNOWN)다. D4 문구는 "모름·빠짐 → NEEDS_INPUT"이지만, 사용자가 이미 모른다고 한 칸을 다시 묻지 않으려고 D2를 따랐다.
- `exceptions`는 원문 메모(`source_label`)뿐이라 읽지 않는다. `applies_when`은 판정 불가다. 계획서는 둘 다 UNSUPPORTED였는데, 제주 샘플 `HS-M08-self-parents`에 `exceptions`가 있어 그대로 두면 U4가 깨져서 고쳤다.
- 세대범위·값참조표를 못 찾으면 REF_UNRESOLVED다.

### 이름

- `docs/conventions/ai/function-naming.md`의 동사를 따랐다: `list_scope_members`, `list_track_rules`, `list_used_fields`, `find_scope`, `create`.
- 판정 단계 동사는 표에 없어서 `evaluate_…`(조건식·규칙 계산)와 `resolve_operand`(피연산자 → 값)를 썼다. 파이프라인 동사 `validate`(검증, 실패도 정상 결과)·`build`(저장 데이터에서 파생)와 뜻이 겹치지 않게 골랐다.
- `household.py`는 구성원 조건 계산에 `evaluate_expr`가 필요하다. 그런데 `evaluate.py`가 세대범위를 쓰므로, 순환 import를 피하려고 함수 안에서 import한다.

### 손으로 따라가 본 U4

| 케이스 | 규칙 | 따라가기 | 결과 |
| --- | --- | --- | --- |
| U4-07 | R-M08-09 | 본인+부모 소득 합계에 M1·M2 소득이 없음 → 합계가 빠짐(빠진 칸 둘) → `cmp` NEEDS_INPUT, `all` NEEDS_INPUT | NEEDS_INPUT, FIELD_MISSING, `M1.monthly_income`·`M2.monthly_income` |
| U4-21 | R-GN519-02·03 | 같은 `conflict_group`, 둘 다 생년월일 범위 MET, 확정도 NEEDS_REVIEW지만 충돌 묶음이라 D12를 건너뜀 | 둘 다 MET + CONFLICT_SAME_RESULT |
| U4-23 | R-M08-09 | 계산은 MET, UNRESOLVED·REF_UNRESOLVED로 덮음. 사용자 쪽 사유 없음 | NEEDS_REVIEW, [REF_UNRESOLVED] |
| U4-24 | R-M08-01 | `owns_house_self` 모름 → NEEDS_REVIEW(USER_UNKNOWN), method UNSUPPORTED로 덮음 | NEEDS_REVIEW, [USER_UNKNOWN, UNSUPPORTED], 대표 USER_UNKNOWN |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run pytest tests/judgment/test_evaluate.py` | 24 passed. U4 10건(조건 85개)의 결과·사유·대표 사유·근거 조항·counted·순위 묶음이 정답과 같음. 빠진 칸은 집합, 태그는 INPUT_BASED를 빼고 비교 |
| `cd ai && uv run pytest` | 258 passed |
| `cd ai && uv run ruff check .` | All checks passed |
| `cd ai && uv run ruff format --check .` | 75 files already formatted |
| `cd ai && uv run python -m compileall -q src` | 성공(CI `ai-build`와 같은 명령, rebase 뒤 실행) |

- 단위 케이스: D1 섞임, D2 빠짐·모름·0, `between`·`in`·`context`·`selected`·`points_selected`, D6 생일 전후, D3 합계 일부 빠짐, D4 구성원 조건 빠짐, D5 세대원 0명·해당 없음, D8 표 밖·축 값 빠짐, D9 단위 다름, `unit_attr`·`doc_state`, D12, SELF_CHECK 답 셋, TODAY_APPLY, D11·D7 충돌, `list_used_fields`
- 생략·실행 불가 항목: 없음
- 최신 기준 브랜치 반영: 작업 시작 때 develop(0c372fd)에서 브랜치를 땄고, 커밋 뒤 -270 머지가 들어온 `origin/develop`(f2fece1) 위로 rebase했다(충돌 없음). 표의 검사는 rebase 뒤 다시 실행한 결과다. 10/29 그 뒤 `git fetch`는 GitLab 502로 실패해 f2fece1 이후 변경은 확인하지 못했다. push 직전에 다시 확인한다

## 5. 남은 것·위험

- 미충족 완료 기준
  - 리뷰와 develop Merge
  - 모듈·U4 pytest 두 항목은 충족
- 남은 작업 (-272)
  - 182 정답의 USER_INPUT 쪽 INPUT_BASED 태그 빼기(-270 Q3). 그 뒤 이 테스트의 INPUT_BASED 제외를 없앤다
  - `RuleEvaluation` → 계약 `Condition` 옮기기와 `display`
  - SELF_CHECK 답 없음의 `missing_fields`는 비워 두었다. 물을 칸은 -272가 `rule_id`로 SELF_CHECK 칸을 만든다
- 남은 작업 (2차·다른 티켓)
  - 합계 일부 빠짐인데 이미 기준을 넘으면 NOT_MET(D3 2차)
  - 선택형 SELF_CHECK 판정
  - `applies_when`
  - `unit_attr`·`doc_state`(-275)
  - 지역별 값(D27·M3)
  - 이력 조건(HISTORY_NOT_SET)
- 위험
  - 세대원 0명을 "없음 확인"으로 본다(열린 질문 2). Java가 세대원 입력 전 상태에서 빈 `members`를 보내면 부모 규칙이 해당 없음·MET으로 나올 수 있다. 계약에 입력 완료 칸이 생기면 고친다
  - 단위 검사는 상수·표 단위끼리만 본다. 사용자 칸 단위는 필드 사전(M1)이 생긴 뒤 비교할 수 있다
- 전달 상태: 커밋 완료(구현 1개, 문서 2개). push·MR은 이 문서 커밋 뒤 진행, 머지는 사람이 한다
