# S15P31A303-683 — 재추출 저장 전에 조항 id 다시 매기기

## 티켓·완료 기준

- 티켓: [S15P31A303-683](https://ssafy.atlassian.net/browse/S15P31A303-683)
- 브랜치: `fix/S15P31A303-683-reextract-clause-remap`
- 완료 기준:
  - [ ] `reextract --apply`가 저장 직전에 DB 조항 해시로 조항 id를 다시 매기고(`remap_clause_ids`), 같은 id에 다른 글이 있어도 새 차수로 저장된다. 그 테스트가 있다
  - [ ] 점검(`--apply` 없음)도 다시 매긴 결과로 공개 차수와 비교한다
  - [ ] 리뷰·develop Merge·결과 문서 작성
  - [ ] (범위 추가, 11/11 확인) `--apply`에서 한 공고의 저장이 실패해도 남은 공고를 계속 본다

## 왜 필요한가

조항(`source_evidence`)은 한 공고 버전의 모든 차수가 같이 쓰고, `save_notice_revision`은 같은 조항 id에 다른 글이 오면 막는다. 공개 차수 뒤에 파싱·표 후처리(514·652 등)가 바뀐 공고를 `reextract --apply`로 다시 뽑으면 조항 번호가 밀려 같은 id에 다른 글이 온다. 11/11 동탄(`NV-LH-2015122300020958-1`)이 GMS 호출을 다 마친 뒤 저장에서 이렇게 멈췄다. 적재 스크립트(525)는 저장 전에 `remap_clause_ids`를 거치는데 `run_reextract`는 거치지 않는다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/store/notice_store.py`: `list_clause_hashes(conn, notice_version_id) -> dict[str, str]` 추가. 그 공고 버전(계약 id)의 `source_evidence` {`source_clause_id`: `text_hash`}. 읽기만 한다(525 적재 스크립트 `read_clause_hashes`와 같은 질의).
- `ai/src/oinkoink_ai/store/clause_remap.py`: `remap_result_clause_ids(result: ExtractionResult, existing, revision) -> tuple[ExtractionResult, RemapReport]` 추가. `model_dump(mode="json", by_alias=True)` → `remap_clause_ids` → `ExtractionResult.model_validate`. 결과 객체의 차수는 재추출이 이미 새 차수로 달아 두므로 따로 바꾸지 않는다.
- `ai/src/oinkoink_ai/worker/reextract_commands.py` `run_reextract`: 재생 직후(같은 `try` 안) DB 조항 해시를 읽어 `remap_result_clause_ids(result, hashes, revision)`를 거친다. 점검은 `revision`이 공개 차수라 그 차수로, 실행은 새 차수로 다시 매긴다. 다시 매긴 결과로 `diff_llm_objects`를 보고 저장한다. 로그에 그대로·DB id 다시 씀·새 id 수를 남긴다. 새 id가 겹치는 `ValueError`는 그 공고의 실패로 남기고 다음 공고를 본다(기존 `try`).
  - 범위 추가: `save_notice_revision` 오류도 `reextract-docs`(652)처럼 남기고 다음 공고를 본다. 저장은 트랜잭션 하나라 되돌아가고, 공고마다 연결을 새로 연다. 하나라도 실패하면 1.
- `ai/tests/worker/test_main.py`: DB 없이 `run_reextract`를 돈다(652 시험처럼 `monkeypatch`).
  - 실행: DB에 같은 조항 id·다른 글이 있으면 저장 함수가 받은 결과의 그 조항이 `<id>-n<차수>`이고 근거 참조도 따라 바뀌며 `build_result_rows`가 통과한다.
  - 점검: 공개 차수와 비교하는 함수가 다시 매긴 결과를 받고, 저장하지 않는다.
  - 저장 실패: 공고 둘 중 첫 저장이 실패해도 둘째를 저장하고 결과 코드는 1이다.
- `ai/docs/operations.md` 「추출 결과 다시 적재하기」: `reextract`가 저장 전에 조항 id를 다시 매긴다고 적고, 3번 항목(적재 스크립트)과 맞춘다.
- `ai/src/oinkoink_ai/store/README.md` `clause_remap.py` 칸·`ai/src/oinkoink_ai/worker/README.md` `reextract` 칸: 쓰는 곳에 `reextract`를 더한다(한두 문장).
- `docs/result/ai/S15P31A303-683-reextract-clause-remap.md` 결과 문서, `ai/docs/result-index.md` 「검증·재추출」에 한 줄.

## 검증 — 단계 → 확인 방법

- 새 시험 → `ai/`에서 `uv run pytest -q tests/worker/test_main.py tests/store/test_clause_remap.py`
- 전체 → `uv run pytest -q`, `uv run ruff check .`, `uv run ruff format --check .`
- `list_clause_hashes` 질의 → 로컬 DB 시험(`tests/store/test_notice_store_db.py`)이 도는 환경이면 거기에 한 줄 더한다. 안 돌면 서버 DB를 읽기만 해 동탄 조항 수가 나오는지 본다(`conn.read_only = True`).

## 하지 않을 것

- 서버에서 실제 재추출(`--apply`)을 돌리지 않는다. 동탄은 이미 차수 2로 넣었다.
- `reextract-docs`(652)는 바꾸지 않는다. 이미 있는 id는 공개 차수 원문을 써서 따로 막지 않는다(`reextract_docs.py`).
- `remap_clause_ids`의 규칙과 저장 코드의 조항 보호(`_save_clauses`)는 바꾸지 않는다.

## 열린 질문

- 없음
