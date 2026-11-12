# S15P31A303-503 — 배치 처리 상한을 기관별로 나눠 SH·GH 공고도 처리하기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-503
- 브랜치: `fix/S15P31A303-503-batch-agency-share`
- 계획서: [S15P31A303-503-batch-agency-share.md](../../plan/ai/S15P31A303-503-batch-agency-share.md)
- 한 줄 요약: 배치의 처리 공고 수 상한(`BATCH_MAX_NOTICES`)을 기관마다 세고, 배치 크레딧 상한은 기관마다 몫을 나눈다. LH 후보가 많아도 같은 배치에서 SH·GH 공고가 처리된다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/batch.py` | `run_batch`가 기관마다 처리 수·크레딧 몫을 본다. `_decide_notice`는 상한 판단 결과(`is_over_limit`)만 받는다 |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `BATCH_MAX_NOTICES`는 기관당, `BATCH_CREDIT_LIMIT`는 배치당(기관마다 몫) 주석 |
| `ai/src/oinkoink_ai/worker/README.md` | 배치 흐름 2·4번 |
| `ai/tests/worker/test_batch.py` | 기관 코드를 받는 가짜 수집기, 기관별 몫 테스트 3개 |

## 3. 코드

계획서의 A(처리 수 기관별) + b(크레딧 기관별 몫)를 구현했다.

- **처리 수.** 기관에 들어갈 때 `counts["processed"]`를 기억해 두고, 그 기관에서 처리한 수가 `max_notices`에 닿으면 남은 공고를 `deferred_by_limit`로 센다. `collect_notices(limit=max_notices)`는 원래 기관마다 불렸으므로, 상한 밖 공고의 상세·첨부를 받지 않는 동작이 기관마다 맞아진다. 전에는 배치 전체로 세서, 뒤 기관이 상세·첨부를 받은 뒤 버려졌다.
- **크레딧 몫.** 기관에 들어갈 때 `몫 = max(상한 - 누적, 0) // 남은 기관 수`, `credit_ceiling = 누적 + 몫`을 정한다. 배치 누적이 `credit_ceiling`에 닿으면 그 기관의 새 공고를 시작하지 않는다. 앞 기관이 덜 쓴 몫은 다음 기관의 몫 계산에 그대로 들어가 뒤로 넘어간다. `credit_ceiling ≤ 상한`이라 배치 전체 확인도 함께 된다.
- **몫이 없는 기관.** 들어갈 때 이미 `누적 ≥ credit_ceiling`이면 `collect_notices(limit=0)`로 목록만 받고 상세·첨부는 받지 않는다. 후보는 `deferred_by_limit`로 센다.
- 크레딧은 지금처럼 공고를 시작하기 전에만 본다. 공고 한 건은 자기 상한(`credit_base + credit_per_page × 쪽수`)까지 쓸 수 있어 배치 상한을 한 공고만큼 넘을 수 있다. 공고 상한을 남은 크레딧으로 줄이려면 `pipeline.py`를 바꿔야 해서 하지 않았다(계획서 「하지 않을 것」).
- 서버 env(`BATCH_MAX_NOTICES=1`, `BATCH_CREDIT_LIMIT=20000`)로는 하루 최대 3건(기관마다 1건)을 처리한다. 첫 기관(LH)의 크레딧 몫은 20,000 ÷ 3 = 6,666이지만, 몫은 공고를 시작하기 전에만 보므로 LH도 한 건은 처리한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/worker -q` (`ai/`) | 48 passed, 6 skipped |
| 새 테스트 3개를 이전 `batch.py`로 실행 | 3개 모두 실패(이전 코드에서 버그가 재현됨). 새 코드로는 통과 |
| `uv run pytest -q` (`ai/`) | 1495 passed, 38 skipped |
| `uv run ruff check .`, `uv run ruff format --check .` (`ai/`) | 통과 |
| `uv run pytest -m db tests/worker/test_batch.py -q` | 1 skipped. `TEST_DATABASE_URL`이 없어 실행하지 못했다. DB 테스트는 기관 하나라 이번 변경의 동작이 같다 |

- 새 테스트
  - `test_each_agency_gets_max_notices`: 상한 1, LH 후보 40건 + SH·GH 1건씩이면 세 기관이 1건씩 처리되고, 기관마다 상세를 1건만 받는다.
  - `test_credit_share_passes_unused_credit_to_next_agency`: 상한 90,000, 공고당 30,000이면 몫이 30,000 → 30,000 → 30,000이다. 기관마다 1건씩 처리하고 누적이 90,000이다.
  - `test_spent_batch_credit_skips_later_agency_details`: 첫 기관이 배치 크레딧을 다 쓰면 SH·GH는 상세를 받지 않는다.
- 실제 기관 사이트·Upstage·GMS 호출 없음(0크레딧).
- 최신 기준 브랜치 반영 여부: `origin/develop`(f2bd845)에서 브랜치를 땄다. MR 직전에 다시 반영한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- `BATCH_MAX_NOTICES`의 뜻이 「배치당」에서 「기관당」으로 바뀐다. 서버 env 값이 그대로면 배치 총량이 1건에서 최대 3건이 된다. 크레딧 상한(20,000)은 그대로 배치 전체에 걸린다. 값을 바꿀지는 인프라 담당이 정한다.
- 수집 기간은 `오늘 - BATCH_COLLECT_DAYS`(기본 14일) ~ 오늘 게시 공고다. LH 후보가 40건쯤인데 하루 1건씩 처리하면, 14일 안에 처리하지 못한 공고는 기간 밖으로 빠져 다시 만나지 못한다. 상한·기간 조정은 이 티켓 범위 밖이다.
- 목록 수집이 실패한 기관이 있으면 지금처럼 배치를 FAILED로 멈추고 뒤 기관은 돌지 않는다.
