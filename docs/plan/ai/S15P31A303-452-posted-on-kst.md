# S15P31A303-452 — 게시일이 없는 공고의 대체 날짜를 KST 기준으로 맞추기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-452
- 브랜치: `fix/S15P31A303-452-posted-on-kst`
- 크기: 보통. 고칠 줄은 적지만 저장되는 공고일 값이 바뀌는 버그다.
- 완료 기준:
  - [ ] 게시일이 없는 공고의 대체 게시일을 수집 시각의 KST 날짜로 정한다
  - [ ] 날짜가 갈리는 시각(UTC 20:00)으로 테스트를 추가한다
  - [ ] pytest·ruff, 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

`collect/base.py`는 수집 시각을 UTC로 만들고, `worker/batch.py`의 `build_notice_source`는 목록에 게시일이 없으면 그 시각에서 바로 날짜를 꺼낸다(`notice.collected_at.date()`). 00:00~09:00 KST에 수집하면 날짜가 하루 앞당겨진다. 05:00 KST 배치는 UTC로 전날 20:00이라 여기에 해당한다.

이 값은 본문에서 공고일을 못 찾을 때(`extract/notice_prep.py`)와 공고문을 조항으로 만들지 못한 실패 차수(`worker/pipeline.py`)의 공고일이 된다. 두 경우 모두 확정도는 `NEEDS_REVIEW`다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/worker/batch.py`: 대체 게시일을 `notice.collected_at.astimezone(KST).date()`로 바꾼다. `KST`는 `store/rows.py`에서 가져온다.
- `ai/tests/worker/test_batch.py`: 게시일이 없고 수집 시각이 UTC 2026-10-30 20:00이면 게시일이 10-31인 테스트를 더한다. 기존 UTC 00:00 검증은 KST로도 같은 날이라 그대로 둔다.
- `docs/result/ai/S15P31A303-452-posted-on-kst.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 새 테스트가 문제를 잡는지 → 수정 전에 새 테스트만 돌려 실패(10-30)를 확인하고, 수정 후 통과를 확인한다.
- 전체 → `ai/`에서 `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`.

## 하지 않을 것

- `KST` 상수 합치기. `store/rows.py`와 `worker/__main__.py`의 중복은 동작 문제가 없다.
- 수집 시각 자체를 KST로 바꾸기. 기록용 시각은 UTC로 둔다.
- 이미 저장된 공고 차수의 공고일 고치기. 서버의 `NEEDS_REVIEW` 1건이 이 경로를 탔는지는 저장된 값으로 구분하지 못한다.

## 열린 질문

없음
