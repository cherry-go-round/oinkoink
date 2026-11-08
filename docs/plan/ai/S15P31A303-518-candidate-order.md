# S15P31A303-518 — 배치 후보 처리 순서 규칙

## 티켓·완료 기준

- 티켓: [S15P31A303-518](https://ssafy.atlassian.net/browse/S15P31A303-518)
- 브랜치: `feat/S15P31A303-518-candidate-order`
- 완료 기준:
  - [ ] 기관 후보(저장·미분류·정정 대체·취소를 거른 뒤)의 처리 순서를 정한다: 접수가 끝난 글은 맨 뒤, 정정 글 먼저, 나머지는 게시일 최신순(11/08 재현 결정: 마감일 순 대신 최신순)
  - [ ] 마감일·상태는 목록 칸만 쓴다(LH `CLSG_DT`·`PAN_SS`, GH `deadline`·`state`). SH는 목록에 마감일이 없어 끝난 글을 가리지 못한다
  - [ ] 가짜 수집기·녹화 목록으로 순서를 시험한다. 11/08 LH 목록에서 광주 정정 글이 처리 몫 안에 드는지 확인한다
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

배치는 기관 목록이 준 순서대로, 기관당 하루 2건(`BATCH_MAX_NOTICES`)만 처리한다. 11/08 LH 목록을 배치와 같은 거르기로 재현하면 후보가 29건이다. 광주 영구임대 정정 글 6건은 13~19번째다(10/28 게시). 14일 수집 창은 11/11 배치까지라 차례가 오기 전에 목록에서 빠진다. 같은 목록에 정정 글이 있으면 원공고도 건너뛰므로(367) 이 공고들은 원공고·정정 글 모두 저장되지 않는다.

후보를 모두 처리할 크레딧은 없다(공고 1건 약 1만~1.5만, 하루 4만). 그래서 무엇을 먼저 처리할지 정한다. 사용자는 새 공고를 빨리 보고 싶어 하므로 지금의 최신순을 기본으로 두고(11/08 재현 결정), 최신순만으로 생기는 두 문제만 고친다.

- 정정 글이 원공고보다 늦게 처리되거나 아예 처리되지 않으면, 원공고도 건너뛰므로 공고가 통째로 빠진다.
- 접수가 이미 끝난 글에 크레딧을 쓴다.

## 결정

- **D1. 순서는 아래 키로 정렬한다(앞이 먼저). 같으면 목록 순서를 지킨다(안정 정렬).**
  1. 접수가 끝나지 않은 글 → 끝난 글. 끝난 글 = 목록 상태에 「마감」이 들어 있거나(LH `PAN_SS` 「접수마감」, GH `state` 「접수마감」·「마감」), 마감일이 오늘보다 앞선 글.
  2. 정정 글(`read_post_kind`가 `CORRECTION`) → 나머지. 정정 글이 처리되지 않으면 원공고까지 빠지기 때문이다. 정정 글은 원공고 내용을 고친 것이라, 새 글 못지않게 사용자에게 필요하다. 약한 표시 글(`MARKED`, 「변경」·「추가」)은 원공고를 가리지 않아 앞으로 당기지 않는다.
  3. 게시일 최신순. 게시일이 없는 글은 뒤로, 같으면 목록 순서. LH·GH 목록은 이미 최신순이라 지금과 같고, SH는 유형별 목록을 이어 붙여서 지금은 날짜순이 아니었다.
  - 마감일 빠른 순은 쓰지 않는다. 처리량보다 새 글이 많으면 새 글이 마감 직전까지 밀려, 사용자가 새 공고를 늦게 보게 된다.
  - 받아들이는 한계: 처리량이 모자라면 오래된 일반 글은 지금처럼 14일 창을 벗어나 처리되지 않는다.
- **D2. 마감일·상태는 수집기가 목록 행에서 읽어 `ListedNotice`에 담는다.**
  - `ListedNotice`에 `closes_on: date | None = None`, `is_closed: bool = False`를 더한다. 기본값이 있어 기존 생성 코드는 그대로다.
  - LH: `CLSG_DT`(`YYYY.MM.DD`), `PAN_SS`에 「마감」. GH: `deadline`(`YYYY-MM-DD`), `state`에 「마감」. SH: 둘 다 비워 둔다.
  - 값을 못 읽으면(빈 칸·다른 모양) 마감일을 모르는 글로 둔다.
- **D3. 정렬은 `collect_notices`가 거르기 뒤, 처리 수 자르기(`limit`) 앞에 한다.** 지금 `limit`은 거른 뒤 앞에서부터 자르므로, 그 사이에 순서 함수를 끼운다. 배치는 오늘 날짜를 넣은 순서 함수를 넘긴다. 다시 보기(366)는 그대로다.
- **D4. 마감 지난 글은 빼지 않고 맨 뒤로만 민다.** 처리 몫이 남으면 처리된다. 뺄지는 서비스 정책이라 이 티켓에서 정하지 않는다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/collect/models.py`: `ListedNotice.closes_on`·`is_closed`.
- `ai/src/oinkoink_ai/collect/lh.py`, `gh.py`: 목록 행 → `closes_on`·`is_closed`.
- `ai/src/oinkoink_ai/collect/ordering.py`(새 파일): `order_candidates(listings, today)`(D1).
- `ai/src/oinkoink_ai/collect/base.py`: `collect_notices(..., order=None)`. 거른 뒤, 자르기 전에 부른다.
- `ai/src/oinkoink_ai/worker/batch.py`: `collect_notices`에 `order=partial(order_candidates, today=today)`를 넘긴다. 모듈 설명에 순서 규칙을 한 줄 적는다.
- `ai/src/oinkoink_ai/collect/README.md`, `ai/src/oinkoink_ai/worker/README.md`: 순서 규칙.
- 테스트:
  - `tests/collect/test_ordering.py`(새 파일): D1 각 키(끝난 글 뒤로, 정정 글 앞으로, 게시일 최신순, 게시일 없는 글 뒤로, 같으면 목록 순서). 끝난 정정 글은 뒤로 간다.
  - `tests/collect/test_lh.py`·`test_gh.py`: 녹화 목록에서 `closes_on`·`is_closed`를 읽는다.
  - `tests/collect/test_base.py`: `order`가 거르기 뒤·`limit` 앞에 적용된다.
  - `tests/worker/test_batch.py`: 가짜 수집기 목록에서 정정 글이 먼저, 끝난 글이 나중에 처리된다.

## 검증 — 단계 → 확인 방법

- 단위 → `cd ai && uv run pytest tests/collect tests/worker`
- 전체 → `cd ai && uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`, `pytest -m db`
- 실제 목록(서버, 읽기 전용) → 11/08 LH·GH·SH 목록을 배치와 같은 거르기에 새 순서를 넣어 재현한다. 광주 정정 글 6건이 몇 번째로 오는지, 앞 2건이 무엇인지 결과 문서에 적는다. DB·S3에는 쓰지 않는다.

## 하지 않을 것

- 처리 상한(`BATCH_MAX_NOTICES`)·크레딧 값, 수집 창(14일) 바꾸기
- 마감 지난 글 빼기(D4)
- 상세를 더 받아 마감일 읽기(SH)
- 다시 보기(366) 대상 순서
- 정정 글이 창을 벗어난 뒤 원공고를 다시 처리하기

## 열린 질문

- 없음. 정정 글은 게시일과 상관없이 새 글보다 먼저 처리됩니다(D1의 2). 정정 글이 몰리는 날에는 그날 새 글이 하루 밀립니다.
