# S15P31A303-272 — 판정 엔진 결과 결합·물을 칸·예상 순위 구현

## 1. 머리말

- 티켓: [S15P31A303-272](https://ssafy.atlassian.net/browse/S15P31A303-272)
- 브랜치: `feat/S15P31A303-272-judgment-combine-ask-rank`
- 계획서: [S15P31A303-272-judgment-combine-ask-rank.md](../../plan/ai/S15P31A303-272-judgment-combine-ask-rank.md). 구현 중 바뀐 곳 4개를 "구현 중"으로 표시했다
- 설계: [S15P31A303-270 판정 엔진 내부 설계](../../plan/ai/S15P31A303-270-judgment-engine-design.md). D·C·M 번호는 이 문서의 번호다
- 한 줄 요약: `judge(NoticeBundle, DetailRequest) -> DetailResponse`를 완성했다. 엔진 단계 중 1(경로 식별)·3(순위 묶음)·4(경로 결과·예상 순위)·6(물을 칸)·7(공고 대표)과 사유 문구 재료(`display`)·판정 기준(`judged`)이 들어갔다. 계약 C1·C2·C4와 182 정답 수정을 함께 했다. U4 정답 10건과 새로 만든 여러 경로 정답 2건의 정답 칸이 모두 같다.

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/engine.py` (새 파일) | `judge`, `NoticeBundle`, `ENGINE_VERSION = "0.1.0"`, `judged` 채우기 |
| `ai/src/oinkoink_ai/judgment/identify.py` (새 파일) | 1단계 경로 식별(D22) |
| `ai/src/oinkoink_ai/judgment/combine.py` (새 파일) | 3·4·7단계: 순위 묶음(R1), 경로 결과, 모집단위(D20), 공고 대표 고르기(D23) |
| `ai/src/oinkoink_ai/judgment/rank.py` (새 파일) | 예상 순위(D16·D21) |
| `ai/src/oinkoink_ai/judgment/ask.py` (새 파일) | 6단계 물을 칸: 경로별(D15)과 공고 단위(D24) |
| `ai/src/oinkoink_ai/judgment/display.py` (새 파일) | `RuleEvaluation` → 계약 `Condition`, 사유 문구 재료(D18) |
| `ai/src/oinkoink_ai/judgment/contract.py` | C1 `AskField.purpose`, C2 `NoticeAskField`·`DetailResponse.fields_to_ask`, C4 `selected` 주석 |
| `ai/src/oinkoink_ai/judgment/__init__.py` | `judge`·`NoticeBundle`·`ENGINE_VERSION` 내보내기 |
| `ai/tests/judgment/test_engine.py` (새 파일) | 정답 12건 비교 + 단위 케이스 15개 |
| `ai/tests/judgment/test_cases.py` | 여러 경로·규칙 없는 경로·n/m(D20)·대표 동점(D23)·낮은 순위 칸 빼기(D15)·INPUT_BASED 범위(Q3)·식별 칸 |
| `ai/tests/judgment/test_evaluate.py` | INPUT_BASED 제외 없이 태그를 비교 |
| `ai/tests/fixtures/judgment_cases/U4-*.json` (10개) | INPUT_BASED 21건 빼기, `purpose`, 공고 단위 `fields_to_ask` |
| `ai/tests/fixtures/judgment_cases/MT-01.json`, `MT-02.json` (새 파일) | 행복주택 여러 경로 정답 2건 |
| `ai/tests/fixtures/judgment_cases/README.md` | MT 2건, C1·C2 칸, INPUT_BASED 범위, 규칙 없는 경로, 검사 목록 |

`evaluate.py`(-271)는 고치지 않았다.

## 3. 코드

### 흐름 (`engine.py`)

- 공고의 모든 경로마다 식별 → 조건 계산(-271) → 경로 결과 → 물을 칸 → 예상 순위를 돈다. 내 신청 경로는 판정 범위를 줄이지 않는다(D22·D30). 이 공고 버전에 없는 경로 id면 지정 없음으로 본다.
- `NoticeBundle`은 추출 결과, `judgment_enabled`, `has_published_revision`을 담는다. 두 bool은 0단계(-273)가 읽을 칸이라 이 엔진은 담아 두기만 한다.
- `judged.base_dates`는 평가한 규칙의 `base_date`를 종류별로 모은다. 공고일은 `NOTICE_DATE`, 신청일은 `APPLY_DATE`(`judge_date`), 상수 날짜는 `FIXED`다. `APPLY_DATE`가 있으면 `uses_apply_date`가 참이다. 계획서는 `RuleEvaluation`에 칸을 더하려 했는데, 규칙에서 바로 읽을 수 있어 -271 코드를 건드리지 않았다.

### 결합 (`combine.py`, R1·D16·D20·D23)

- 순위 묶음마다 AND 항목을 만든다. 항목은 공통 필수 조건, 그 묶음의 다른 필수 조건, 그리고 순위 부여 규칙 OR 묶음 하나다. 묶음 결과는 D1 순서(NOT_MET > NEEDS_INPUT > NEEDS_REVIEW > MET)다. `counted`가 거짓인 조건과 해당 없음은 뺀다.
- 묶음 대표 사유는 결과를 낸 항목의 대표 사유 중 사용자 쪽 > 공고 원문 쪽 > 시스템 쪽이다. 182 `test_cases.py`의 다시 계산하는 방식과 같다.
- 경로 결과는 묶음 중 최선이고, 같으면 높은 순위다. 순위가 없는 경로는 공통 조건만으로 하나를 만든다.
- **규칙이 없는 경로**(열린 질문 4)는 NEEDS_REVIEW(NO_EVIDENCE)다. 빈 AND가 지원 가능이 되는 것을 막는다.
- 모집단위는 그 경로에 공급 배정이 있는 모집단위다. 공고에 배정 행이 없으면 공고의 모집단위 전부다(D20).
- 공고 대표는 결과 순서 → 내 신청 경로 → 식별 MATCH → 공고 순서로 고른다. n/m은 내 신청 경로, 없으면 대표 경로의 모집단위로 센다.

### 예상 순위 (`rank.py`, D21)

순서대로 처음 맞는 것을 쓴다.

1. 경로가 INELIGIBLE이면 NONE
2. 순위 부여 규칙이 있으면 D16을 따른다. 지원 가능이면 RANKED이고, 근거는 그 묶음에서 충족한 순위 부여 규칙과 그 조항이다. 아니면 UNDETERMINED
3. 선정방식 행이 없으면 비움
4. 선정방식 `steps`에 RANK가 있으면 UNDETERMINED
5. `steps`에 LOTTERY가 있으면 LOTTERY
6. 그 밖은 NO_RANK_STEP

### 물을 칸 (`ask.py`, D15·D24)

- 묻는 조건: 결과가 INELIGIBLE이 아닌 묶음에서 NEEDS_INPUT 항목을 낸 조건이다. 그래서 확정 미충족 묶음, NEEDS_REVIEW 조건, MET이 있는 순위 부여 OR 묶음은 저절로 빠진다. 경로가 지원 가능이면 그 묶음보다 낮은 순위 묶음도 뺀다.
- 순서: ① 식별 칸(`TRACK_ID`) ② 순위 없는 공통 조건 칸(`ELIGIBILITY`) ③ 순위 묶음 칸(`RANK`, 높은 순위부터)이다. 같은 단계 안은 규칙 `source_order` 순서다.
- 같은 칸(kind·field·member_id, SELF_CHECK는 rule_id)은 처음 나온 자리에 한 번만 둔다. 근거 규칙은 합친다. 칸의 `scope_unit`은 쓰이는 묶음 중 가장 높은 순위이고, 공통 조건에도 쓰이면 비운다.
- 칸 꼴:
  - `M1.x` → MEMBER_FIELD
  - 신청 선택값 키(`house_type`·`recruit_unit`·`supply_class`) → SELECTED
  - 그 밖 → FIELD
  - SELF_CHECK 답 없음 → SELF_CHECK. 질문·답 형태·선택지는 규칙에서 꺼낸다
- 공고 단위 목록: 내 신청 경로가 있으면 그 경로 칸만이다. 없으면 식별이 MATCH·NEED_USER_INFO인 경로의 칸을 단계마다 경로 순서로 합치고 `apply_track_ids`를 단다.
- 식별 칸에는 근거 규칙이 없다. 그래서 계약에서 `for_rule_ids`를 `TRACK_ID` 칸일 때만 비울 수 있게 했다. 계획서에 없던 계약 변경이다.

### 사유 문구 재료 (`display.py`, D18·D31)

- `target`:
  - 세대범위 없음 → SELF
  - 본인이 들면 → HOUSEHOLD
  - 부모·계부모만이면 → PARENTS
  - 그 밖 → MEMBER

  U4 정답 85개 조건의 `target`과 같다.
- `member_ids`는 세대범위에 드는(또는 포함 여부를 모르는) 세대원이다.
- 비교가 하나(`cmp`·`between`)면 `user_value`·`threshold`·`base_date`를 채운다. 기준값 쪽(상수·값참조표·공고일·신청일)이 왼쪽이면 오른쪽으로 옮기고 부호를 뒤집는다. `user_value`는 -271 `resolve_operand`로 다시 읽은 계산값(만 나이·합계)이고, 빠짐·모름이면 비운다.
- `all`·`any` 바로 아래 비교는 `parts[]`로 낸다(field·agg·user_value·threshold·result). 비교와 묶음이 섞이면 비교만 낸다. 그 밖(`quantify`·`not`)은 대상·원문 표시만 채운다.
- 근거 조항은 조건이 규칙의 조항, 식별이 경로의 조항, 예상 순위가 근거 규칙 조항의 합이다(D31).

### 이름

`docs/conventions/ai/function-naming.md`를 따랐다.

| 동사 | 쓴 곳 |
| --- | --- |
| `identify_` | 식별 단계 |
| `evaluate_` | 결과 계산. -271과 같다(`evaluate_track_result`) |
| `build_` | 결과에서 응답 조각 만들기(`build_rank`·`build_condition`·`build_display`) |
| `list_` | 목록(`list_track_asks`·`list_notice_fields_to_ask`·`list_track_recruit_unit_ids`) |
| `pick_` | 하나 고르기(`pick_best_track_id`). -271 `pick_main_reason`과 같다 |

### 손으로 따라가 본 정답

| 케이스 | 따라가기 | 결과 |
| --- | --- | --- |
| U4-06R | 1순위 순위 부여 규칙 R-M08-05가 부모 수급 여부 빠짐으로 NEEDS_INPUT, R-M08-06·07은 NOT_MET → OR은 NEEDS_INPUT(R1, AND였으면 INELIGIBLE). 2순위 ELIGIBLE이 최선 | 경로 ELIGIBLE(RANK 2). 1순위가 더 높아 M1·M2 수급 여부를 묻는다 |
| U4-08 | 3순위 ELIGIBLE이 최선, 2순위 NEEDS_INPUT(부모 소득), 1순위 INELIGIBLE | RANKED 3(근거 R-M08-10). 2순위 칸만 묻는다 |
| U4-21 | 순위 묶음 없음, 공통 조건만 ELIGIBLE. 선정방식 행 없음(D21 ③), 공급 배정 행 없음 → 모집단위 4개 전부 | `rank` 비움, 4/4 |
| MT-01 | 청년: 1순위 서울 거주 MET → ELIGIBLE, 2순위 시군구 빠짐 NEEDS_INPUT이지만 더 낮아 묻지 않음. 대학생: R-SH428-02(학업 상태)·06(차량 0원) NOT_MET → 전부 INELIGIBLE. 나머지 8경로 규칙 없음 → NEEDS_REVIEW | 대표 청년. 내 신청 경로가 대학생이라 n/m = 0/1, 공고 단위 칸은 대학생 칸(없음) |

MT 2건은 처음 손 계산에서 청년 세대범위의 `applies_when`을 빠뜨렸다. -271이 이 조건을 판정 불가로 내서 엔진과 정답이 달랐고, 엔진 쪽이 설계대로였다. 그래서 patch로 `applies_when`만 빼서 정답을 다시 맞췄다(각 파일 `note`).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run pytest tests/judgment` | 162 passed. `test_engine.py` 27(정답 12 + 단위 15), `test_cases.py` 정답 12건 형식·결합 다시 계산, `test_evaluate.py` 조건 단위(INPUT_BASED 제외 없이) |
| `cd ai && uv run pytest` | 305 passed |
| `cd ai && uv run ruff check .` | All checks passed |
| `cd ai && uv run ruff format --check .` | 82 files already formatted |
| `cd ai && uv run python -m compileall -q src` | 성공 |
| 정답 JSON 고치기 전후 줄 끝 확인(`grep -lU $'\r'`) | 바뀐 파일 모두 LF |

- CI(`.gitlab-ci.yml`의 `ai-lint`·`ai-build`·`ai-test`)와 같은 명령이다.
- 단위 케이스:
  - D21 ③~⑥과 NONE
  - D22 식별 4종(경로 판정은 그대로, 정보 부족이면 식별 칸 1번)
  - D24·D30 내 신청 경로가 공고 단위 칸만 좁힘
  - 없는 경로 id 무시
  - D23 내 신청 경로 동점 우선
  - SELF_CHECK 답 없음 칸
  - D15 낮은 순위 칸 빼기
  - `display` 단일 비교·부분 합계·만 나이·부호 뒤집기
  - `judged` 기준일 3종
- 생략·실행 불가 항목: 없음.
- 최신 기준 브랜치 반영 여부: 10/29 작업 시작 때 `origin/develop`(1c046fe, -271 머지)에서 브랜치를 땄다. 검사 직전 `git fetch` 결과 `origin/develop`이 그대로여서 rebase는 필요 없었다.

## 5. 남은 것·위험

- **미충족 완료 기준**
  - 리뷰와 develop Merge(사람이 한다)
  - `judge()` 완성, U4 10건 통과, 여러 경로 2건·`display` 단위 테스트는 충족했다
- **계약 변경 공유**
  - C1·C2와 `for_rule_ids` 완화는 Java DTO(-274)에 영향이 있다
  - 열린 질문 3대로 MR을 올린 뒤 링크로 재현 확인을 받고 석호에게 알린다
- **남은 작업**
  - `judge_batch`·걸러내기(-273)
  - 가점·가점 칸·C3(-275)
  - `unit_attr` 모집단위별 결과(-275)
  - DB 로더(-276)
  - SP 3 → 5 조정(열린 질문 1, Jira에서 지영이 고친다)
- **위험**
  - 규칙 없는 경로를 NEEDS_REVIEW(NO_EVIDENCE)로 내는 것은 -270에 없던 결정이다(열린 질문 4). 추출이 경로 규칙을 공고 공통 규칙으로만 내는 공고라면, 경로 규칙이 없어도 공통 규칙이 있어 이 처리에 걸리지 않는다
  - 행복주택 샘플의 청년 세대범위는 `applies_when`(세대주 여부) 때문에 실제로는 판정 불가다. 1차에서 `applies_when`을 다루기 전까지 이 공고 청년 경로는 NEEDS_REVIEW로 나온다
  - 행복주택 샘플에는 청년·대학생 공급 배정이 없어서, 실제 샘플로는 그 경로의 n/m이 0/0이다. MT 정답은 patch로 배정을 넣어 확인했다. 추출에서 배정이 빠지는지 확인이 필요하다(재현)
  - 공고에 경로가 하나도 없으면 JUDGED 응답을 만들 수 없다. 0단계(-273)가 NOT_READY 등으로 걸러야 한다
- **전달 상태**: 커밋 3개(구현 1, 문서 2), push 후 develop 대상 MR을 올렸다. 판정 계약(공용 코드)을 바꿔 재현 승인 후 사람이 머지한다.
