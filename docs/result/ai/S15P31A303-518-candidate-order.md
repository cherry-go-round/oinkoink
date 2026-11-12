# S15P31A303-518 — 배치 후보 처리 순서 규칙

## 1. 머리말

- 티켓: [S15P31A303-518](https://ssafy.atlassian.net/browse/S15P31A303-518)
- 브랜치: `feat/S15P31A303-518-candidate-order`
- 계획서: [S15P31A303-518-candidate-order.md](../../plan/ai/S15P31A303-518-candidate-order.md)
- 한 줄 요약: 배치가 기관 후보를 거른 뒤 「접수 끝난 글 맨 뒤 → 정정 글 앞 → 게시일 최신순」으로 세워 처리한다. 11/08 LH 목록으로 재현하면 광주 영구임대 정정 글 6건이 13~19번째에서 1~6번째로 온다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/collect/ordering.py`(새 파일) | `order_candidates(listings, today)` |
| `ai/src/oinkoink_ai/collect/models.py` | `ListedNotice.closes_on`·`is_closed`(기본값 있음) |
| `ai/src/oinkoink_ai/collect/lh.py` | 목록 `CLSG_DT` → `closes_on`, `PAN_SS`에 「마감」 → `is_closed` |
| `ai/src/oinkoink_ai/collect/gh.py` | 목록 `deadline` → `closes_on`, `state`에 「마감」 → `is_closed` |
| `ai/src/oinkoink_ai/collect/base.py` | `collect_notices(..., order=None)`. 거른 뒤·`limit` 전에 부른다 |
| `ai/src/oinkoink_ai/worker/batch.py` | `order=partial(order_candidates, today=today)`, 모듈 설명 |
| `ai/src/oinkoink_ai/collect/README.md`, `ai/src/oinkoink_ai/worker/README.md` | 순서 규칙 |
| `ai/tests/collect/test_ordering.py`(새 파일) | 정렬 규칙 |
| `ai/tests/collect/test_lh.py`·`test_gh.py` | 녹화 목록에서 마감일·상태 읽기 |
| `ai/tests/collect/test_base.py` | `order`가 거른 뒤·`limit` 전에 적용 |
| `ai/tests/worker/test_batch.py` | 처리 몫 2건을 정정 글과 가장 새 글이 가져가고, 끝난 글은 뒤로 |

DB·BE·설정 값은 바꾸지 않았다.

## 3. 코드

정렬 키는 `(접수 끝남, 정정 글 아님, 게시일 없음, -게시일, 목록 위치)`다. 앞이 먼저이고 마지막 키로 같은 값은 목록 순서를 지킨다.

- **접수 끝남**: 목록 상태에 「마감」이 들어 있거나(LH 「접수마감」, GH 「접수마감」·「마감」), 마감일이 오늘보다 앞선 글. 빼지 않고 뒤로만 민다(처리 몫이 남으면 처리된다). 마감일이 오늘인 글은 아직 끝나지 않은 글이다.
- **정정 글**: `read_post_kind`가 `CORRECTION`인 글. 같은 목록에 정정 글이 있으면 원공고를 건너뛰므로(367), 정정 글이 처리되지 않으면 공고가 통째로 빠진다. 약한 표시(`MARKED`: 「변경」·「추가」)는 원공고를 가리지 않아 당기지 않는다.
- **게시일 최신순**: 사용자는 새 공고를 빨리 보고 싶어 한다(11/08 결정). 처음 계획한 「마감일 빠른 순」은 처리량보다 새 글이 많을 때 새 글을 마감 직전까지 미뤄서 뺐다. LH·GH 목록은 이미 최신순이라 정정·마감만 달라지고, SH는 유형별 목록을 이어 붙인 순서였는데 날짜순이 된다.

마감일·상태는 각 수집기가 목록 행에서 읽어 `ListedNotice`에 담는다. 기관 칸 이름은 수집기 안에만 둔다. 값이 비었거나 모양이 다르면 마감일을 모르는 글이 된다. SH 목록에는 날짜·상태 칸이 없어 SH는 접수 끝난 글을 가리지 못한다.

`collect_notices`의 `order`는 거른 뒤, `limit`으로 자르기 전에 부른다. 그래서 처리 몫(기관당 `BATCH_MAX_NOTICES`)이 정한 순서의 앞에서 찬다. 처리하지 않은 후보 수(`deferred_by_limit`)를 세는 방식은 그대로다. GH 다시 보기(366)는 목록 처리 전에 따로 돌아 순서와 무관하다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run pytest` | 1694 passed, 47 skipped |
| `cd ai && uv run ruff check .` / `uv run ruff format --check .` | 통과 / 223 files already formatted |
| `cd ai && TEST_DATABASE_URL=… uv run pytest -m db`(로컬 Docker `postgres:18.6`, 끝나고 컨테이너 지움) | 47 passed |

개발 서버(11/08, 읽기 전용): 배포된 이미지에 이 브랜치 코드를 얹어, 11/08 기관 목록을 배치와 같은 거르기에 넣고 새 순서로 세웠다. DB·S3에는 쓰지 않았고 서버 임시 파일은 지웠다. 외부 호출은 기관 목록 API뿐이다.

| LH 새 순서 | 글 | 바꾸기 전 |
| --- | --- | --- |
| 1~6 | [정정공고] 광주 두암4·하남1·하남1 그린리모델링·오치1·두암2·우산3 영구임대(10/28 게시, 마감 11/13) | 14~19 |
| 7 | 경주·영천 국민임대 동호지정(11/08 크레딧 상한으로 미룬 글) | 1 |
| 8~27 | 나머지 일반 글, 게시일 최신순 | 2~12, 20~29 |
| 28·29 | [정정공고] 정읍수성1(마감 08/21)·익산부송3단지(마감 10/27). 마감이 지나 맨 뒤 | 13·23 |

- 매입임대 5건은 전에는 목록 맨 뒤(25~29)였는데, 게시일 순서대로 사이에 들어갔다.
- SH 후보 0건(미분류 1), GH 후보 0건(저장 1)이라 SH·GH는 순서를 볼 글이 없었다.
- LH 하루 처리 몫이 2건이면, 광주 정정 글 6건은 11/09~11/11 세 번의 배치로 모두 처리된다(10/28 글은 11/11 배치까지 수집 창 안). 공고 1건 크레딧이 LH 몫(약 1만 3천)을 크게 넘으면 하루 1건이 되어 일부가 남을 수 있다.

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: `origin/develop` 835d701(218 머지)에서 땄고, 결과 문서를 쓸 때 develop에 새 커밋이 없었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 대상 브랜치 Merge
- 처리량 자체는 그대로다. LH는 하루 약 2.6건이 들어오고 1~2건을 처리해, 오래된 일반 글은 지금처럼 14일 창을 벗어나 처리되지 않는다. 처리 상한·LH 크레딧 몫은 따로 정할 일이다.
- 정정 글이 몰리는 날에는 그날 새 글이 하루 이상 밀린다(11/09~11/11 LH 새 글).
- SH는 목록에 마감일·상태가 없어 끝난 글에도 크레딧을 쓸 수 있다.
- 광주 정정 글을 11/11 전에 처리하려면 머지 뒤 배포가 11/09 05:00 배치 전에 되어야 한다. 늦으면 배포 뒤 배치를 손으로 더 돌린다(`POST /internal/batches`, 다른 `slot_key`).
