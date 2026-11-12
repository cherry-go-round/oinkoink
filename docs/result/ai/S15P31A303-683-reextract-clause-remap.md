# S15P31A303-683 — 재추출 저장 전에 조항 id 다시 매기기

## 1. 머리말

- 티켓: [S15P31A303-683](https://ssafy.atlassian.net/browse/S15P31A303-683)
- 브랜치: `fix/S15P31A303-683-reextract-clause-remap`
- 계획서: [S15P31A303-683-reextract-clause-remap.md](../../plan/ai/S15P31A303-683-reextract-clause-remap.md)
- 한 줄 요약: `reextract`가 공개 차수와 비교하고 저장하기 전에, 조항 id를 DB 조항 글(해시)에 맞춰 다시 매긴다. 공개 차수 뒤에 파싱이 바뀐 공고도 새 차수로 저장된다. 한 공고의 저장이 실패해도 남은 공고를 계속 본다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/store/notice_store.py` | `list_clause_hashes`(새): 공고 버전(계약 id)의 조항 {`source_clause_id`: `text_hash`}, 없으면 빈 dict |
| `ai/src/oinkoink_ai/store/clause_remap.py` | `remap_result_clause_ids`(새): `ExtractionResult`에 `remap_clause_ids`를 쓴다 |
| `ai/src/oinkoink_ai/worker/reextract_commands.py` | `run_reextract`가 재생 직후 위 두 함수를 거친 결과로 비교·저장한다. 다시 매긴 수를 로그에 남긴다. 저장 오류는 남기고 다음 공고를 본다 |
| `ai/tests/worker/test_main.py` | `test_reextract_apply_remaps_clause_whose_text_changed`, `test_reextract_check_compares_remapped_result_without_saving`, `test_reextract_save_failure_moves_to_next_notice`(새, DB 없음) |
| `ai/tests/store/test_notice_store_db.py` | `test_changed_clause_text_saves_after_remap`(새, `-m db`) |
| `ai/docs/operations.md`, `store/README.md`, `worker/README.md` | `reextract`가 조항 id를 다시 매긴다는 설명 |

## 3. 코드

- 원인: 조항(`source_evidence`)은 한 공고 버전의 모든 차수가 같이 쓴다. 저장(`notice_store._save_clauses`)은 같은 id에 다른 글이 오면 `NoticeStoreError`로 막는다. `reextract`는 처리 기록을 재생하면서 S3의 파싱 기록에서 조항을 다시 만든다. 그래서 공개 차수 뒤에 파싱·표 후처리(514·652 등)가 바뀌면 같은 id에 다른 글이 온다. 525 적재 스크립트는 저장 전에 `remap_clause_ids`를 거치지만 `run_reextract`는 거치지 않았다. 11/11 동탄(`NV-LH-2015122300020958-1`)이 GMS 호출(추정 37,166크레딧)을 마친 뒤 `C-45097319-0121-r001`에서 멈췄다.
- 고친 곳: `run_reextract`의 재생(`rerun_from_records`) 직후, 같은 `try` 안이다. 이 시점에 결과에 차수가 이미 달려 있다(664). 그래서 동탄 임시 스크립트의 `with_revision`처럼 차수를 따로 달지 않는다.
  - 실행(`--apply`): 새 차수(최신+1)로 다시 매긴다. 바뀐 조항은 `<원래 id>-n<새 차수>`가 되고, 근거·부모 id 같은 참조도 함께 바뀐다.
  - 점검: 공개 차수로 다시 매긴다. 앞서 `-n<공개 차수>`로 넣은 조항은 `remap_clause_ids` 0단계(526)가 그 id를 먼저 쓴다. 그래서 그 차수를 저장했던 때와 같은 결과로 비교한다.
  - 새 id가 겹치는 `ValueError`는 그 공고의 실패로 남기고, 다음 공고로 넘어간다.
- 저장 실패 뒤 계속(11/11 범위 추가): 전에는 `--apply`의 `save_notice_revision` 오류를 잡지 않아 한 공고가 막히면 남은 공고도 멈췄다. 이제 `reextract-docs`(652)처럼 「저장 실패」를 로그에 남기고 다음 공고를 본다. 하나라도 실패하면 1이다. 저장은 트랜잭션 하나라 실패한 공고의 행은 남지 않고, 공고마다 연결을 새로 연다. GMS 응답은 S3 캐시에 남아 실패한 공고만 다시 돌려도 크레딧이 들지 않는다.
- `remap_result_clause_ids`는 `model_dump(mode="json")`(별칭으로 내보낸다) → `remap_clause_ids` → `model_validate` 순서다. 바뀐 id가 없으면 받은 결과를 그대로 돌려준다.
- `list_clause_hashes`의 질의는 525 적재 스크립트의 `read_clause_hashes`와 같다. 다만 내부 id 대신 계약 id(`source_notice_version_id`)를 받아 `run_reextract`의 다른 호출과 맞췄다. 읽기만 해서 점검의 읽기 전용 연결에서도 돈다.
- 손대지 않은 것: `reextract-docs`(652)는 이미 있는 id에 공개 차수 원문을 써서 이 문제가 생기지 않는다(`reextract_docs.py`). `remap_clause_ids`의 규칙과 `_save_clauses`의 조항 보호는 그대로다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest -q tests/worker/test_main.py -k reextract` | 4 passed. 실행은 저장 함수가 받은 결과의 바뀐 조항이 `-n1`이고, 규칙 근거가 따라 바뀌며 `build_result_rows`가 통과한다. 점검은 비교 함수가 다시 매긴 결과를 받고 저장하지 않는다. 공고 둘 중 첫 저장이 실패해도 둘째를 저장하고 결과 코드는 1이다 |
| `TEST_DATABASE_URL=… uv run pytest -q -m db`(로컬 `postgres:18.6` 컨테이너) | 57 passed. 새 DB 시험: 차수 0을 저장한 뒤 조항 하나의 글을 바꾼 차수 1을 다시 매겨 저장하면 막히지 않는다. 새 id가 DB에 들어가고 공개 차수가 1이 된다. 없는 공고 버전은 빈 dict다 |
| `uv run pytest -q`(ai) | 2431 passed, 57 skipped(DB) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |

- 생략·실행 불가 항목: 서버에서 실제 재추출(`--apply`)은 돌리지 않았다(크레딧·DB 쓰기). 동탄은 11/11에 임시 스크립트로 차수 2를 이미 넣었다.
- 최신 기준 브랜치: `origin/develop` `80288f9f`에서 브랜치를 땄다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰·develop Merge
- 남은 작업·위험
  - 다시 매긴 조항은 새 id로 들어가므로, 같은 공고 버전의 `source_evidence`에 옛 글과 새 글이 함께 남는다. 525와 같은 동작이다.
