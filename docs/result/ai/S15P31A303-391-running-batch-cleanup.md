# S15P31A303-391 — 워커가 끊겨 RUNNING으로 남은 배치 정리

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-391
- 브랜치: `fix/S15P31A303-391-running-batch-cleanup`
- 계획서: [S15P31A303-391-running-batch-cleanup.md](../../plan/ai/S15P31A303-391-running-batch-cleanup.md)
- 한 줄 요약: 워커를 강제 종료하면 배치가 RUNNING으로 남아 트리거가 계속 409를 받는 것을 재현했고, 워커 시작 때 그 배치를 FAILED로 닫아 고쳤다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/store/jobs.py` | `finish_interrupted_batch_jobs`, `INTERRUPTED_ERROR` |
| `ai/src/oinkoink_ai/worker/__main__.py` | `serve` 시작 검사에서 정리하고 경고 로그를 남긴다 |
| `ai/src/oinkoink_ai/worker/README.md` | 워커 1개 전제, 실패 처리 표 |
| `ai/tests/worker/test_main.py` | 시작 때 정리, 정리 실패 시 시작 안 함 |
| `ai/tests/api/test_batches.py` | 정리 전 409, 정리 뒤 202 |

## 3. 코드

- **정리:** 시작 검사와 같은 연결에서 `status = 'RUNNING'`을 모두 `FAILED`로 바꾼다. 시간 기준은 쓰지 않는다. `summary_json`은 그대로 둔다.
- **정리 실패:** DB 접속 실패처럼 `EXIT_DB`로 끝낸다. 배포가 이전 이미지로 되돌린다.
- **끊긴 공고:** 고치지 않았다. 공고 저장은 처리가 끝난 뒤 커밋하므로, 커밋 전에 끊기면 저장되지 않아 다음 배치가 다시 만난다. 끝난 묶음은 S3 `llm/`을 다시 쓴다(360).
- **종료 대기 시간:** 늘리지 않았다. `infra/`를 바꾸지 않아 가은님 확인은 필요 없다.

## 4. 검증 결과

GMS와 Upstage를 부르지 않았다. 크레딧을 쓰지 않았다. 개발 서버 DB에 쓰지 않았다.

임시 PostgreSQL 18.6에서 가짜 `run_job`으로 `serve`를 띄우고 `taskkill /F`로 강제 종료했다.

| 단계 | 수정 전 | 수정 후 |
| --- | --- | --- |
| 강제 종료 직후 | RUNNING | RUNNING |
| 새 트리거 | 409 | 409 |
| 워커 재시작 뒤 | RUNNING 그대로 | FAILED, `finished_at`, 이유 |
| 재시작 뒤 트리거 | 409 | 202 |
| 다음 배치 | 돌지 않음 | DONE |

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest` | 939 passed, 37 skipped |
| `TEST_DATABASE_URL=… uv run pytest -m db` | 37 passed |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| 끝난 묶음 재사용 | 360의 `test_rerun_after_stop_does_not_pay_for_finished_bundles`가 통과. 실제 S3로 끊어 본 적은 없다 |

- 생략·실행 불가 항목과 이유: 개발 서버에서 실제 배치를 일부러 끊지 않았다. 크레딧이 들고 다른 작업에 영향을 준다. 머지 뒤 배포에서 워커가 정상 시작하는지 로그로 본다. 끊긴 공고가 저장되지 않는 것은 코드를 읽고 판단했고, 실제 공고 처리 중 강제 종료는 하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`c3e608c`) 위로 rebase하고 검사를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 머지.
- 남은 작업·위험:
  - **워커 1개 전제:** 같은 DB를 보는 `serve`를 또 띄우면 돌고 있는 배치를 닫는다. 스레드 병렬화(305)에는 영향이 없다. 프로세스를 늘리려면 생존 신호 같은 방식으로 바꿔야 한다.
  - **같은 `slot_key`:** 끊긴 배치의 키는 200을 돌려줘 다시 돌지 않는다. 다음 호출을 기다리거나 다른 키로 손으로 부른다.
  - **수집시도:** 기관별 처리가 끝난 뒤 저장하므로 끊긴 기관의 수집시도는 남지 않는다.
  - **커밋 직후 끊김:** 공고 저장 뒤 수집시도를 쓰기 전에 끊기면 공고는 남고 그 공고의 수집시도만 빠진다.
  - **DB 연결 시간 제한:** `build_conninfo`에 `connect_timeout`이 없다. `test_db_down_is_503`이 이 PC에서 260초 걸렸고 전체 테스트 시간의 대부분이다. 서버에서 얼마나 걸리는지는 보지 않았다. 390의 호출 시간 제한을 정할 때 함께 본다.
- 전달 상태: push 후 MR 생성 전이다.
