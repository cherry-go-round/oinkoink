# S15P31A303-529 — 서버 배치에서 여러 공고의 Message Batch 회차 합치기

## 1. 머리말

- 티켓: [S15P31A303-529](https://ssafy.atlassian.net/browse/S15P31A303-529)
- 브랜치: `feat/S15P31A303-529-merge-batch-rounds`
- 계획서: [S15P31A303-529-merge-batch-rounds.md](../../plan/ai/S15P31A303-529-merge-batch-rounds.md)
- 한 줄 요약: Claude API 직접 호출일 때 서버 배치가 LH·SH·GH 처리 대상을 먼저 모으고, 모든 공고의 요청을 회차마다 Message Batch 하나로 보낸 뒤 공고마다 처리·저장한다. 515와 같은 공고 2건을 합쳐 돌리니 회차 3번에 1,087초(515는 공고별로 616 + 1,022 = 1,638초)였고, 추정 크레딧은 4,058(515는 4,269)이었다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/llm_batch.py` | `BatchFiller.fill_many`(여러 공고를 회차마다 Batch 하나로). `fill`은 1건짜리로 `fill_many`를 감싼다. `BatchFill.collect_error`, 모듈 설명 |
| `ai/src/oinkoink_ai/worker/pipeline.py` | `fill_notice_batches`(공고 여러 건의 회차 채우기), `run_notice(..., fill=)`(미리 채운 결과를 쓰고 다시 채우지 않음), 모으기 `_collect` |
| `ai/src/oinkoink_ai/worker/batch.py` | 직접 호출이면 처리 목록에 모았다가 세 기관을 다 돈 뒤 한꺼번에 채우고 처리(`_enqueue`·`_process_queue`). 수집시도는 처리 뒤에 남김(`_append_attempts`). 공고 입력 만들기(`_Work`·`_find_original`·`_build_source`)와 처리·저장(`_run_and_save`)을 나눔. `BatchLimits.notice_credit_estimate`. GH 재확인은 처리할 일(`_Work`)만 돌려준다 |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `BATCH_NOTICE_CREDIT_ESTIMATE`(기본 2,500) |
| `ai/src/oinkoink_ai/worker/__main__.py` | 설정을 `BatchLimits`에 넘김. `run-local`이 목록 파일 여러 개를 받고 직접 호출이면 회차를 합쳐 채움(결과는 공고마다 `--out/{공고 버전 id}/`) |
| `ai/src/oinkoink_ai/worker/README.md`, `infra/deploy/README.md` | 배치 흐름·설정·run-local |
| 테스트 | `tests/worker/test_llm_batch.py`(5), `test_pipeline.py`(1), `test_batch.py`(4) |

GMS 경로(`deps.batch` 없음)는 흐름이 그대로다. 기존 배치 테스트를 고치지 않고 통과한다. DB·BE는 바꾸지 않았다.

## 3. 코드

### 회차 합치기(`BatchFiller.fill_many`)

- 회차마다 공고별로 `CollectingLLM`을 따로 만들어 모은다. 서류 묶음 순서(398)와 재추출 대기는 공고 안에서만 본다. 한 수집기에 여러 공고를 넣으면 A 공고의 미기록 묶음 때문에 B 공고의 서류 요청까지 막히기 때문이다.
- 모은 요청을 요청 키로 합쳐 Batch 하나로 보낸다. 같은 키는 한 번만 보내고 처음 모은 공고에 센다. 기록하지 못한 키는 어느 공고도 다시 모으지 않는다(515와 같은 규칙을 공고 전체에).
- 결과는 공고별 `BatchRound`(그 공고의 요청·기록·실패 수, 함께 쓴 배치 id·소요 시간·취소 여부)로 나눠 `BatchFill`에 쌓는다. 처리 기록 `batch` 모양은 515 그대로다.
- 멈춤: 새 요청이 없는 공고, 공고 크레딧 상한을 넘은 공고는 다음 회차부터 빠진다. 한 회차에서 하나도 기록하지 못했거나 대기 상한으로 취소했으면 모두 멈춘다(남은 요청은 처리 때 바로 부른다).
- 한 공고의 모으기에서 예외가 나면 그 공고만 빼고 `collect_error`에 남긴다. 처리 때 같은 예외가 다시 나서 지금 규칙대로 실패·미룸·배치 중단이 된다. 1건짜리 `fill`은 515처럼 그 예외를 그대로 올린다.

### 배치 흐름(`run_batch`)

- 기관 반복과 판단(정렬·정정·취소·재확인·기관당 공고 수·기관 몫)은 그대로다. 직접 호출이면 공고를 처리하는 자리에서 처리 목록에 넣고(`_enqueue`), 기관 몫·배치 누적에는 실제 크레딧 대신 `notice_credit_estimate`를 센다. 처리 공고 수(`processed`)는 넣을 때 센다.
- 세 기관을 다 돈 뒤 `_process_queue`가 `fill_notice_batches`로 목록 전체를 채우고, 목록 순서대로 `_run_and_save`로 처리한다. 정정 연결(`record_new_version`)·단지 저장·버전 id 연결은 처리 순서대로 지금 코드가 한다. 수집시도는 버전 id를 붙이려고 처리 뒤에 남긴다.
- 공고 입력은 처리 목록에 들지 않고 모으기·처리 때마다 `build_notice_source`로 다시 만든다(첨부를 한꺼번에 메모리에 들지 않으려고, worker 1GB).
- 회차 중 크레딧이 떨어지면(`CreditExhaustedError`) GMS로 넘기고, 남은 목록은 공고마다 실제 크레딧으로 배치 상한을 보며 처리한다. 넘으면 `processed`에서 빼고 `deferred_by_limit`로 센다. 회차 일시 오류면 모은 공고를 모두 `deferred`, 401 같은 오류면 배치 FAILED(`Message Batch: …`).
- `run_notice`는 미리 채운 결과를 받으면 다시 채우지 않는다. 공고 상한을 넘은 결과면 DEFERRED. 앞 공고에서 GMS로 넘어간 뒤라면 GMS로 처리하고 회차 크레딧을 더한다.

### `run-local` 여러 건

`run-local a.json b.json --provider anthropic`이면 서버 배치처럼 `fill_notice_batches`로 채운 뒤 공고마다 처리한다. 실제 시험에 썼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check src tests`, `uv run ruff format --check src tests` | 통과 |
| `uv run pytest -q` | 1788 passed, 48 skipped(rebase 뒤) |
| `TEST_DATABASE_URL=… uv run pytest -q -m db`(임시 `postgres:18.6` 컨테이너, 끝나고 지움) | 48 passed(rebase 뒤) |
| 실제 시험: `run-local dd.json jb.json --provider anthropic`(515와 같은 공고 2건, LLM 기록 없는 새 저장소, 파싱 기록은 복사) | 종료 코드 0, 두 공고 SAVED, 1,087초 |

실제 시험(11/08 20:49~21:07, 515와 같은 든든전세 `NV-282-LH02-1`·전북 `NV-282-LH01-1`):

| 회차 | 배치 | 요청(든든전세 + 전북) | 기록 | 소요 | 추정 크레딧 |
| --- | --- | --- | --- | --- | --- |
| 1 | `msgbatch_01CWdw…` | 12 + 14 = 26 | 26 | 366초 | 2,951 |
| 2 | `msgbatch_01F16m…` | 1 + 2 = 3 | 3 | 336초 | 203 |
| 3 | `msgbatch_01K7YT…` | 1 + 3 = 4 | 4 | 367초 | 904 |

| | 515(공고별 회차) | 529(회차 합침) |
| --- | --- | --- |
| 배치 수 | 6(공고마다 3) | 3 |
| 걸린 시간 | 1,638초(616 + 1,022) | 1,087초(-34%) |
| 추정 크레딧 | 4,269(2,166 + 2,103) | 4,058(1,933 + 2,125) |

- 걸린 시간은 공고 수가 아니라 회차 수(이번에는 3번, 회차마다 약 6분)와 파싱·모으기 시간으로 정해진다. 서버에서 하루 13~14건이면 515 방식은 3시간 넘게 걸리지만 이 방식은 회차가 길어지지 않는 한 30분 안팎으로 본다.
- 1회차에서 전북 공고가 캐시 읽기 19만 토큰을 썼다. 두 공고가 같은 지시문 캐시를 나눠 써서 크레딧이 약 5% 줄었다.
- 결과: 든든전세 규칙 5개(515는 6개), 전북 규칙 8개(같음). 회차 합치기는 요청 내용을 바꾸지 않는다(가짜 클라이언트 테스트에서 공고별 결과와 같음). 앞 출력에 기대는 요청(재추출·서류)은 LLM 출력이 실행마다 달라 요청부터 달라진다. 515 실행과 요청 키가 같은 것은 19건이었다(515 이후 develop 변경 영향도 있다).

- 생략·실행 불가 항목과 이유: 서버 배치로는 돌려 보지 않았다. 11/09 05:00 배치(527 기준값)가 지금 코드로 돌아야 해서 머지를 그 뒤로 미룬다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`031f554`, 523·530·531 포함)으로 rebase했다. 충돌은 `pipeline.py`·`__main__.py` import와 worker README 한 줄이었고 양쪽을 다 살렸다. ruff·pytest·DB 테스트는 rebase 뒤 다시 돌렸다. 실제 시험은 rebase 전 코드(`6f4fe8f` 기준)로 했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge(11/09 새벽 배치가 끝난 뒤).
- 남은 작업·위험:
  - 공고당 예상 크레딧 2,500은 515 실측 2건 기준이다. 527에서 서버 실측을 보고 `BATCH_NOTICE_CREDIT_ESTIMATE`를 조정한다.
  - 같은 원공고의 정정 글 두 개가 한 배치에 있으면 두 번째 글의 버전 id가 모을 때와 달라 기록 키가 어긋날 수 있다. 그 요청은 처리 때 바로 부른다(할인만 놓친다).
  - 요청이 많아지면 회차 하나가 길어질 수 있다. 대기 상한(30분)에 걸리면 남은 요청을 모든 공고에서 바로 부른다(할인 없음). 첫 서버 실행에서 회차 시간을 본다.
  - 305(스레드 병렬)는 이 티켓이 다른 방법으로 대신한다. 머지 뒤 닫기를 추천한다.
  - 모으기 회차에서 523의 보기용 PDF가 저장되지 않아 회차마다 다시 바꾸던 문제는 S15P31A303-531에서 고쳤다(이 티켓 범위 밖, develop에 머지됨). 531의 변환 함수는 진짜 저장소를 쥐고 있어 이 티켓의 여러 공고 모으기에서도 그대로 동작한다.
