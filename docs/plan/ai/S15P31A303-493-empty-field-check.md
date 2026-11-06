# S15P31A303-493 — 화면·판정이 읽는 추출 칸의 빈 칸 점검과 null 기준 정리

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-493
- 브랜치: `fix/S15P31A303-493-empty-field-check`
- 완료 기준:
  - [ ] BE·FE·판정 엔진이 실제로 읽는 추출 칸 목록을 정한다(API 명세와 코드 기준)
  - [ ] 공개 공고마다 그 칸의 빈 칸 보고를 만든다(공고·객체·칸·건수)
  - [ ] 원문에 값이 있다는 신호가 있는데 빈 칸을 표시하고, 표본을 원문과 대조해 「원래 없음」과 「놓침」으로 나눈다
  - [ ] `schedule_pattern`을 추출된 일정 항목으로 코드에서 채운다. 정할 수 없으면 비워 두고 이유를 남긴다
  - [ ] 놓친 칸 중 코드로 채울 수 있는 것은 후속 티켓으로, 지시를 고쳐야 하는 것은 크레딧 예상과 함께 정리한다
  - [ ] null이 될 수 있는 칸과 그 의미(원문 없음·개별 안내·모름)를 FE-BE API 명세에 적고 BE와 맞춘다
  - [ ] 결과 문서 작성, 리뷰와 develop Merge

## 왜 필요한가

492에서 공주 모집단위 지역이 원문에 있는데도 비어 지역 필터가 동작하지 않았다. BE 리더가 「이렇게 비는 값은 null 체크를 해야 하지 않냐」고 물었다. 다른 칸도 같은 일이 있을 수 있다.

11/06 공개 9건 재생본(`shim/2026-11-06/492-run/*/out/extraction-result.json`, 492 반영 뒤 최신 코드)에서 빈 칸을 세면 101개 칸이 한 번 이상 비어 있다. 대부분은 원래 선택 칸이다(예: `doc_requirement.copies`, `rule.points_item`). 화면·판정이 읽을 법한 칸만 추리면 다음과 같다.

| 칸 | 빈 수 | 공고 | 첫 짐작 |
| --- | --- | --- | --- |
| `notice_version.schedule_pattern` | 9/9 | 전부 | 추출 코드가 채우지 않음. BE 188 중복신청 대조가 읽는다 |
| `recruit_group.total_units` | 6/9 | 제주·청년전세·SH·전북·든든·정선 | 물색형·호별형은 원래 없을 수 있음 |
| `rent_condition.exclusive_area_m2` | 16/61 | 제주·청년전세·SH·전북·든든·정선·익산 | 섞임 |
| `rent_condition.deposit`·`monthly_rent` | 6/61·9/61 | 청년전세·전북·든든·제주 | 전세임대는 지원 한도라 원래 없을 수 있음 |
| `selection_method.rank_mode` | 15/20 | SH·김제·정선·익산 | 섞임 |
| `apply_track.type_condition` | 12/20 | 전부 | 신청 경로가 하나뿐이면 원래 없음 |
| `recruit_unit.sido`·`sigungu` | 4/47·5/47 | 청년전세·든든·전북 | 「광역시」「기타 도」「전체」. 492에서 모름으로 남김 |
| `schedule_item.ends_at` | 20/44 | 여러 건 | 하루짜리 일정은 원래 없음 |

`schedule_pattern`은 API 명세에도 「스키마 칸만 있고 추출 코드가 채우지 않아서 쓰지 않는다」고 적혀 있다(B 신청 기록 `statusFlow`). 그런데 188 `JdbcMultipleApplicationReviewQuery`는 이 칸을 읽는다. 비어 있으면 「신청할 때 서류를 내는」 공고의 신청 완료를 서류 제출로 보지 못한다. 지금 서류 제출 제한(`DOC_SUBMITTED`)이 있는 공고는 제주뿐이라 당장 틀린 안내는 없다.

## 할 일 — 파일 단위

### 1. 읽는 칸 목록

- BE: `backend/src/main/java`의 SQL에서 `housing.*` 열과 `payload_json` 키를 모은다. 지금 확인된 `payload_json` 키는 `title`·`product_key`·`supply_frame`·`schedule_pattern`·`deposit`·`monthly_rent`·`rent_structure`·`value_status`·`effect`·`topic_code`·`allocation_group_id`·`source_label` 등 약 25개다.
- 판정 엔진: `ai/src/oinkoink_ai/judgment`가 읽는 모델 필드를 모은다.
- FE: `docs/api/notice-analysis-api.md` 응답 필드 중 추출 값에서 오는 것을 표시한다. FE 코드는 API 응답만 읽으므로 명세로 대신한다.
- 결과는 「객체.칸 → 읽는 곳(BE API·판정·FE 화면)」 표로 결과 문서에 둔다.

### 2. 빈 칸 보고

- `ai/src/oinkoink_ai/evaluation/empty_fields.py`(새 파일): 추출 결과 JSON 여러 개를 받아 1의 칸만 공고·객체·칸별 빈 수를 센다.
  - 빈 값은 `None`·`""`·`[]`·`{}`다.
  - 원문 신호를 함께 본다. 해당 머리글이 있는 표(예: 「전용면적」 「공급호수」)나 줄(「건설위치」)이 원문에 있으면 「신호 있음」으로 표시한다. 신호는 칸별로 몇 개만 둔다.
  - 출력은 마크다운 표다. 배치 뒤에 다시 돌릴 수 있게 저장소에 둔다.
- `ai/tests/evaluation/test_empty_fields.py`(새 파일): 빈 값 판정, 신호 표시, 읽지 않는 칸 제외를 시험한다.
- 9건에 돌린 결과와, 「신호 있음 + 빈 칸」 표본을 원문과 대조한 「원래 없음」·「놓침」 판정을 결과 문서에 둔다.

