# S15P31A303-607 — 정정 새 버전 저장 때 정정 요약(change_summary) 만들기

## 1. 머리말

- 티켓: [S15P31A303-607](https://ssafy.atlassian.net/browse/S15P31A303-607)
- 브랜치: `feat/S15P31A303-607-change-summary`
- 계획서: [S15P31A303-607-change-summary.md](../../plan/ai/S15P31A303-607-change-summary.md)
- 한 줄 요약: 배치가 정정 글을 원공고의 다음 버전으로 저장할 때(정정 묶기·GH 같은 글 다시 받기), 직전 버전과 `natural_key`로 비교한 정정 요약을 함께 저장한다. LLM을 부르지 않는다. 서버 저장 결과 3건(LH·SH·GH)으로 재생해 id만 다른 같은 내용은 NO_DIFF, 바꾼 값은 그 항목만 잡히는 것을 확인했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/change_summary.py`(새 파일) | `build_change_summary(previous, current)`, `create_failed_change_summary`. 종류별 비교·노이즈·라벨·개수 |
| `ai/src/oinkoink_ai/worker/batch.py` | `_run_and_save`의 저장 함수가 `_add_change_summary`를 거친다. 직전 버전이 있으면(`previous_version_id`) 읽어 비교하고 요약을 붙인다 |
| `ai/tests/extract/test_change_summary.py`(새 파일) | 제주 샘플을 직전 버전으로, id를 바꾼 사본을 고쳐 새 버전으로 쓴 7개 테스트 |
| `ai/tests/worker/test_batch.py` | 요약 붙이기, 직전 버전 못 읽음(요약 없음), 비교 실패(FAILED), 버전 1(요약 없음), DB 테스트(원공고 → 정정 저장 뒤 NO_DIFF 요약 되읽기) |
| `ai/src/oinkoink_ai/extract/README.md`, `ai/src/oinkoink_ai/worker/README.md` | 정정 요약 설명. worker README의 후보 순서 문장도 549에 맞게 고쳤다(549 때 빠뜨림) |

스키마·DDL·저장(`_insert_change_summary`)·되읽기는 그대로다.

## 3. 코드

### 어디서 만드나

- `_add_change_summary`는 저장할 결과의 `previous_version_id`가 있을 때만 동작한다. 배치에서 그런 결과는 원공고에 묶인 정정(367·368)과 GH 같은 글 다시 받기(366)뿐이다.
- 직전 버전은 같은 연결에서 `get_extraction_result`로 공개 차수를 읽는다. 읽기는 savepoint(`conn.transaction()`)로 감싸, 실패해도 바깥 저장 트랜잭션이 깨지지 않는다.
- 결과는 상황마다 다르다. 어느 경우에도 공고 처리 결과는 그대로다.

  | 상황 | 저장되는 요약 | 배치 요약 칸 |
  | --- | --- | --- |
  | 직전 버전을 읽지 못함 | 없음(직전 버전 행이 없으면 저장이 깨지므로) | `change_summary_skipped` |
  | 비교 중 예외 | FAILED(항목 없음) | `change_summary_failed` |
  | 한쪽이 FAILED 버전 | NOT_COMPUTED(전체가 추가·삭제로 보이는 것을 막음) | `change_summary_not_computed` |
  | 바뀐 것 없음 | NO_DIFF | `change_summary_no_diff` |
  | 바뀐 것 있음 | COMPUTED | `change_summary_computed` |

- 같은 버전의 규칙 재추출(408 재추출 등)은 이 저장을 지나지 않는다. 그래서 요약이 생기지 않는다. 행 키가 (식별자, `rule_revision`)이고 재추출은 같은 버전의 새 차수라는 결정 66(`schema/models.py` `ExtractedModel` 설명)과 맞는다.

### 비교 규칙(스키마 4.8)

- **맞추기**: 객체 종류별로 `natural_key`가 같으면 같은 행, 한쪽에만 있으면 추가·삭제다. 신청자격은 등급 필수 규칙(`grade = REQUIRED`)과 값참조표·세대범위만 본다.
- **비교 칸**: `model_dump(mode="json")`에서 아래 칸을 뺀다.
  - 자기 id, `notice_version_id`, `rule_revision`, `natural_key`
  - 근거(`evidence_clause_ids`·`source_clause_ids`)
  - 원문 표기·순서(`source_label`·`source_text`·`subject_label`·`source_order`·`display_order`·`reason_text`·`amount_basis_note`·`formula_text`·`self_check_question`·`conflict_group`)
  - 검증 상태(`validation_status`·`failure_reasons`)

  다른 객체를 가리키는 값(id)은 그 객체의 `종류:natural_key`로 바꾼다. 공고 버전 id(전환 기준 `applies_to.ref`)는 `notice_version`으로 바꾼다. 그래서 버전마다 id가 달라도 같은 내용은 같다.
- **노이즈**: 추가·삭제·바뀜이 된 객체라도 근거 조항의 `text_hash`가 모두 상대 버전 조항에 있으면 항목에서 빼고 `excluded_noise`에 둔다. 남기는 칸은 `object_kind`, `natural_key`, `change`, `reason: "SAME_EVIDENCE_TEXT"`다.
- **값 전후**: 일정·임대조건·공급·전환은 `value_shown: true`이고, `before`·`after`는 **바뀐 칸만 담은 객체**다(재현님 결정 A).
  - 추가·삭제면 종류별로 보일 칸을 담는다. 일정 `date_status·starts_at·ends_at`, 임대조건 `value_status·deposit·monthly_rent·exclusive_area_m2`, 공급 `units·waitlist_units`, 전환 `annual_rate·step_amount·limit`.
  - 공급의 없는 쪽은 `{"units": 0}`이다(P19).
- **신청자격·서류**: `value_shown: false`, 값 없음.
  - 신청자격은 `recheck: true`이고 `affected_rule_ids`를 단다. 규칙이면 그 규칙, 값참조표·세대범위면 그것을 쓰는 규칙이다.
  - 서류의 `label`은 서류 `name`이다.
- **근거**: 추가·바뀜은 새 버전 조항, 삭제는 직전 버전 조항(`evidence.version_id`)이다.
- **개수·조항 수**: `counts`(신청자격 항목 수, 서류 추가·삭제·바뀜), `changed_clause_count`(새 버전 조항 중 해시가 직전 버전에 없는 수).
- **id**: `CS-{새 버전 id에서 NV- 뺀 것}-{직전 버전 번호}`. 예: `CS-LH-2015122300020900-2-1`

### BE 605가 읽을 모양(재생 결과에서 발췌)

SH 311962 결과를 직전 버전으로 두고, 공고 기간 끝을 하루 미루고 공급 호수를 12 → 11로 바꾸고 새 경로 1호를 더한 사본과 비교했다.

```json
{
  "change_summary_id": "CS-SH-311962C-1-1",
  "notice_id": "N-SH-311962C",
  "from_version_id": "NV-SH-311962-1",
  "to_version_id": "NV-SH-311962C-1",
  "from_rule_revision": 1,
  "to_rule_revision": 1,
  "status": "COMPUTED",
  "changed_clause_count": 2,
  "counts": {"eligibility_changed": 0, "doc_added": 0, "doc_removed": 0, "doc_changed": 0},
  "items": [
    {
      "item_kind": "SCHEDULE", "object_kind": "schedule_item", "natural_key": "NOTICE|ALL",
      "from_object_id": "SI-f3d08da4-B01-01", "to_object_id": "SI-f3d08da4-B01-01",
      "change": "CHANGED", "label": "공고기간", "value_shown": true,
      "before": {"ends_at": "2026-11-12"}, "after": {"ends_at": "2026-11-13"},
      "changed_fields": ["ends_at"], "recheck": false, "affected_rule_ids": null,
      "evidence": {"version_id": "NV-SH-311962C-1", "clause_ids": ["C-f3d08da4-0008"]}
    },
    {
      "item_kind": "SUPPLY", "object_kind": "supply_allocation",
      "natural_key": "구로구 도전숙 (경인로 70)|구로구|전체|GENERAL|GENERAL|DEFAULT",
      "change": "CHANGED", "label": "전체 일반공급", "value_shown": true,
      "before": {"units": 12}, "after": {"units": 11}, "changed_fields": ["units"]
    },
    {
      "item_kind": "SUPPLY", "object_kind": "supply_allocation", "change": "ADDED",
      "from_object_id": null, "label": "전체 일반공급", "value_shown": true,
      "before": {"units": 0}, "after": {"units": 1, "waitlist_units": null}
    }
  ],
  "excluded_noise": []
}
```

- 신청자격·서류 항목은 `before`·`after`가 `null`이고, 화면은 `counts`와 `label`·`evidence`로 「신청자격 n개 항목 변경 · 원문」, 「서류 추가 n · 삭제 n · 변경 n + 서류명」을 만든다.
- NO_DIFF·NOT_COMPUTED·FAILED는 `items`가 빈 목록이다. NO_DIFF 화면은 4.8의 「정정사유 원문 + 세부 변경 내용은 원문에서 확인」이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`(ai) | 통과 |
| `uv run pytest -q`(ai 전체) | 1810 passed, 50 skipped(DB 테스트) |
| 로컬 `pg-test`에서 `TEST_DATABASE_URL=… uv run pytest -m db -q` | 50 passed. 새 DB 테스트: 원공고 → 정정 저장 뒤 버전 2에 NO_DIFF 요약(항목 0, 바뀐 조항 0), 버전 1에는 요약 없음 |
| 서버 저장 결과를 읽기 전용(`get_extraction_result`)으로 받아 로컬 재생: 같은 결과 5건을 자기 자신과 비교 | 모두 NO_DIFF, 항목 0, 노이즈 0 |
| 같은 내용에 id만 바꾼 사본 비교(LH 20981, SH 311962, GH 845) | 모두 NO_DIFF, 항목 0, 노이즈 0. 처음에 전환 기준의 `applies_to.ref`(공고 버전 id)가 가짜 바뀜으로 나와 버전 id도 맞추게 고쳤다 |
| 일정·공급·서류를 바꾸고 근거 조항 해시도 바꾼 사본 비교(위 3건) | 바꾼 항목만 나옴. LH: 일정 1 + 서류 추가 1, SH: 일정 1 + 공급 바뀜 1 + 공급 추가 1(0 → 1), GH: 일정 1 + 서류 추가 1 |
| 본문이 비슷한 다른 공고 둘(LH 20981 ↔ 20980) 비교 | COMPUTED 26항목, 노이즈 49건. 근거 글이 같은 객체 49건이 빠지는 것을 확인 |

- 실제 정정 쌍(원공고 ↔ 정정 글)은 서버에 아직 없다(11/09, 23개 공고 모두 버전 1). 그래서 완료 기준의 대안(객체를 바꾼 표본)으로 시험했다.
- 정정 쌍이 생기면 아래 순서로 원문 신구대조표와 맞춰 본다.
  1. 서버에서 두 버전을 `get_extraction_result`로 받는다.
  2. `build_change_summary(직전, 새 버전)`를 돌린다.
  3. 저장된 `change_summary` 행과 같은지, 신구대조표 항목과 맞는지 본다.
- 최신 기준 브랜치 반영 여부: 551 머지 뒤 `origin/develop`에서 브랜치를 땄다. 커밋 전에 다시 fetch해 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「실제 정정 쌍 2~3건 재생」: 쌍이 없어 객체를 바꾼 표본으로 대신했다(완료 기준이 허용한 대안). 첫 정정 쌍이 생기면 위 순서로 다시 본다.
  - 「리뷰와 develop Merge」: 사람 몫이다.
- 남은 작업·위험
  - 162 PoC가 본 대로, 정정 PDF를 새로 만들어 Upstage가 같은 쪽을 다르게 읽으면 근거 해시가 달라져 가짜 바뀜이 남을 수 있다(노이즈 ② 「근거 쪽 PDF 글 비교」는 배치에 쪽 글이 없어 넣지 않았다).
  - LLM이 붙이는 `OTHER_…` 주제 코드는 버전마다 달라질 수 있다. 근거 글이 같으면 노이즈로 빠지지만, 근거 글도 바뀐 쪽에서는 추가·삭제 쌍으로 보일 수 있다.
  - BE 602 결정 54는 저장소에서 찾지 못했다. 결정 66(행 키)과는 맞췄다. 결정 54와 다르면 알려 주면 맞춘다.
