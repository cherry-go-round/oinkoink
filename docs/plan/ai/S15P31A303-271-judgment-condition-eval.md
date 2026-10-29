# S15P31A303-271 — 판정 엔진 조건식 해석 구현

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-271
- 브랜치: `feat/S15P31A303-271-judgment-condition-eval` (develop에서 땀)
- 설계: -270 [판정 엔진 내부 설계](S15P31A303-270-judgment-engine-design.md)(MR !32, 10/29 develop 머지). 이 계획서의 D 번호는 그 문서의 결정 번호다
- 완료 기준:
  - [ ] `ai/src/oinkoink_ai/judgment`에 조건식 해석 모듈
  - [ ] U4 정답 10건의 조건별 결과·사유·대표 사유가 정답과 같다(pytest)
  - [ ] 리뷰와 develop Merge

## 왜 필요한가

판정 엔진 3절 단계 중 2단계(조건 계산)다. 규칙 하나의 조건식을 사람 스냅샷·공고·판정일로 계산해 결과 5종·사유·빠진 칸을 낸다. -272(결합·물을 칸·예상 순위·경로 식별)가 이 결과를 그대로 받아 쓴다. -272의 경로 식별(D22)도 `type_condition`을 같은 해석기로 계산하므로, 해석기는 규칙이 아니라 조건식(`Expr`) 단위로도 부를 수 있어야 한다.

## 범위 — -271과 -272의 경계

| -271 (이 티켓) | -272 |
|---|---|
| 조건식 → 결과 5종 + 사유 + 빠진 칸 + 읽은 칸 | `Condition` 계약 모델로 옮기기, `display`(사유 문구 재료, D18) |
| 규칙 1개 → 규칙 평가 결과(결과·사유·대표 사유·빠진 칸·근거 조항·counted·표기 태그) | 순위 묶음·경로·공고 대표 결합(R1, D16·D20~D24) |
| 경로에 적용되는 규칙 고르기(D29)와 같은 `conflict_group` 묶음 처리(D7·D11) | 물을 칸(D15·D24), 예상 순위(D21), `engine.py`·`NoticeBundle` |
| 규칙 상태 덮기(D10), 확정도 NEEDS_REVIEW(D12) | 182 정답의 USER_INPUT 쪽 INPUT_BASED 태그 빼기(-270 Q3) |

엔진 공통 원칙(-270 4절)을 따른다: DB·네트워크·시계에 닿지 않고, 오늘 날짜는 `judge_date`만 쓰며, 모르는 입력은 예외 대신 NEEDS_REVIEW(UNSUPPORTED)를 낸다.

## 할 일 — 파일 단위

모두 `ai/src/oinkoink_ai/judgment/` 아래다. 파일 나눔은 -270 4절 표를 따른다.

- `values.py`: 값 4종 — 있음 / 빠짐(FIELD_MISSING + 칸 이름) / 모름(USER_UNKNOWN + 칸 이름) / 판정 불가(표 밖·단위 다름·미지원 피연산자 등, 사유 코드 1개). 판정 불가는 구현 중 추가: 피연산자 단계에서 UNSUPPORTED·BASE_DATE_UNKNOWN을 값으로 넘기기 위해서다. 칸 이름 표기는 182 README대로 본인 `monthly_income`, 세대원 `M1.monthly_income`
- `context.py`: 판정 맥락 — `ExtractionResult` + `DetailRequest`(사람 스냅샷·`selected`·`points_selected`·`self_check_answers`) + `judge_date`. 본인·세대원 값 찾기(키 없음 = 빠짐, `unknown_fields` = 모름. 0과 미입력을 섞지 않음), 공고일, 세대범위·값참조표 id로 찾기
- `household.py`: 세대범위 → 세대원 목록. 관계(SELF·PARENT·STEP_PARENT …)로 고르고 구성원 조건을 같은 해석기로 계산한다. 조건이 빠짐·모름이면 "포함 여부 모름" → 그 세대범위를 쓰는 조건은 NEEDS_INPUT, 구성원 조건 칸을 빠진 칸으로(D4). `applies_when`은 1차에 다루지 않는다(U4에 없음, 만나면 UNSUPPORTED). `exceptions`는 원문 메모(`source_label`)뿐이고 예외 내용은 규칙 조건식에 이미 들어 있어 읽지 않는다(구현 중 정정: 제주 샘플 세대범위에 있어 UNSUPPORTED로 두면 U4가 깨짐). 구성원 조건이 모름이면 D2와 맞춰 NEEDS_REVIEW(USER_UNKNOWN)로 둔다
- `operands.py`: 피연산자 13종 → 값
  - `user`·`member`·`const`·`notice`(공고일)·`context`(`apply_date` = `judge_date`)·`selected`·`points_selected`
  - `agg`(sum·max·min, 한 세대원이라도 빠지면 빠진 세대원 칸 모두 적고 NEEDS_INPUT, D3), `derived`(`household_size` = 세대범위 인원)
  - `lookup`(축 값으로 칸 찾기. 축 값 빠짐 → NEEDS_INPUT, 표 밖 → NEEDS_REVIEW(UNSUPPORTED), D8)
  - `date_diff`(만 나이·개월·일, 생일이 지났는지까지 본 내림, D6)
  - `unit_attr`·`doc_state` → NEEDS_REVIEW(UNSUPPORTED)(D19, -275에서)
  - 단위: 변환하지 않는다. 양쪽 모두 단위가 있는데 다르면 NEEDS_REVIEW(UNSUPPORTED)(D9)
