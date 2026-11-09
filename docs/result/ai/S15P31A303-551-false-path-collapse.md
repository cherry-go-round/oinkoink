# S15P31A303-551 — 입증서류·가점 제목과 전화번호 줄을 계층으로 세어 거짓 경로 붕괴로 FAILED가 되는 것 고치기

## 1. 머리말

- 티켓: [S15P31A303-551](https://ssafy.atlassian.net/browse/S15P31A303-551)
- 브랜치: `fix/S15P31A303-551-false-path-collapse`
- 계획서: [S15P31A303-551-false-path-collapse.md](../../plan/ai/S15P31A303-551-false-path-collapse.md)
- 한 줄 요약: 경로 붕괴 검사(`list_missing_tiers`)가 계층 고르기와 같은 제외 판정(서류·가점·배점, 신청 방법)을 쓰고, 번호 마디가 3자리 이상인 줄(전화번호·날짜)은 계층 줄로 세지 않게 했다. 서버에는 이 문제로 FAILED가 된 공고가 없어 다시 처리할 것은 없다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/notice_prep.py` | `_is_not_tier_title` 추가(`_find_tier`의 제외 판정을 꺼냄). `list_missing_tiers`가 계층 줄과 자격·선정 장 제목에 이 판정을 쓴다. `_TIER_LINE` 번호 마디를 `\d{1,2}`로 좁힘 |
| `ai/tests/extract/test_notice_prep.py` | 청년·신혼부부 경로 공고에서 고령자 입증서류·대학생 가점 제목, 「3-3. 고령자 가점 배점표」 줄, 전화번호 줄 2개를 세지 않는다는 테스트 |

## 3. 코드

- **제외 판정 공유**: `_find_tier`가 이미 쓰던 판정(괄호를 지운 글에 `_NOT_TIER_WORDS` 또는 `_METHOD_TITLE`)을 `_is_not_tier_title`로 옮겼다. 계층 고르기와 붕괴 검사가 같은 기준을 쓴다. `_find_tier`의 동작은 같다.
- **번호 마디 1~2자리**: 계층 번호는 「3-1」「3-2-1」「4-6」처럼 짧다. 전화번호(「1600-1004」「031-123-4567」)와 날짜(「2026-11-09」)는 3자리 이상 마디가 있어 `^\d{1,2}-` 꼴에 맞지 않는다. 줄 머리에 고정된 정규식이라 「1600」의 앞 두 자리만 잘라 맞추는 일도 없다.
- 510의 실제 붕괴 사례(788 「3-1. 대학 생 ( … )」, 992 형제 제목)는 번호가 1~2자리이고 제외어가 없어 그대로 잡힌다. 기존 테스트가 통과한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`(ai) | 통과. 처음에 docstring 한 줄이 104자라 E501이 나서 줄인 뒤 다시 돌림 |
| `uv run pytest -q`(ai 전체) | 1800 passed, 49 skipped(DB 테스트) |
| 로컬 `pg-test`에서 `TEST_DATABASE_URL=… uv run pytest -m db -q` | 49 passed |
| 새 테스트를 예전 `notice_prep.py`로 돌림 | 실패: `['ELDERLY', 'STUDENT'] == []`. 경로 붕괴 기준(2종)에 닿는 거짓 결과였다. 고친 코드로 되돌리면 통과 |
| 서버 S3 처리 기록 16건(저장된 23개 공고 버전 중 기록이 있는 것)과 batch_job 1~7 요약(읽기 전용) | FAILED 없음, `saved_failed` 없음. `missing_tiers`는 모두 비었거나 510 이전 처리라 칸이 없음 → 다시 처리할 공고 없음 |

- 최신 기준 브랜치 반영 여부: 548 머지 뒤 `origin/develop`에서 브랜치를 땄다. 커밋 전에 다시 fetch해 확인한다.
- 계획서의 「저장 공고 파싱 기록에 고친 함수를 돌려 보기」는 하지 않았다. 서버 처리 기록에 FAILED가 없고 `missing_tiers`가 모두 비어 있어, 고친 뒤에도 빈 목록에서 달라질 것이 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」(사람 몫).
- 남은 작업·위험: 줄 머리가 3자리 이상 숫자로 시작하는 계층 번호(예: 「100-1. …」)는 이제 계층 줄로 세지 않는다. 지금까지 본 공고에는 그런 번호가 없다.
