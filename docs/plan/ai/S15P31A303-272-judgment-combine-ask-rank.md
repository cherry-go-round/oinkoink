# S15P31A303-272 — 판정 엔진 결과 결합·물을 칸·예상 순위 구현

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-272
- 브랜치: `feat/S15P31A303-272-judgment-combine-ask-rank` (develop 1c046fe에서 땀, -271 머지 포함)
- 설계: -270 [판정 엔진 내부 설계](S15P31A303-270-judgment-engine-design.md). D·C·M 번호는 그 문서의 결정·계약 변경안·메모 번호다
- 완료 기준(Jira 10/29 수정본):
  - [ ] `engine.py`의 `judge(NoticeBundle, DetailRequest) -> DetailResponse` 완성
  - [ ] U4 정답 10건의 정답 칸 전부 통과(pytest)
  - [ ] 여러 경로 정답 2건 통과, `display` 재료 단위 테스트
  - [ ] 리뷰와 develop Merge

크기: 큼. 엔진 단계 5개(1·3·4·6·7)와 판정 API 계약(`contract.py`) 변경, 182 정답 수정이 함께 들어간다.

## 왜 필요한가

-271이 규칙마다 결과(`RuleEvaluation`)를 낸다. 이것을 순위 묶음 → 경로 → 공고 대표로 합치고 물을 칸·예상 순위·근거 조항·사유 문구 재료를 붙여야 Java가 받을 판정 응답(`DetailResponse`)이 된다. 이 티켓이 끝나면 `judge()` 한 번으로 상세 판정 응답이 나오고, -273(라우트·걸러내기)·-275(가점)가 그 위에 붙는다.

## 범위 — 이 티켓과 앞뒤 티켓

| -271 (끝남) | -272 (이 티켓) | 뒤 |
|---|---|---|
| 조건식 → 규칙 결과·사유·빠진 칸·태그, 충돌 묶음, 경로 규칙 고르기(D29) | 1 경로 식별, 3 순위 묶음, 4 경로 결과·예상 순위, 6 물을 칸, 7 공고 대표, `Condition` 옮기기·`display`, `judged`, 계약 C1·C2·C4 | 0 걸러내기·라우트·`judge_batch`(-273), 5 가점·가점 칸·C3(-275), DB 로더(-276) |

## 할 일 — 파일 단위

모두 `ai/src/oinkoink_ai/judgment/` 아래다. 파일 나눔은 -270 4절 표를 따른다.

### 계약 (C1·C2·C4, -270 6절)

- `contract.py`
  - C1: `AskField`에 `purpose: Literal["TRACK_ID", "ELIGIBILITY", "RANK", "POINTS"]` 추가(필수 칸). 구현 중 추가: 경로 식별 칸은 규칙이 아니라 유형 구분 조건에서 나오므로 `for_rule_ids`를 `TRACK_ID`일 때만 비울 수 있게 했다(다른 목적은 여전히 1개 이상)
  - C2: `NoticeAskField(AskField)` + `apply_track_ids: list[str]`(1개 이상)를 두고, `DetailResponse.fields_to_ask: list[NoticeAskField] = []` 추가. 경로별 `tracks[].fields_to_ask`는 그대로
  - C4: `NoticeContext.selected` 주석에 신청 순위 키 `"rank"`를 적는다. 모델은 그대로(dict)
  - 모듈 머리말에 "-272에서 C1·C2·C4 반영"을 한 줄 적는다

### 엔진

- `engine.py` (새 파일)
  - `ENGINE_VERSION = "0.1.0"`
  - `NoticeBundle`(dataclass): `extraction: ExtractionResult`, `judgment_enabled: bool`, `has_published_revision: bool`. 지금은 테스트가 샘플 JSON으로 만든다. 두 bool은 담아 두기만 하고 읽는 것은 0단계(-273)다
  - `judge(bundle, request) -> DetailResponse`: 맥락 만들기 → 공고의 모든 경로마다 1~6단계(`my_apply_track_id`로 범위를 줄이지 않음, D22·D30) → 7단계 → `judged` 채우기
  - `judged`: `notice_version_id`, `rule_revision`(공고 버전·경로의 차수), `schema_version`, `engine_version`, `judge_date`, `profile_version`, `uses_apply_date`(TODAY_APPLY가 하나라도 있으면), `base_dates`(평가한 규칙들의 기준일 종류·날짜, 중복 제거). 구현 중 정정: 규칙의 `base_date`에서 바로 읽어 `evaluate.py`는 고치지 않았다
