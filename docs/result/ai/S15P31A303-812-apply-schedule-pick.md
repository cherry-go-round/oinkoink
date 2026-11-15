# S15P31A303-812 — 신청 일정이 있는데 「일정 미확인」으로 나오는 두 경우 고치기

## 1. 머리말

- 티켓: [S15P31A303-812](https://ssafy.atlassian.net/browse/S15P31A303-812)
- 브랜치: `fix/S15P31A303-812-apply-schedule-pick`
- 계획서: [S15P31A303-812-apply-schedule-pick.md](../../plan/ai/S15P31A303-812-apply-schedule-pick.md)
- 한 줄 요약: 「• 일정 : ‘26.10.19. …」처럼 날짜가 바로 뒤에 오는 「일정 :」 줄도 일정으로 보고, 같은 일정 후보 중 날짜 있는 후보를 먼저 고르게 했다.
  - 서버 공개 공고 93건으로 비교했다. 추출 대상 묶음은 익산 B23 하나만 늘고, 기록으로 다시 맞춘 60건의 일정은 바뀌지 않았다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/bundles.py` | `_SCHEDULE_LINE`에 「일정 : 날짜」 대안 한 줄과 주석 |
| `ai/src/oinkoink_ai/validate/notice_data.py` | `_schedule_score` 맨 앞에 「날짜 있음」, `_pick_best_schedules` docstring의 고르는 순서 |
| `ai/tests/extract/test_bundles.py` | 익산 꼴이 DATA(`SCHEDULE_LINE`)로 올라가는 테스트, 날짜 없는 「일정 : 추후 개별 안내」는 안내로 남는 테스트 |
| `ai/tests/validate/test_notice_data.py` | 몰린 일정표의 날짜 있는 후보가 날짜 없는 후보를 이기는 테스트(평택 꼴) |
| `ai/src/oinkoink_ai/extract/README.md`, `ai/src/oinkoink_ai/validate/README.md` | 일정 줄·일정 고르기 설명 한 줄씩 |

## 3. 코드

- **익산(묶음 올리기)**
  - 대안은 줄 머리 기호(`■□○◯▶▷•-※`) 뒤 「일정 :」 바로 다음에 날짜(`'26.10.` 꼴 포함)가 와야 맞는다.
  - 「일정 : 추후 안내」나 문장 속 「일정」은 맞지 않는다. 기존 「계약기간 : 날짜」 대안과 같은 방식이다.
  - 안내 묶음 올리기(`_promote_schedule_guides`)와 조건 묶음 안 일정 줄 묶음(`_build_schedule_line_bundle`)이 같은 식을 쓴다.
- **평택(일정 고르기)**
  - 점수가 (날짜 있음, 몰리지 않음, 표 행, 시각 있음) 순이 됐다. 날짜가 둘 다 있거나 둘 다 없으면 순서는 전과 같다.
  - `_merge_online_channels`도 같은 점수를 쓰지만 날짜가 같은 후보끼리만 합쳐 결과가 바뀌지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 고치기 전 코드로 새 테스트 3개 | 3개 모두 실패(익산 묶음이 안내로 남음, 평택은 날짜 없는 B26이 이김) |
| `cd ai && uv run ruff check .` | 통과 |
| `cd ai && uv run ruff format --check .` | 통과(301 files) |
| `cd ai && uv run pytest` | 2774 passed, 63 skipped |
| 서버 일회용 컨테이너(이미지 `oinkoink-ai:ad5d9e6d`)에서 공개 공고 93건의 추출 대상 묶음을 고치기 전·후 `bundles.py`로 비교 | 오류 0. `NV-LH-2015122300021045-1`(익산)에 B23(DATA, `SCHEDULE_LINE`, 1387자)만 추가 |
| 같은 컨테이너에서 공개 차수를 LLM 기록으로 다시 맞춰(`rerun_from_records`, live 없음) 고치기 전·후 `notice_data.py`의 `schedule_item` 비교 | 93건 중 60건을 다시 맞췄고 바뀐 공고 0건. 33건은 기록이 모자라 못 봤다(평택 포함) |

- 두 서버 비교 모두 0크레딧이다. DB는 읽기만 했다.
- 생략·실행 불가 항목과 이유: 평택의 공개 2차수는 S3에 LLM 기록이 없어 고친 코드로 다시 맞춰 보지 못했다. 단위 테스트로 같은 꼴을 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`8e07c28b`) 위로 rebase했다. 검사 뒤 develop이 `31a7250a`로 움직였지만 `ai/` 변경은 없다(FE·BE만).

## 5. 남은 것·위험

- 미충족 완료 기준: 「배포 뒤 익산을 다시 추출해 날짜 있는 신청 일정이 공개된다」는 머지·배포 뒤 한다.
  - `reextract-plan`·`reextract --plan`으로 live 묶음이 B23 하나인지와 예상 크레딧을 먼저 보고, 승인을 받은 뒤 `--apply`한다.
- 남은 작업·위험
  - 평택은 이 수정만으로 공개 결과가 바뀌지 않는다. 다시 돌릴 방법을 따로 정한다.
  - 기록으로 못 본 33건은 다음 재추출 때 날짜 있는 후보가 날짜 없는 후보를 이기는 쪽으로만 바뀔 수 있다.