- `evaluate.py`
  - 노드 7종: `cmp`·`between`(양 끝 포함)·`in`·`all`·`any`·`not`·`quantify`. 결과 합치기는 D1(`all`: NOT_MET > NEEDS_INPUT > NEEDS_REVIEW > MET, `any`: MET > NEEDS_INPUT > NEEDS_REVIEW > NOT_MET, `not`: MET↔NOT_MET만). 사유·빠진 칸은 결과를 낸 쪽 것만 모은다. `quantify`는 세대원마다 `all`/`any`, 세대원 0명이면 `all` → MET·`any` → NOT_MET(D5)
  - 비교에 빈 값: 빠짐 → NEEDS_INPUT(FIELD_MISSING), 모름 → NEEDS_REVIEW(USER_UNKNOWN), 둘 다면 빠짐 우선(D2)
  - 규칙 1개 평가: 기준일 고르기(D7: `notice` → 공고일, `const` 날짜, `context.apply_date` → `judge_date` + TODAY_APPLY) → 규칙 상태 덮기(D10: ① method UNSUPPORTED ② UNRESOLVED + `failure_reasons` ③ SELF_CHECK 답 YES → MET / NO → NOT_MET / UNKNOWN → NEEDS_REVIEW(USER_UNKNOWN) / 없음 → NEEDS_INPUT(ANSWER_MISSING), 선택형(CHOICE) 답은 1차 UNSUPPORTED ④ 나머지 계산. ①②도 조건식을 계산해 사용자 쪽 사유를 함께 모음) → 확정도 NEEDS_REVIEW 규칙의 MET를 NEEDS_REVIEW(NO_EVIDENCE)로(D12, -270 Q2 임시)
  - 대표 사유: 사용자 쪽 > 공고 원문 쪽 > 시스템 쪽, 같은 쪽이면 앞의 것(`contract.REASON_SIDE`)
  - 해당 없음(D5): 규칙의 세대범위가 0명이고 조건식이 그 세대범위만 읽으면 NOT_APPLICABLE
  - 경로의 규칙 목록 평가: 규칙 고르기(D29: 그 경로 규칙 + 공고 공통 규칙, 가점·감점 효과는 뺌 D13) → 규칙마다 평가 → 같은 `conflict_group` 묶음 처리(D11·D7: 결과가 모두 같으면 CONFLICT_SAME_RESULT, 다르면 모두 NEEDS_REVIEW — 묶음 안 기준일(`base_date`)이 서로 다르면 BASE_DATE_UNKNOWN, 아니면 CLAUSE_CONFLICT. 확정 결과끼리 다르지 않고 NEEDS_INPUT 등이 섞였으면 그대로 둔다) → `counted`(D13)
  - 표기 태그(D14): SELF_ANSWER, CONFLICT_SAME_RESULT, TODAY_APPLY, INPUT_BASED(Q3대로 `fact_source = PUBLIC_RECORD`인 ENGINE 규칙이 MET·NOT_MET일 때만)