### 3. `schedule_pattern` 채우기

- `ai/src/oinkoink_ai/extract/schedule_pattern.py`(새 파일): `set_schedule_pattern(notice_version, schedule_items, doc_requirements)`가 값과 표시(`marks`)를 돌려준다. LLM은 부르지 않는다. 규칙은 위에서부터 차례로 본다.
  1. `supply_frame`이 물색형(`SEARCH`)이면 비워 둔다. BE `statusFlow`도 따로 `HOUSING_SEARCH`로 다룬다.
  2. 서류제출 대상 발표(`DOC_TARGET_ANNOUNCE`)가 있거나, 서류 제출(`DOC_SUBMIT`)이 당첨 발표(`WINNER_ANNOUNCE`)보다 앞이면 `DOCS_FIRST`.
     BE `statusFlow` 규칙 4·5와 같게 둔다. 「앞」을 비교하는 방법도 같게 한다.
  3. 서류 제출이 당첨 발표보다 뒤면 `WIN_FIRST`. **(11/06 구현 중 바꿈)** 「당첨 발표만 있으면」은 신청할 때 서류를 내는 공고(전북)와 섞여 뺐다.
  4. 서류 제출 일정이 없고 서류의 `doc_stage`가 모두 신청(`APPLY`)·계약(`CONTRACT`)이면 `DOCS_AT_APPLY`.
     **(11/06 원문 확인 뒤 더함)** 본문이 「서류제출 대상자」를 말하면 비운다. 김제·익산은 현장 신청은 접수 때, 인터넷 신청은 대상자로 확정된 뒤 서류를 낸다.
  5. 그 밖에는 비워 두고 이유를 표시한다.
  - 공주처럼 2와 4가 엇갈리면 2를 따른다. 공주 원문도 현장 신청은 접수 때 서류를 내지만, 인터넷 신청 일정이 따로 있다.
- `ai/src/oinkoink_ai/worker/pipeline.py`: `set_unit_locations` 옆에서 부른다.
- `ai/tests/extract/test_schedule_pattern.py`(새 파일): 규칙마다 시험한다.
- 9건에 넣으면 제주·SH·정선·공주는 `DOCS_FIRST`, 전북은 `DOCS_AT_APPLY`, 김제·익산·청년전세·든든은 비어 있다.

### 4. null 기준

- `docs/api/notice-analysis-api.md`: 1의 칸 가운데 null이 될 수 있는 칸마다 의미를 적는다.
  - 원문에 없음: 공고가 그 값을 말하지 않는다.
  - 개별 안내: 원문이 「개별 통보」「추후 안내」로 미룬다.
  - 모름: 원문에 있을 수 있지만 추출이 정하지 못했다.
  - 지금 스키마로 세 가지를 구별할 수 없는 칸은 「모름과 원문 없음을 구별하지 않는다」고 적는다.
- `schedule_pattern` 문단은 「AI가 채운다. 비어 있으면 일정 순서로 정한다」로 고친다.
- BE 리더에게 보낼 요약은 추천안만 적는다. BE의 null 처리 구현은 하지 않는다.

### 5. 후속 정리

- 놓친 칸 가운데 코드로 채울 수 있는 것은 후속 티켓 초안을 쓴다.
- 지시를 고쳐야 하는 것은 대상 공고 수와 크레딧 예상을 함께 적는다.

## 검증 — 단계 → 확인 방법

- 단위 시험 → `ai/`에서 `uv run pytest tests/evaluation/test_empty_fields.py tests/extract/test_schedule_pattern.py`, 그 뒤 `uv run pytest`
- 서식 → `uv run ruff check .`, `uv run ruff format --check .`
- 빈 칸 보고 → 9건 재생본에 `empty_fields`를 돌려 표를 만든다. 크레딧 0.
- `schedule_pattern` → 9건을 가짜 키로 다시 재생하고(크레딧 0) 값과 표시를 확인한다. 바뀐 칸이 `schedule_pattern`뿐인지 `492-run/compare.py`로 본다.
- 판정 영향 → 평가를 돌려 보고서가 그대로인지 확인한다. 판정 엔진은 `schedule_pattern`을 읽지 않는다.
- BE 영향 → 188 대조는 `DOC_SUBMITTED` 제한에만 `DOCS_AT_APPLY`를 쓴다. 9건 중 그 제한이 있는 공고는 제주(`DOCS_FIRST`)뿐이라 안내가 바뀌지 않는다는 것을 코드로 확인한다.

## 하지 않을 것

- 추출 지시 변경과 재호출(크레딧)
- 판정 엔진 변경
- BE의 null 처리 구현, DB 스키마 변경
- 새 차수 적재. 필요하면 결과를 보고 따로 묻는다(적재는 재현님)
- 인천논현(차수 0)과 QA 공고

## 열린 질문

- **빈 칸 보고 도구를 저장소에 둘지:** 추천은 `ai/src/oinkoink_ai/evaluation/empty_fields.py`로 두는 것입니다. 배치마다 다시 돌릴 수 있습니다. 한 번만 볼 거라면 shim 스크립트로 두고 결과만 문서에 남깁니다.
- **`schedule_pattern` 규칙 3:** 서류 `doc_stage`로 `DOCS_AT_APPLY`를 정합니다. `doc_stage`도 LLM 추출 값이라 틀릴 수 있습니다. 추천은 김제·익산·전북 원문을 확인하고 쓰는 것입니다. 원문과 다르면 규칙 3을 빼고, 그 공고들은 비워 둡니다.
- **BE와 맞추는 방법:** 추천은 명세에 기준을 먼저 적고 MR에서 BE 리더에게 보는 것입니다. 회의를 따로 잡지 않습니다.
