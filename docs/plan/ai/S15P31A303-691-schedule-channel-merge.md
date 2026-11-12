# S15P31A303-691 — 같은 신청 일정이 채널 표기만 달리 여러 줄로 나오는 것 합치기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-691
- 브랜치: `fix/S15P31A303-691-schedule-channel-merge`
- 완료 기준:
  - [ ] 같은 사건·같은 날짜(시각 포함)의 일정이 채널 표기만 다르면(ONLINE·INTERNET_PC·INTERNET_MOBILE 등) 한 줄로 합친다
  - [ ] 채널별 줄이 있는데 같은 사건의 ALL 요약 줄이 그 기간을 덮으면 요약 줄을 뺀다. 개발 DB 공개 차수에서 같은 모양인 공고를 세어 결과 문서에 남긴다
  - [ ] 리뷰·develop Merge·결과 문서 작성

## 왜 필요한가

화성 동탄 행복주택(`NV-LH-2015122300020958-1`)은 원문 신청 일정이 두 줄(인터넷 PC·모바일 11.10 10:00~11.12 17:00, 현장접수대행 11.12 10:00~16:00)인데 상세 화면에 다섯 줄이 나왔다.

| 묶음 | `applies_if_key` | 기간 |
| --- | --- | --- |
| B01 요약 | `ALL` | 11.10~11.12(시각 없음) |
| B33 공급일정 표 | `CHANNEL=ONLINE` | 11.10 10:00~11.12 17:00 |
| B38 신청방법 절 | `CHANNEL=INTERNET_PC` | 같음 |
| B38 신청방법 절 | `CHANNEL=INTERNET_MOBILE` | 같음 |
| B39 | `CHANNEL=ONSITE` | 11.12 10:00~16:00 |

