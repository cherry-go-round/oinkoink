# S15P31A303-652 — 서류만 다시 부르기의 조항 원문 불일치

## 1. 머리말

- 티켓: [S15P31A303-652](https://ssafy.atlassian.net/browse/S15P31A303-652)
- 브랜치: `fix/S15P31A303-652-docs-reextract-clauses`(652 세 번째 MR)
- 계획서: [S15P31A303-652-docs-reextract-clauses.md](../../plan/ai/S15P31A303-652-docs-reextract-clauses.md)
- 한 줄 요약: `reextract-docs`가 이미 저장된 조항은 공개 차수 원문을 쓰고, 저장 오류는 공고별로 남기고 다음 공고로 넘어간다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/reextract_docs.py` | `rerun_docs`의 결과 조항: 공개 차수에 있는 id는 공개 차수 조항 |
| `ai/src/oinkoink_ai/worker/reextract_commands.py` | `run_reextract_docs`의 저장을 공고별 `try`로 감쌌다 |
| `ai/tests/worker/test_pipeline.py` | `test_rerun_docs_keeps_saved_clause_text` |
| `ai/tests/worker/test_main.py` | `test_reextract_docs_save_failure_moves_to_next_notice` |

## 3. 코드

- 저장은 이전 차수에 있던 조항을 다시 넣지 않고, 같은 id인데 글이 다르면 막는다(`_save_clauses`). 손으로 적재한 공개 차수는 그 뒤 표 렌더링이 바뀌어 같은 id라도 다시 파싱한 글이 다를 수 있다(GH 839 `C-b27a358c-0074-r001`).
- 서류 근거는 조항 id로만 잇는다. 그래서 이미 있는 id는 저장된 원문(공개 차수 조항)을 그대로 두고, 공개 차수에 없는 id(새 서류 묶음이 처음 쓰는 조항 등)만 다시 파싱한 것을 넣는다.
- 저장 오류는 트랜잭션이 되돌아가므로 그 공고만 실패로 남기고 다음 공고를 본다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 조항 테스트를 고치기 전 코드로 실행 | 다시 파싱한 글이 나와 실패(재현 확인) |
| `uv run pytest -q`(ai) | 2402 passed, 56 skipped(DB) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `uv run python -m compileall -q src` | 통과 |

- 생략·실행 불가 항목: DB 저장 테스트(로컬 DB 없음). 서버 확인은 머지·배포 뒤
- 최신 기준 브랜치: `origin/develop` `316f7675`에서 땄다

## 5. 남은 것·위험

- 미충족 기준: 머지·배포 뒤 GH 839 저장 확인, 리뷰·develop Merge
- GH 839는 이 MR이 배포된 뒤 다시 돌린다(GMS 응답은 캐시에 있다)