- `identify.py` (새 파일, 1단계, D22)
  - `identify_track(ctx, track, track_count) -> Identification`
  - `type_condition`을 `evaluate_expr`로 계산: MET·NOT_APPLICABLE → MATCH, NOT_MET → NO_MATCH, NEEDS_INPUT → NEED_USER_INFO(+`missing_fields`), NEEDS_REVIEW → NEED_NOTICE_CHECK. `used_fields` = `list_used_fields`
  - `type_condition`이 비면 경로가 1개일 때 MATCH, 2개 이상이면 NEED_NOTICE_CHECK
  - 근거 조항 = 경로의 `evidence_clause_ids`(D31)
- `display.py` (새 파일, D18)
  - `build_condition(evaluation, ctx) -> Condition`: `RuleEvaluation` → 계약 `Condition`(규칙의 `scope_unit`·`stage`·`grade`·`conflict_group`·근거 조항 그대로)
  - `build_display(rule, ctx) -> Display`: `subject_label`·`source_label`·`target`은 규칙·세대범위에서. 비교가 하나(`cmp`·`between` 1개)면 `user_value`(비교에 쓴 계산값: 만 나이·합계 등)·`threshold`(op·value·unit)·`base_date`. 비교가 여럿(`all`·`any` 아래)이면 `parts[]`. 세대원 대상이면 `member_ids`. 빠짐·모름이면 `user_value`를 비운다. 피연산자 값은 -271의 `resolve_operand`로 다시 읽는다(결과를 바꾸지 않는 읽기 전용)
  - 1차 범위 밖 꼴(`quantify`·`not` 등)은 `subject_label`·`source_label`·`target`만 채운다. 구현 중 정정: `all`·`any` 아래에 비교와 묶음이 섞이면 바로 아래 비교만 `parts`로 낸다
- `combine.py` (새 파일, 3·4·7단계, R1·D1·D13·D16·D20·D23)
  - 순위 묶음: `scope_unit`별로 같은 묶음의 ASSIGN_RANK 규칙끼리 OR → 그 값과 공통 필수 규칙(`counted` true, 순위 없음 + 그 묶음 순위 규칙 외 필수)을 AND. NOT_APPLICABLE·`counted` false는 빼고 본다. 조건 결과 → 경로 결과 대응: MET → ELIGIBLE, NOT_MET → INELIGIBLE, 나머지 같은 이름. 묶음 `main_reason`은 결과를 낸 조건들의 사유 중 대표
  - 경로 결과: 묶음 중 최선(ELIGIBLE > NEEDS_INPUT > NEEDS_REVIEW > INELIGIBLE), 같으면 높은 순위. 순위 묶음이 없으면 공통 조건만으로 하나. `best_scope_unit`·`main_reason`·`decisive_rule_ids`(그 묶음 결과를 낸 규칙)
  - 모집단위(D20): 경로에 공급 배정이 있는 모집단위, 공고에 배정 행이 없으면 경로의 모집단위 전부. 1차는 모집단위 결과 = 경로 결과
  - 공고 대표(D23): 경로 중 최선, 같으면 내 신청 경로 → MATCH 경로 → 공고 순서. n/m = 내 신청 경로(없거나 이 공고에 없는 id면 대표 경로)의 모집단위 중 ELIGIBLE 수 / 전체 수
- `rank.py` (새 파일, 4단계, D16·D21)
  - `build_rank(track_result, ...) -> Rank | None`: D21 순서대로 ① INELIGIBLE → NONE ② ASSIGN_RANK 규칙 있음 → D16(ELIGIBLE이면 RANKED + 충족한 ASSIGN_RANK 규칙과 그 근거 조항, 확정 묶음 없음 → UNDETERMINED) ③ 선정방식 행 없음 → `None` ④ `steps`에 RANK인데 순위 규칙 없음 → UNDETERMINED ⑤ LOTTERY → LOTTERY ⑥ 그 밖 → NO_RANK_STEP