`natural_key`가 `event|applies_if_key[|경로]`라서 채널 표기가 다르면 `_pick_best_schedules`·`_merge_same_keys`의 같은 일정 합치기에 걸리지 않는다. 고친 뒤 동탄 같은 공고는 `CHANNEL=ONLINE` 한 줄 + `CHANNEL=ONSITE` 한 줄이 남아야 한다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/validate/notice_data.py`: `finish_notice_data`의 일정 처리에서 `_pick_best_schedules` 뒤, `_merge_same_keys` 앞에 두 단계를 넣는다. LLM은 다시 부르지 않는다.
  1. **온라인 채널 합치기** `_merge_online_channels`: `applies_if_key`의 `CHANNEL` 값이 모두 온라인 계열(`ONLINE`·`INTERNET`·`INTERNET_PC`·`INTERNET_MOBILE`·`PC`·`MOBILE`·`APP`·`WEB`)인 일정끼리, 사건·경로·`CHANNEL` 밖의 조건(`RANK` 등)·시작·끝(시각까지 같은 값)이 같으면 한 줄로 합친다. 남는 줄은 `_schedule_score` 순(표 행 우선)으로 고르고, 근거를 합치고, 비어 있는 시각·단서·원문은 `_fill_same_day`처럼 채운다. 남는 줄의 채널은 `CHANNEL=ONLINE`으로 맞추고 `natural_key`를 다시 만든다. 처리 기록(`marks`)에 남긴다.
     - 시각이 다르면(예: PC는 17:00, 모바일은 24:00) 합치지 않고 그대로 둔다.
     - 온라인 계열이 아닌 채널(`ONSITE`·`VISIT`·`POST` 등)은 기간이 같아도 합치지 않는다(열린 질문 1).
  2. **ALL 요약 줄 빼기** `_drop_covered_summaries`: 같은 사건·같은 경로에 `CHANNEL` 키가 있는 줄이 있고, `applies_if_key == "ALL"`인 줄의 날짜 범위(끝이 없으면 시작일 하루)가 그 채널 줄들의 날짜 범위(최소 시작일~최대 끝일)를 모두 덮으면 ALL 줄을 뺀다. 날짜는 일 단위로 비교한다(요약 줄은 시각이 없는 경우가 많음). 처리 기록에 남긴다.
     - 덮지 못하면(채널 줄보다 기간이 좁거나 어긋나면) 남긴다.
- `ai/tests/validate/test_notice_data.py`: 아래 경우를 테스트로 추가한다.
  - 동탄 모양(ALL·ONLINE·INTERNET_PC·INTERNET_MOBILE·ONSITE) → `CHANNEL=ONLINE` 1줄 + `CHANNEL=ONSITE` 1줄, 근거 합침
  - PC·모바일 시각이 다르면 합치지 않음
  - `ONLINE`과 `VISIT`이 기간이 같아도 합치지 않음
  - `CHANNEL=ONLINE,RANK=1`과 `CHANNEL=INTERNET_PC,RANK=1`은 합치고 `RANK=2`와는 합치지 않음
  - ALL 줄이 채널 줄 기간을 못 덮으면 남김, 채널 줄이 없으면 ALL 줄 남김
- `docs/result/ai/S15P31A303-691-schedule-channel-merge.md`: 결과 문서. 개발 DB 공개 차수에서 같은 모양 공고 수를 적는다.

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `cd ai && uv run python -I -m pytest tests/validate -q`
- AI 로컬 검사 묶음 → `ai/` CI 설정(`.gitlab-ci.yml`)에 있는 lint·타입·테스트 명령을 확인해 한 번 실행(ruff·pyright 등 실제 정의된 것만)
- 개발 DB 공개 차수 같은 모양 공고 수(읽기 전용, `set default_transaction_read_only=on;`) → 공고별 공개 차수의 `housing.notice_schedule`에서 ① 같은 사건·경로·시작·끝인데 `CHANNEL` 값만 다른 온라인 계열 줄이 둘 이상인 공고, ② 같은 사건·경로에 `CHANNEL` 줄이 있고 그 범위를 덮는 `ALL` 줄이 있는 공고를 각각 세고, 둘 다 해당하는 공고와 공고 id 목록을 결과 문서에 남긴다(동탄은 차수 4로 고쳐져 있어 공개 차수 기준으로는 안 잡힐 수 있음을 함께 적는다)

## 구현 중 바뀐 것(develop 반영 후)

계획서는 master 코드로 썼다. `origin/develop`에는 660(11/11)이 이미 들어와 있었다.

- `convert_data._normalize_schedule_key`가 `INTERNET_PC`→`ONLINE_PC`, `INTERNET_MOBILE`→`ONLINE_MOBILE`, `INTERNET`→`ONLINE`으로 맞춘다. 그래서 합칠 인터넷 계열은 명세 값 `ONLINE`·`ONLINE_PC`·`ONLINE_MOBILE` 셋이다.
- `_drop_covered_schedules`가 다른 묶음에 시작·끝 날짜가 같고 조건이 더 자세한 같은 일정이 있으면 덜 자세한 줄(ALL 포함)을 뺀다. 동탄의 ALL 11.10~11.12는 합친 `CHANNEL=ONLINE` 11.10~11.12와 날짜가 같아 이 규칙으로 빠진다. 그래서 ALL 줄 빼기는 새 함수를 만들지 않고 기존 규칙을 쓴다. 인터넷 합치기를 그 앞에 둔다.
- 날짜·시각 비교: 날짜가 같고, 둘 다 시각이 있는 칸은 시각도 같아야 합친다. 한쪽만 시각이 있으면 합치고 시각을 채운다.
- 660은 접수 기간 전체를 적은 ALL 줄(845 「인터넷 청약접수」 11/16~19, 순위 줄은 하루씩)을 일부러 남겼다. 계획의 「범위를 덮으면 뺀다」로 넓히면 이 줄도 빠진다. 이 확장은 DB 숫자를 보고 정한다(열린 질문 4).

## 하지 않을 것

- 추출 지시(`extract/prompts.py`)의 채널 키 표준화. 재추출 비용이 들고, 이미 저장된 차수도 이 단계에서 정리되지 않는다.
- 저장된 차수 고치기·재추출·서버 반영(재현님이 직접 한다).
- BE·FE의 채널 표기(`CHANNEL` 탭) 변경.
- 온라인 계열 밖 채널끼리의 합치기, 날짜가 다른 일정의 합치기.

## 열린 질문

1. **합칠 채널 범위**: 추천은 온라인 계열끼리만 합치는 것이다. 모든 채널로 넓히면 같은 기간의 인터넷·방문 접수가 한 줄로 합쳐져 방문 가능 여부가 화면에서 사라진다. 티켓의 "등"을 온라인 계열로 읽어도 될지.
2. **합친 줄의 채널 값**: 추천은 `CHANNEL=ONLINE`으로 맞추는 것이다(FE 탭이 하나로 묶임). 남는 줄의 원래 값(표 행이면 대개 `ONLINE`)을 그대로 두는 방법도 있다.
4. **ALL 줄 빼기 범위**(develop 반영 후 새로 생김): 기존 660 규칙(날짜가 같은 채널 줄이 있을 때만 뺌)으로 둘지, 채널 줄 전체 범위를 덮으면 빼도록 넓힐지. 넓히면 660이 남기기로 한 845 같은 줄도 빠진다.
3. **개발 DB 조회 허락**: 계획 단계에서 같은 모양 공고를 미리 세려 했으나 ssh 읽기 조회가 이 세션의 자동 권한 판단에서 막혔다. 구현 뒤 셀 때 ssh 읽기 전용 조회를 허락해 주거나, 재현님이 위 SQL을 직접 돌려 숫자를 알려 주셔야 한다.
