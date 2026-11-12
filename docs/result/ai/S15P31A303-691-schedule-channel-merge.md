# S15P31A303-691 — 같은 신청 일정이 채널 표기만 달리 여러 줄로 나오는 것 합치기

## 1. 머리말

- 티켓: [S15P31A303-691](https://ssafy.atlassian.net/browse/S15P31A303-691)
- 브랜치: `fix/S15P31A303-691-schedule-channel-merge`
- 계획서: [S15P31A303-691-schedule-channel-merge.md](../../plan/ai/S15P31A303-691-schedule-channel-merge.md)
- 한 줄 요약
  - 같은 날·시각의 인터넷 신청 일정이 `ONLINE`·`ONLINE_PC`·`ONLINE_MOBILE`로 갈려 나오면 `CHANNEL=ONLINE` 한 줄로 합친다.
  - ALL 요약 줄은 660 규칙(`_drop_covered_schedules`)이 합친 줄과 날짜가 같으면 뺀다.
  - 개발 DB 공개 공고 62건 중 같은 모양이 4건(8·43·52·62)이다. 다시 추출·적재는 하지 않았다.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/validate/notice_data.py` | `_merge_online_channels`(인터넷 계열 합치기)와 보조 `_read_online_key`·`_is_same_time`. `finish_notice_data`에서 `_pick_best_schedules` 뒤, `_drop_covered_schedules` 앞에 부른다 |
| `ai/tests/validate/test_notice_data.py` | 동탄 모양, PC·모바일만 있을 때와 순위, 시각이 다르거나 방문 접수일 때, 시각 채우기. 4개 |

LLM 지시·변환(`extract/`)과 BE·FE는 바꾸지 않았다.

## 3. 코드

### 3.1 원인

- 동탄(`NV-LH-2015122300020958-1`, notice 32)은 같은 인터넷 접수를 묶음 셋이 따로 냈다.
  - 공급일정 표(B33): `CHANNEL=ONLINE`
  - 신청방법 절(B38): PC·모바일 두 줄
- 일정의 `natural_key`는 `사건|applies_if_key[|경로]`다. 채널 값이 다르면 키가 달라 같은 일정 고르기(`_pick_best_schedules`)·합치기(`_merge_same_keys`)에 걸리지 않는다.
- 계획서는 master 코드로 썼다. develop에는 660이 이미 있었다(계획서 「구현 중 바뀐 것」).
  - 채널 값 맞추기: `INTERNET_PC` → `ONLINE_PC`
  - `_drop_covered_schedules`: 날짜가 같고 더 자세한 줄이 다른 묶음에 있으면 덜 자세한 줄을 뺀다
- 그래서 지금 코드에서 남는 문제는 `ONLINE`·`ONLINE_PC`·`ONLINE_MOBILE` 세 줄이다.

### 3.2 인터넷 계열 합치기(`_merge_online_channels`)

- **대상**: `CHANNEL` 값이 모두 `ONLINE`·`ONLINE_PC`·`ONLINE_MOBILE` 중 하나인 일정.
- **같은 일정으로 보는 조건**
  - 채널을 `ONLINE`으로 바꾼 `natural_key`가 같다. 사건, 다른 조건(`RANK`·`INCOME`), 경로, OTHER 원문 표기가 모두 같다는 뜻이다.
  - 날짜가 같다.
  - 둘 다 시각이 있는 칸은 시각도 같다. 한쪽에만 시각이 있으면 합치고 시각을 채운다(`_fill_same_day`).
- **합친 결과**
  - 남길 줄은 `_schedule_score`(몰리지 않은 근거 → 표 행 → 시각 있음)로 고른다. 동탄은 B33 표 행이 남는다.
  - `applies_if_key`는 `CHANNEL=ONLINE`(다른 조건은 뒤에 이음), 근거는 합친다.
  - 합친 줄은 처리 기록(`marks`)에 「같은 인터넷 접수라 …에 합침」으로 남긴다.
- **합치지 않는 경우**
  - PC 17:00·모바일 24:00처럼 시각이 다를 때
  - 순위가 다를 때
  - `ONSITE`·`VISIT`(현장·방문 접수)일 때. 기간이 같아도 인터넷과 합치면 방문 접수가 된다는 정보가 화면에서 사라진다.
- **위치**: `_drop_covered_schedules` 앞에 둔다. 합친 `ONLINE` 줄이 ALL 요약 줄(B01, 날짜만 11.10~11.12)과 날짜가 같으므로, 660 규칙이 ALL 줄을 뺀다. 동탄 다섯 줄은 `CHANNEL=ONLINE`·`CHANNEL=ONSITE` 두 줄이 된다(테스트 `test_online_pc_and_mobile_rows_merge_into_one_online_row`).

### 3.3 ALL 줄 빼기를 넓히지 않은 이유

완료 기준 2의 「ALL 요약 줄이 그 기간을 덮으면 뺀다」는 동탄에서는 660 규칙으로 충족된다. ALL 줄 날짜와 채널 줄 날짜가 같기 때문이다.

「채널 줄 전체 범위를 덮으면 뺀다」로 넓히지는 않았다. 그렇게 넓히면 걸리는 공고가 DB에 1건 있다.

- 17(GH 845)의 「인터넷 청약접수」 ALL 11/16 10:00~11/19 16:00이다.
- 같은 사건의 채널 줄은 다음과 같다.
  - 인터넷 50% 이하 1·2·3순위: 하루씩 11/16~18
  - 현장 50~70%: 11/19
- 660이 접수 기간 전체를 적은 줄로 보고 일부러 남긴 줄이다.
- 넓힐지는 5절 남은 것에 둔다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run python -I -m pytest tests/validate/test_notice_data.py -q`(ai) | 30 passed |
| `uv run ruff check .`, `uv run ruff format --check .`(ai) | 통과 |
| `uv run python -I -m compileall -q src`(ai) | 통과 |
| `uv run python -I -m pytest -q`(ai) | 2462 passed, 57 skipped(DB) |
| 개발 DB 공개 차수 조회(읽기 전용, `set default_transaction_read_only=on;`, 11/12) | 4.1 |

- 생략·실행 불가 항목과 이유: 다시 추출·적재는 범위 밖이다. 저장된 차수는 고칠 수 없어 새 차수가 필요하고, 서버 반영은 재현님이 한다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(f06f864e)에서 브랜치를 땄다.

### 4.1 개발 DB 공개 차수의 같은 모양 공고

- 공개 차수는 BE 목록 조회와 같은 규칙으로 골랐다.
  - 공고의 `current_notice_version_id`를 쓴다.
  - 차수는 `rule_revision`이고, 없으면 그 버전의 최대 차수를 쓴다.
- 대상은 공개 공고 62건이다.

| 모양 | 공고 수 | 공고(notice_id) |
| --- | --- | --- |
| ① 사건·경로·다른 조건·날짜가 같고 시각이 부딪히지 않는데 인터넷 채널 표기만 다른 줄 둘 이상 | 4 | 8, 43, 52, 62 |
| ② 채널 줄이 있고 같은 사건·경로의 ALL 줄이 채널 줄 날짜 범위를 덮음 | 1 | 17 |
| ②-a ② 가운데 날짜가 같은 채널 줄이 없어 660 규칙이 못 빼는 것 | 1 | 17 |
| ①·② 둘 다 | 0 | 없음 |

- ① 넷은 모두 LH 공고다. 신청접수 `ONLINE` 한 줄과 「인터넷(PC)·(모바일) 청약 접수기간」 `ONLINE_PC`·`ONLINE_MOBILE` 두 줄이 같은 기간·시각이다. 이번 코드로 다시 처리하면 각 한 줄이 된다.

  | notice_id | 공고 | 인터넷 접수 |
  | --- | --- | --- |
  | 8 | `NV-LH-2015122300020995-1` 차수 10 | 11/23 10:00~11/27 17:00 |
  | 43 | `NV-LH-2015122300020916-1` 차수 0 | 11/09 10:00~11/13 22:00 |
  | 52 | `NV-LH-2015122300020917-1` 차수 0 | 11/09 10:00~11/20 22:00 |
  | 62 | `NV-LH-2015122300020904-1` 차수 0 | 10/19 10:00~10/21 17:00 |

  - 43·52의 `ONLINE` 줄 원문 표기는 「청약접수 (인터넷,현장)」이다. 현장 접수는 따로 `ONSITE` 줄이 있다.
- 동탄(notice 32)은 차수 4로 이미 두 줄만 남겨 ①·②에 잡히지 않았다.
- ALL 요약 줄이 날짜가 같은 채널 줄과 남은 공고는 없다. 660 규칙과 동탄 차수 4 반영 뒤라 그렇다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 리뷰·develop Merge(사람이 한다)
  - 공고 8·43·52·62를 이번 코드로 새 차수로 다시 처리·적재하는 일은 완료 기준 밖이다. 하려면 재현님이 한다.
- 남은 작업·위험
  - 17(GH 845)의 ALL 줄 「인터넷 청약접수」는 남는다. 채널 줄 범위를 덮으면 빼도록 넓힐지는 따로 정한다(3.3).
  - 시각이 서로 다른 PC·모바일 줄은 그대로 두 줄이다. 이번 DB에는 그런 공고가 없다.
  - DB 조회의 ①은 SQL로 근사했다. `CHANNEL=ONLINE_PC,ONLINE_MOBILE`처럼 값을 둘 이상 적은 키는 세지 못한다(코드는 합친다). 이런 키가 공개 차수에 있는지는 따로 세지 않았다.