- `__init__.py`: 밖에서 쓸 이름만 내보낸다(경로 규칙 평가 함수, 결과 타입)
- `ai/tests/judgment/test_evaluate.py`
  - U4 10건: 정답의 조건마다 `result`·`reasons`·`main_reason`·`counted`·`scope_unit`·`evidence_clause_ids`가 같고, `missing_fields`는 집합으로 같다. `tags`는 INPUT_BASED를 빼고 비교(열린 질문 1)
  - 단위 테스트: U4에 없는 노드·피연산자(`not`·`in`·`context`·`selected`·`points_selected`), D1 섞임, D3 합계 일부 빠짐, D4 구성원 조건 빠짐, D5 세대원 0명, D6 생일 전후 만 나이, D8 표 밖, D9 단위 다름, D11 충돌 결과 다름, D12, `unit_attr`·`doc_state` → UNSUPPORTED
  - 182 정답 테스트(`test_cases.py`)의 `build_case_input`(patch 입히기, 10줄)은 새 테스트에 같은 규칙으로 둔다. 구현 중 정정: `--import-mode=importlib`라 테스트 파일끼리 import할 수 없고, 182 테스트 파일을 고치지 않기 위해서다
- `ai/tests/fixtures/judgment_cases/README.md`: 「검사」절에 `test_evaluate.py`가 조건별 결과를 본다는 한 줄 추가
- 함수 이름은 `docs/conventions/ai/function-naming.md`를 따른다(예: `evaluate_expr`, `evaluate_rule`, `list_track_rules`, `list_scope_members`). 판정 단계 동사 `evaluate`가 표에 없으니 결과 문서에 이유를 적는다
- 경로 식별(D22)용으로 `evaluate_expr`(조건식 단위 계산)과 `list_used_fields`(조건식이 읽는 사람 칸)를 함께 내보낸다

## 검증 — 단계 → 확인 방법

- U4 10건 조건별 결과 → `cd ai && uv run pytest tests/judgment` 통과
- 손 계산과 맞는지 → U4-07(합계 빠짐), U4-21(충돌 같은 결과), U4-23(UNRESOLVED), U4-24(사유 2개, 대표 USER_UNKNOWN)를 결과 문서에 한 줄씩 따라 적는다
- 범위 밖 입력이 예외를 내지 않음 → 단위 테스트(`unit_attr`·`doc_state`·표 밖·단위 다름)가 NEEDS_REVIEW(UNSUPPORTED)
- 저장소 검사 → `cd ai && uv run ruff check . && uv run ruff format --check . && uv run pytest` (CI 설정에서 실제 명령을 다시 확인하고 쓴다)

## 하지 않을 것

- 결합·물을 칸·예상 순위·경로 식별·`engine.py`·`NoticeBundle`·`display`(-272)
- 가점 계산, `unit_attr`·`doc_state` 실제 계산(-275), 0단계 걸러내기·라우트(-273), DB 로더(-276)
- 계약(`contract.py`)·스키마 모델(`schema/`)·182 정답 JSON 수정. 고칠 곳이 보이면 결과 문서에 적고 해당 티켓으로 넘긴다
- 2차로 미룬 것: 합계 일부 빠짐인데 이미 기준 초과면 NOT_MET(D3), ALL_CASES_SAME, 지역별 값(D27·M3), 이력 조건(HISTORY_NOT_SET)

## 열린 질문 (10/29 지영: 셋 다 추천안으로 확정)

1. **태그 비교 범위**: 182 정답은 USER_INPUT 규칙에도 INPUT_BASED를 붙였고(-270 Q3), 고치는 일은 -272다. 이 티켓 테스트는 INPUT_BASED만 빼고 태그를 비교하는 안을 추천한다. (대안: 182 정답을 이 티켓에서 먼저 고친다)
2. **세대원 0명을 "없음 확인"으로 볼지**: 계약에 "세대원 입력 완료" 칸이 없다. 1차는 요청의 `members` 목록을 Java가 확정해서 보낸 것으로 보고, 해당 관계가 0명이면 D5대로 계산하는 안을 추천한다. U4 10건에는 없는 경우다
3. **충돌 묶음 안에 NEEDS_INPUT이 섞일 때**: D7(기준일)은 "한 후보라도 NEEDS_INPUT이면 NEEDS_INPUT"이고 D11(조항 충돌)은 정하지 않았다. 확정된 결과끼리 다르면 NEEDS_REVIEW, 그렇지 않고 NEEDS_INPUT이 있으면 NEEDS_INPUT으로 둘 다 같게 처리하는 안을 추천한다(물어서 풀릴 수 있으므로)
