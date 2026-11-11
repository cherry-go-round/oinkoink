# S15P31A303-664 — 재추출 저장이 새 차수를 객체에 달지 않아 실패

## 1. 머리말

- 티켓: [S15P31A303-664](https://ssafy.atlassian.net/browse/S15P31A303-664)
- 브랜치: `fix/S15P31A303-664-reextract-revision`
- 계획서: [S15P31A303-664-reextract-revision.md](../../plan/ai/S15P31A303-664-reextract-revision.md)
- 한 줄 요약: 재추출 결과의 추출 객체에 새 차수를 달아 `reextract --apply`가 차수 1 이상을 저장할 수 있게 했다. 서버 반영(652 계획 다시 돌리기)은 머지 뒤다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/reextract.py` | `keep_public_fields`가 객체마다 `rule_revision`을 새 차수로 바꾼다. 달지 않는 칸 `_UNSTAMPED_FIELDS`(새 상수) |
| `ai/tests/worker/test_pipeline.py` | `test_rerun_result_carries_new_revision_for_saving`(새) |

## 3. 코드

- 원인: `rerun_notice`는 `source.rule_revision`(최신+1)으로 파이프라인을 돈다. 파이프라인은 공고 버전·조항(`_with_revision`)·주택만 그 차수를 달고, 나머지 객체는 `ExtractedModel` 기본값 0이다. 저장 검사(`store/rows.py` `_check_same_version`)는 조항을 뺀 모든 객체가 공고 버전과 같은 차수여야 해서 `RowBuildError`가 났다. 일일 배치는 새 공고 버전이 차수 0이라 걸리지 않았다.
- 고친 곳: 재추출 결과를 마무리하는 `keep_public_fields` 한 곳에서 차수를 단다. 파이프라인 전체를 고치면 일일 배치 경로까지 바뀌어서다. 적재 스크립트(`shim/…/load_*.py`)와 `relocate_evidence._build_next_revision`이 하던 일을 재추출 명령 안으로 옮긴 것이다.
- 달지 않는 칸: 공고 버전(이미 새 차수), 문서(공개 차수 값, 차수 칸 없음), 조항(「처음 생긴 차수」, 파이프라인 값 그대로), 정정 요약(차수 칸 없음. 대신 `to_rule_revision`을 새 차수로 맞춘다).
- 결과 칸의 모델을 확인했다: 위 넷을 뺀 15칸의 모델은 모두 `rule_revision`이 있다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 새 테스트를 develop 코드로 실행 | `RowBuildError: recruit_group의 차수가 다릅니다: 0 ≠ 2`(서버와 같은 오류 재현) |
| `uv run pytest -q`(ai) | 2325 passed, 56 skipped(DB). rebase 뒤 2331 passed, 56 skipped |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `uv run python -m compileall -q src` | 통과 |

- 생략·실행 불가 항목: DB 저장 테스트(56 skipped, 로컬 DB 없음). 새 테스트는 저장 행 만들기(`build_result_rows`)까지 보고 DB 쓰기는 보지 않는다. 서버 반영 확인은 머지 뒤
- 최신 기준 브랜치: `origin/develop` `4a73c227`에서 브랜치를 땄고, 커밋 뒤 `47418dfe`(656 등 `ai/` 변경 포함)로 rebase해 pytest·ruff·compileall을 다시 돌렸다

## 5. 남은 것·위험

- 미충족 완료 기준: 머지 뒤 652 계획(10곳 19묶음)을 다시 돌려 저장·공개 확인, 리뷰·develop Merge
- 남은 작업·위험
  - 서버 반영은 다른 재추출·배치·배포와 겹치지 않을 때 돌린다. 끊겨도 GMS 응답은 S3 캐시에 있고 저장은 공고마다 트랜잭션이라 다시 돌리면 된다
  - 11/11 11:10 무렵 다른 세션의 `reextract --apply`도 같은 오류로 저장되지 않았을 수 있다. 그 세션이 이 수정 뒤 다시 돌려야 한다