- `ask.py` (새 파일, 6단계, D15·D24)
  - 경로별 `list_track_fields_to_ask`: 빼는 칸(NOT_MET 묶음, NEEDS_REVIEW 조건, 같은 묶음 ASSIGN_RANK 중 하나가 MET이면 나머지, 경로 결과 묶음이 ELIGIBLE이면 그보다 낮은 순위 묶음). 순서 ① 식별 칸(TRACK_ID) ② 순위 없는 공통 조건 칸(ELIGIBILITY) ③ 순위 묶음 칸(RANK, 높은 순위부터). 같은 묶음 안은 규칙 `source_order`, 같은 칸은 한 번(`for_rule_ids`에 합침). 꼴: 본인 FIELD, `M1.x` → MEMBER_FIELD + `member_id`, SELF_CHECK 답 없음 → SELF_CHECK(`rule_id`·`question`·`answer_type`·`options`를 규칙에서)
  - 공고 단위 `list_notice_fields_to_ask`: 내 신청 경로가 있으면 그 경로 칸만. 없으면 MATCH·NEED_USER_INFO 경로 칸을 단계 ①~③ 순으로, 같은 단계는 경로 순서로 합치고, 같은 칸(kind·field·member_id)은 한 번 + `apply_track_ids` 모두. `order`는 1부터 다시 매김
- `__init__.py`: `judge`, `NoticeBundle`, `ENGINE_VERSION` 내보내기 추가

### 테스트·정답

- `ai/tests/judgment/test_engine.py` (새 파일)
  - U4 10건 + 여러 경로 2건: `base`+`patch`로 `NoticeBundle`을 만들어 `judge()`를 돌리고 README 「정답으로 보는 칸」만 비교한다. 경로: `result`·`best_scope_unit`·`main_reason`·`scope_units`. 조건: `result`·`reasons`·`main_reason`·`tags`·`evidence_clause_ids`·`counted`·`scope_unit`. `fields_to_ask`(경로·공고 단위), `rank`, `notice`. 여러 경로 2건은 `identification`도 비교
  - 응답 전체가 계약 모델(`DetailResponse`)을 통과
  - 단위 테스트: D21 6갈래, D22 4결과 + 빈 `type_condition`(경로 1개·2개), D23 동점 고르기, D24 합치기·중복 칸·내 신청 경로, D15 빼는 칸 4종, D20 공급 배정 없음, `display` 재료(단일 비교·만 나이·합계 `parts`·세대원 `member_ids`·빠짐이면 `user_value` 비움), `judged`(`uses_apply_date`·`base_dates`)
  - `build_case_input`(patch 입히기)은 -271과 같은 이유(`--import-mode=importlib`)로 이 파일에도 둔다
- `ai/tests/judgment/test_evaluate.py`: 정답을 고친 뒤 INPUT_BASED 제외를 없앤다
- `ai/tests/judgment/test_cases.py`: `test_cases_exist` 목록에 여러 경로 2건 추가. 여러 경로에서 깨지는 검사가 있으면 경로마다 돌도록 고친다
- `ai/tests/fixtures/judgment_cases/U4-*.json` (10개)
  - USER_INPUT 규칙 조건의 INPUT_BASED 태그 빼기(-270 Q3, 21건)
  - `fields_to_ask[]`에 `purpose`(C1), 응답 맨 위 `fields_to_ask`(C2, 10건 모두 경로 1개라 경로 목록 + `apply_track_ids`)
- `ai/tests/fixtures/judgment_cases/MT-01.json`, `MT-02.json` (새 파일, 여러 경로 정답 2건)
  - 바탕 `happy-housing`(경로 10개, 규칙 있는 경로는 대학생 일반·청년 일반 2개). patch로 두 경로에 `type_condition`을 넣는다(샘플은 비어 있음, M6)
  - MT-01: 청년 MATCH·ELIGIBLE, 대학생 NO_MATCH·INELIGIBLE → 대표는 청년. 규칙 없는 8경로가 어떻게 나오는지도 정답에 적는다
  - MT-02: 두 경로 결과가 같거나 NEED_USER_INFO가 섞여 D23 동점·D24 합친 물을 칸을 보는 케이스
  - 구현 중 추가: 청년 세대범위에 `applies_when`(세대주 여부)이 있어 -271이 판정 불가로 낸다. 이 조건만 patch로 빼고, 샘플에 없는 청년·대학생 공급 배정 3행을 patch로 더했다(n/m 확인용)
  - 손으로 적은 정답이다(엔진 값을 복사하지 않음). 구체 사람 값은 샘플 규칙을 읽고 정한다
