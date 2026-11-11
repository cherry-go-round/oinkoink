# S15P31A303-664 — 재추출 저장이 새 차수를 객체에 달지 않아 실패

## 티켓·완료 기준

- 티켓: [S15P31A303-664](https://ssafy.atlassian.net/browse/S15P31A303-664)
- 브랜치: `fix/S15P31A303-664-reextract-revision`
- 완료 기준:
  - [ ] 재추출 결과의 모든 추출 객체(조항 제외)가 새 차수를 달고 `save_notice_revision`을 통과한다. 차수 1 이상으로 저장하는 테스트가 있다
  - [ ] 조항은 「처음 생긴 차수」를 유지한다(기존 조항을 다시 넣지 않는다)
  - [ ] 머지 뒤 652 계획(10곳 19묶음)을 다시 돌려 저장·공개되고 61188은 캐시를 다시 쓴다
  - [ ] 리뷰·develop Merge·결과 문서 작성

## 왜 필요한가

11/11 서버 `reextract --plan FILE --apply`(500)가 LH 61188에서 GMS를 부른 뒤 저장 직전 `RowBuildError: recruit_group의 차수가 다릅니다: 0 ≠ 1`로 멈췄다.

- `rerun_notice`는 `source.rule_revision`(최신+1)으로 파이프라인을 돌린다. 공고 버전·조항(`_with_revision`)·주택만 그 차수를 달고, 나머지 객체(모집 그룹·규칙·서류 등)는 기본값 0이다.
- 저장 검사(`store/rows.py` `_check_same_version`)는 조항을 뺀 모든 객체가 공고 버전과 같은 차수여야 한다.
- 일일 배치는 새 공고 버전이라 차수 0이어서 걸리지 않았다. 지금까지 차수 1 이상은 적재 스크립트(`shim/…/load_*.py`)나 `relocate_evidence._build_next_revision`이 차수를 직접 달았다.
- 그래서 지금 `--apply`는 어떤 공고도 저장하지 못한다. DB에는 아무것도 쓰이지 않았고, 61188 GMS 응답(약 480크레딧)은 S3 캐시(`CachedLLM`)에 있다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/worker/reextract.py`: `keep_public_fields`가 새 결과의 객체 목록마다 `rule_revision`을 새 차수로 바꾼다. 공고 버전은 지금처럼, 문서는 공개 차수 값, 조항은 그대로 둔다(파이프라인 `_with_revision`이 이미 단다). 정정 요약(`change_summary`)은 `rule_revision` 칸이 없고 `to_rule_revision`이 있으니 새 차수로 맞춘다
- `ai/tests/worker/test_pipeline.py`: `test_rerun_from_records_gives_the_same_llm_objects` 옆에, 차수 1로 다시 만든 결과가 `build_result_rows`(저장 행 만들기, DB 없음)를 통과하고 객체 차수가 모두 1인지 보는 테스트를 더한다. develop 코드로 먼저 실패를 확인한다

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `uv run pytest -q`(ai). 새 테스트는 develop 코드로 `RowBuildError`가 나는 것을 먼저 본다
- 정적 검사 → `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`
- 서버(머지·배포 뒤) → 652 계획 파일로 `reextract --plan FILE --apply`. 공고마다 「차수 N 저장, 공개=True」가 나오고, 61188은 GMS를 다시 부르지 않는다(캐시 재사용 로그). 다른 재추출·배치·배포와 겹치지 않을 때 돌린다

## 하지 않을 것

- 처리 기록이 없는 공고(손으로 적재한 25곳)의 기록 채우기(`reextract-backfill`). 652 남은 일로 따로 한다
- `--apply`가 기록 없는 묶음(LEASE 등)을 모두 GMS로 부르는 동작 바꾸기

## 열린 질문

- 없음
