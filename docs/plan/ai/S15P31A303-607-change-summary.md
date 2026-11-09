# S15P31A303-607 — 정정 새 버전 저장 때 정정 요약(change_summary) 만들기

## 티켓·완료 기준

- 티켓: [S15P31A303-607](https://ssafy.atlassian.net/browse/S15P31A303-607)
- 브랜치: `feat/S15P31A303-607-change-summary`
- 크기: 큼(새 비교 모듈, 배치 저장 연결, BE가 읽는 칸 모양)
- 완료 기준:
  - [ ] 새 버전을 저장할 때(원공고에 묶인 정정·같은 글 다시 받기) 직전 버전의 현재 규칙 차수 객체를 읽어, 일정·임대조건·공급·전환·자격 규칙·서류를 natural_key로 맞춰 추가·삭제·변경 항목(ChangeItem)을 만든다
  - [ ] 일정·금액은 전후 값(before·after)을, 자격·서류는 바뀐 개수(counts)와 근거 조항(evidence)을 남긴다. 삭제 항목의 근거는 직전 버전 조항이다
  - [ ] 문구·순서만 다르고 뜻이 같은 차이(조항 id·좌표·추출 흔들림)는 excluded_noise로 빼고, 바뀐 것이 없으면 NO_DIFF, 비교에 실패하면 FAILED로 저장한다. 요약 실패가 공고 처리 결과를 바꾸지 않는다
  - [ ] 같은 버전의 규칙 재추출(rule_revision만 변경)은 정정이 아니다. 요약을 만들지 않거나 정정과 구분한다(BE 602 결정 54·66과 맞춤)
  - [ ] 실제 정정 쌍(원공고↔정정 글) 2~3건으로 재생(크레딧 0)해 요약을 원문 신구대조표와 맞춰 본다. 쌍을 구하지 못하면 같은 공고의 객체를 바꾼 표본으로 시험한다
  - [ ] pytest·ruff, 결과 문서(BE 605가 읽을 항목 모양 예시 포함), 리뷰와 develop Merge

## 왜 필요한가

정정 글이 원공고의 새 버전으로 묶이지만(366·367·368) 파이프라인은 `change_summary`를 빈 목록으로 넘긴다. 그래서 BE 정정 요약 API(605)와 FE 09-1(214)·07-5(606)가 실제 데이터 없이 만들어지고 있다. 스키마(`ChangeSummary`·`ChangeItem`, ver1.5 P20), DDL(`housing.change_summary`), 저장(`_insert_change_summary`)·되읽기는 이미 있다. 만드는 코드만 없다.

기준은 스키마 4.8(결정 9)이다.

- 두 버전의 추출 결과를 `natural_key`로 맞춰 코드로 비교한다. LLM은 쓰지 않는다.
- 비교 대상과 화면 표시

  | 항목 | 비교 객체 | 화면 표시 |
  | --- | --- | --- |
  | 일정 | `schedule_item` | 값 전후 |
  | 임대조건 | `rent_condition` | 값 전후 |
  | 공급 배정 | `supply_allocation` | 값 전후. 한쪽에 행이 없으면 0(P19) |
  | 전환 기준 | `conversion_rule` | 값 전후 |
  | 신청자격 | 등급 필수 `rule`, `lookup_table`, `household_scope` | 개수 + 원문 |
  | 서류 | `doc_requirement` | 추가·삭제·변경 개수 + 서류명 |

- 근거 조항의 `text_hash`가 모두 직전 버전에 있는 객체는 값이 달라도 바뀐 항목으로 세지 않는다(LLM 재추출 차이).
- 조항 해시는 바뀐 조항 수를 세는 데만 쓴다.

162 PoC에서 확인한 함정은 두 가지다. 경로를 원문 표기로 키에 넣으면 같은 행이 추가·삭제로 갈리고, 표 해석이 흔들리면 가짜 변경이 생긴다. 지금 파이프라인의 `natural_key`는 경로 맞추기(221 P7) 뒤의 키라 앞의 문제는 줄어든다. 구현 때 실제 저장 결과로 다시 확인한다.

## 설계

### 어디서 만드나

`worker/batch.py`의 `_run_and_save`가 원공고(`original`)를 이미 알고 있다. 저장 함수를 감싸, 원공고가 있을 때만 저장 직전에 요약을 붙인다.

- 직전 버전: 같은 연결로 `get_extraction_result(conn, original.current_version_id)`를 읽는다. 공개된 현재 차수다.
- 새 버전: 저장하려는 `ExtractionResult`를 쓴다.
- `build_change_summary(previous, current)`로 요약을 만들고 `result.change_summary`에 넣은 뒤 저장한다.
- 이 경로는 원공고에 묶인 정정과 같은 글 다시 받기(366 SAME_POST)뿐이다. 버전 1 공고, 묶지 못한 정정, 규칙 재추출(같은 버전의 새 차수, 408 등 다른 진입점)은 지나가지 않는다. 그래서 재추출에는 요약이 생기지 않는다(완료 기준 4).
- 비교 중 예외가 나면 `FAILED` 요약(항목 없음)을 넣고 로그를 남긴다. 직전 버전을 읽지 못해도 FAILED다. 공고 저장·처리 상태는 그대로다.

### 비교 규칙(`build_change_summary`)

- **맞추기**: 객체 종류별로 `natural_key`가 같으면 같은 행이다. 한쪽에만 있으면 추가(ADDED)·삭제(REMOVED)다.
- **비교 칸**: 객체를 `model_dump`한 뒤 아래 칸은 뺀다. 남은 칸이 다르면 바뀜(CHANGED)이고, 다른 칸 이름을 `changed_fields`에 넣는다.
  - id 칸: `*_id`, `*_ids`
  - 근거: `evidence_clause_ids`, `source_clause_ids`
  - `natural_key`, `notice_version_id`
  - 원문 표기·순서: `source_label`, `source_text`, `subject_label`, `source_order`, `reason_text`, `amount_basis_note`, `formula_text`
  - 검증 상태: `validation_status`, `failure_reasons`

  id를 가리키는 칸(`household_scope_id` 등)은 버전마다 id가 달라서, 가리키는 객체의 `natural_key`로 바꿔 비교한다.
- **노이즈**: 바뀜·추가·삭제가 된 객체라도, 근거 조항의 `text_hash`가 모두 상대 버전 조항에 있으면 항목에서 빼고 `excluded_noise`에 둔다. 남기는 칸은 `object_kind`, `natural_key`, `change`, `reason: "SAME_EVIDENCE_TEXT"`다.
- **항목 모양**: 값을 보여 주는 종류(일정·임대조건·공급·전환)와 개수만 세는 종류(신청자격·서류)를 나눈다.

  | 종류 | `item_kind` | `value_shown` | `before`/`after` | `label` |
  | --- | --- | --- | --- | --- |
  | 일정 | SCHEDULE | true | 바뀐 칸만 `{칸: 값}`(예: `{"ends_at": "2026-10-24"}`) | `source_label` |
  | 임대조건 | RENT | true | 같음 | 주택형·적용 조건 |
  | 공급 배정 | SUPPLY | true | `{"units": n}`. 없는 쪽은 `{"units": 0}` | 주택형·신청 경로 |
  | 전환 기준 | CONVERSION | true | 같음 | 방향·적용 대상 |
  | 신청자격 | ELIGIBILITY | false | 없음, `recheck: true`, `affected_rule_ids` | `subject_label` |
  | 서류 | DOC | false | 없음 | 서류 `name` |

  - 신청자격은 등급 필수 규칙만 센다(4.8). 값참조표·세대범위가 바뀌면 그것을 쓰는 규칙을 `affected_rule_ids`에 넣는다.
- **근거**: 추가·바뀜은 새 버전 조항(`version_id = to`), 삭제는 직전 버전 조항(`version_id = from`)이다.
- **counts**: `eligibility_changed`(신청자격 항목 수), `doc_added`·`doc_removed`·`doc_changed`
- **changed_clause_count**: 새 버전 조항 가운데 `text_hash`가 직전 버전에 없는 수
- **상태**: 항목이 있으면 COMPUTED, 없으면 NO_DIFF(노이즈만 있어도 NO_DIFF), 예외면 FAILED
- **id**: `CS-{to 버전 id에서 NV- 뺀 것}-{from 버전 번호}`(예: `CS-LH-2015122300020981-2-1`)
- **차수**: `from_rule_revision`은 직전 버전의 공개 차수, `to_rule_revision`은 새 결과의 차수

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/extract/change_summary.py`(새 파일): `build_change_summary(previous, current) -> ChangeSummary`와 종류별 비교·노이즈·라벨. 이름은 `docs/conventions/ai/function-naming.md`를 따른다.
- `ai/src/oinkoink_ai/worker/batch.py`: `_run_and_save`의 저장 함수를 감싸 원공고가 있을 때 요약을 붙인다. 읽기·비교 실패는 FAILED 요약으로 둔다.
- `ai/tests/extract/test_change_summary.py`(새 파일)
  - 일정 날짜 바뀜(before·after), 공급 행 추가(0 → n)·삭제, 임대조건 금액 바뀜
  - 서류 추가·삭제·변경 개수, 등급 필수 규칙 바뀜(보조 규칙은 안 셈)
  - 근거 해시가 같으면 노이즈, 아무것도 안 바뀌면 NO_DIFF, 삭제 근거는 직전 버전, id만 다른 것은 바뀜이 아님
- `ai/tests/worker/test_batch.py`
  - 정정 글 저장 때 요약이 붙고, 직전 버전을 읽지 못하면 FAILED로 저장되며 공고는 SAVED인 테스트
  - DB 테스트: 원공고 → 정정 저장 뒤 `change_summary` 행과 되읽기
- `ai/src/oinkoink_ai/extract/README.md`·`worker/README.md`: 정정 요약 한 줄
- 문서: 이 계획서, `docs/result/ai/S15P31A303-607-change-summary.md`. 결과 문서에는 BE 605가 읽을 항목 모양 예시(JSON)를 넣는다.

## 검증 — 단계 → 확인 방법

- ai 폴더에서 `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest`. 로컬 `pg-test`로 `uv run pytest -m db`
- 실제 쌍 재생(크레딧 0)
  - 서버에는 버전이 둘 이상인 공고가 없다(11/09 확인, 23개 모두 버전 1).
  - 그래서 완료 기준의 대안대로, 서버에 저장된 결과(읽기 전용 `get_extraction_result`)를 직전 버전으로 두고, 객체를 바꾼 표본을 새 버전으로 만들어 요약이 기대대로 나오는지 본다. 예: 일정 날짜, 공급 호수 25 → 24 및 0 → 1, 서류 하나 추가, 같은 결과를 한 번 더(NO_DIFF).
  - 같은 서버 결과를 그대로 두 번 비교해, 버전과 상관없는 `natural_key`인지(가짜 추가·삭제 0) 본다.
  - 정정 글이 묶이면(내일부터 처리량이 늘어남) 그 쌍을 다시 재생하는 방법을 결과 문서에 적는다.
- LLM·Upstage 호출 없음

## 하지 않을 것

- LLM으로 요약 문장 만들기
- 원공고 없이 버전 1로 저장된 정정 글의 요약
- 지난 버전 쌍 일괄 채우기
- 162 PoC의 노이즈 ②(근거 쪽 PDF 글 비교): 배치에 쪽 PDF 글이 없다. 필요하면 후속 티켓
- 기관 변경사항 PDF(`change_note`) 연결
- BE 605·FE 화면

## 열린 질문

1. **before·after 모양**(추천 A)
   - A. 바뀐 칸만 담은 객체 `{"ends_at": "2026-10-24"}`. 칸이 여럿 바뀌어도 같은 모양이라 BE가 한 가지로 읽는다.
   - B. 스키마 예시처럼 값 하나면 그대로(`"2026-10-24"`), 여럿이면 객체. 모양이 둘이라 BE가 나눠 읽어야 한다.
   - BE 605(석호님)가 읽는 모양이라, A로 가면 결과 문서 예시로 공유하겠습니다.
2. **BE 602 결정 54·66**: 저장소 문서에서 찾지 못했습니다. 위 설계(재추출은 이 경로를 지나지 않아 요약 없음)가 그 결정과 맞는지 확인해 주세요. 다르면 알려 주시면 맞추겠습니다.