- `ai/tests/fixtures/judgment_cases/README.md`: 여러 경로 2건 행, C1·C2 칸, INPUT_BASED 범위(Q3), 「검사」절에 `test_engine.py`

### 문서

- `docs/plan/ai/S15P31A303-272-judgment-combine-ask-rank.md`(이 문서), `docs/result/ai/S15P31A303-272-judgment-combine-ask-rank.md`
- 함수 이름은 `docs/conventions/ai/function-naming.md`를 따른다. 판정 단계 동사는 -271과 같이 `evaluate`(계산)·`identify`(식별)·`build`(결과 → 응답 조각)·`list`(물을 칸 목록)를 쓰고 결과 문서에 적는다

## 검증 — 단계 → 확인 방법

- U4 10건 정답 칸 → `cd ai && uv run pytest tests/judgment/test_engine.py`
- 182 정답 수정 후 형식·결합 재계산 → `uv run pytest tests/judgment/test_cases.py tests/judgment/test_evaluate.py`(INPUT_BASED 제외 없이)
- 여러 경로 2건 → 같은 테스트. 결과 문서에 MT-01을 손으로 한 번 따라 적는다
- 손 계산 → U4-06R(R1이 결과를 바꿈), U4-08(ELIGIBLE 아래 묶음 칸만 묻기), U4-21(선정방식 없음 → `rank` 비움, 4/4)을 결과 문서에 한 줄씩
- 저장소 검사 → `cd ai && uv run ruff check . && uv run ruff format --check . && uv run pytest && uv run python -m compileall -q src`(CI `ai-build`와 같은 명령인지 다시 확인)

## 하지 않을 것

- 0단계 걸러내기(`gate.py`)·라우트·ERROR·`judge_batch`(-273). `NoticeBundle`의 두 bool은 담기만 한다
- 가점·가점 칸·`points`·계약 C3·서류 선별·`applies`(-275). `points`·`documents`는 비운다
- 모집단위마다 다른 결과(`unit_attr`, -275)
- DB 로더(-276), 스키마 모델(`schema/`) 수정
- 사유 문장·태그 문구(Java -251), 선정 방식 안내(ELG-06)
- -271 결과를 바꾸는 수정. `evaluate.py`는 기준일 노출처럼 읽기만 더하는 변경만 한다
- 2차로 미룬 것(ALL_CASES_SAME, D3 2차, 지역별 값, 이력 조건)

## 열린 질문 (10/29 지영: 넷 다 추천안으로 확정)

1. **티켓 나누기(Jira "7·8·9·10을 따로 나눌지 검토", M12)**: 한 티켓으로 하고 커밋을 나누는 안을 추천한다. 경로 식별(7)·`display`(8)·계약(9)이 없으면 `judge()`가 계약 모델을 통과하는 응답을 낼 수 없어 완료 기준 1이 막힌다. 커밋은 ① 계약 C1·C2·C4 + 182 정답 ② 엔진 ③ 여러 경로 정답 ④ 문서로 나눈다. 대신 SP를 3 → 5로 고치는 안. (대안: 10 여러 경로 정답만 따로 떼어 -238 쪽으로)
2. **여러 경로 정답 파일 이름**: U4 표 번호가 아니라서 `MT-01`·`MT-02`(multi-track)로 `judgment_cases`에 같이 두는 안을 추천한다. 182 형식 검사(`test_cases.py`)를 그대로 받는다
3. **C1 `purpose`를 필수 칸으로**: 182 정답을 같이 고치므로 필수로 둔다. Java DTO(-274)는 새 칸을 받아야 하니 석호에게 알린다. 재현 확인을 MR 전에 받을지, MR 올린 뒤 링크로 받을지
4. **규칙 없는 경로**: 행복주택 샘플 10경로 중 8경로는 규칙이 없다. 조건 0개 → 순위 묶음 없음 → 공통 조건만 AND(빈 AND = MET) → ELIGIBLE이 되어 버린다. 규칙이 하나도 없는 경로는 NEEDS_REVIEW(NO_EVIDENCE)로 내는 안을 추천한다(검증된 규칙으로만 지원 가능, 명세 4.5). -270에 없는 결정이라 확인이 필요하다
