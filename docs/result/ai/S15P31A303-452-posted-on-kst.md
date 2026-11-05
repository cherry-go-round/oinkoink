# S15P31A303-452 — 게시일이 없는 공고의 대체 날짜를 KST 기준으로 맞추기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-452
- 브랜치: `fix/S15P31A303-452-posted-on-kst`
- 계획서: [S15P31A303-452-posted-on-kst.md](../../plan/ai/S15P31A303-452-posted-on-kst.md)
- 한 줄 요약: 게시일이 없는 공고의 대체 게시일을 UTC 날짜 대신 KST 날짜로 정한다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/batch.py` | `build_notice_source`의 대체 게시일 |
| `ai/tests/worker/test_batch.py` | 날짜가 갈리는 시각의 테스트 |

## 3. 코드

- **원인:** 수집 시각은 UTC인데 `collected_at.date()`로 바로 날짜를 꺼냈다. 00:00~09:00 KST에는 UTC 날짜가 하루 이르다. 05:00 KST 배치도 여기에 해당한다.
- **수정:** `collected_at.astimezone(KST).date()`로 바꿨다. `KST`는 `store/rows.py`의 상수를 가져온다. 수집 시각은 기록용이라 UTC로 둔다.
- **테스트:** 게시일이 없고 수집 시각이 UTC 2026-10-30 20:00이면 게시일이 10-31이다. 기존 테스트의 UTC 00:00은 KST로도 같은 날이라 이 문제를 잡지 못했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 수정 전 `uv run pytest tests/worker/test_batch.py -k kst_date` | 실패(10-30 ≠ 10-31) |
| `uv run pytest` | 1065 passed, 38 skipped |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |

- 생략·실행 불가 항목과 이유: DB 테스트(`-m db`)는 돌리지 않았다. DB 코드를 바꾸지 않았다. 실제 배치로 게시일 없는 공고를 처리해 보지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`9fa5eab`)에서 분기했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge.
- 남은 작업·위험: 이미 저장된 공고일은 고치지 않았다. 서버 공고 차수 9건 중 `NEEDS_REVIEW`는 1건이고, 이 경로를 탔는지는 저장된 값으로 구분하지 못한다. `KST` 상수 중복(`store/rows.py`, `worker/__main__.py`)은 동작 문제가 없어 그대로 둔다.
