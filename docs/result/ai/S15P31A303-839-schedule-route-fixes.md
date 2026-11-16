# S15P31A303-839 — GH 845·843·LH 동탄 공개 일정의 순위·중복 현장접수·계약 신청 방법 고치기

## 1. 머리말

- 티켓: [S15P31A303-839](https://ssafy.atlassian.net/browse/S15P31A303-839)
- 브랜치: `fix/S15P31A303-839-schedule-route-fixes`
- 계획서: [S15P31A303-839-schedule-route-fixes.md](../../plan/ai/S15P31A303-839-schedule-route-fixes.md)
- 한 줄 요약: 다른 묶음이 현장(`ONSITE`)·방문(`VISIT`)으로 따로 낸 같은 접수 일정을 한 줄로 합치게 했다. 이미 공개된 세 공고는 공개 차수를 복사해 일정만 고치는 0크레딧 스크립트를 준비했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/validate/notice_data.py` | `_merge_offline_channels`(현장·방문 합치기)와 보조 `_read_channel_key` 추가. `_read_online_key`는 `_read_channel_key`를 부르게 바꿈. `finish_notice_data`에서 `_merge_online_channels` 바로 뒤에 부른다 |
| `ai/tests/validate/test_notice_data.py` | 843 모양 합치기, 같은 묶음·다른 시각이면 그대로. 테스트 2개 |
| `shim/2026-11-16/839/fix_apply.py`(커밋하지 않음, 서버 `~/839/`에 올림) | 845·843·동탄 공개 차수를 복사해 일정만 바꾸고 새 차수로 저장하는 일회용 스크립트. `check`·`apply` |

LLM 지시·변환(`extract/`)과 BE·FE는 바꾸지 않았다.

## 3. 코드

### 3.1 현장·방문 합치기

- **대상**: `CHANNEL` 값이 `ONSITE`·`VISIT`뿐인 일정이다. 그 값을 `OFFLINE`으로 바꾼 키(`APPLY|CHANNEL=OFFLINE,RANK=1`)로 묶는다.
- **조건**: 키가 다르고(ONSITE 대 VISIT), 묶음이 다르고, 날짜가 같고, 시각이 부딪히지 않아야 합친다. 순위 같은 다른 조건은 묶는 키에 이미 들어 있다.
  - 같은 묶음이 두 줄로 냈으면 원문이 일부러 나눈 것으로 보고 둔다.
  - 인터넷 계열과는 합치지 않는다. -691이 막은 경우(방문 가능 정보가 사라짐)를 그대로 지킨다. 현장·방문끼리는 FE `labels.ts`에서 같은 「현장·방문」 탭이라 합쳐도 화면에서 잃는 정보가 없다.
- **남길 줄**: `_schedule_score`로 고른다(날짜·표 행·시각 순). 경로 값은 그대로 두고 근거를 합친다. 빈 시각·단서는 `_fill_same_day`로 채운다. 뺀 줄은 처리 기록(`marks`)에 「같은 현장·방문 접수라 …에 합침」으로 남긴다.
- **영향 범위**: 11/16 공개 공고에서 다른 묶음의 ONSITE·VISIT 쌍(날짜·시각·다른 조건 같음)은 843의 세 쌍뿐이다. 다음 배치·재추출부터 적용된다.

### 3.2 동탄 계약은 `ALL`로 둔다(티켓에서 바꾼 결정)

- 티켓에는 예원님 제안대로 「전자계약을 `ONLINE`으로」라고 적었다. 그런데 -660이 **계약 방법은 신청 경로가 아니다**로 이미 정해 두었다.
  - 프롬프트 `prompts.py:378`
  - 변환 테스트 `("CHANNEL=ELECTRONIC", "ALL")`
- 일정 탭은 「어떻게 신청했나」로 나눈다. 인터넷으로 신청한 사람도 현장계약을 할 수 있다. 그래서 계약 두 줄은 두 탭에 다 보이는 공통 일정으로 둔다.
- 동탄 차수 7은 -660 이전 값을 복사한 차수라 `ELECTRONIC`·`ONSITE`가 남아 있었다. 공개 공고의 CONTRACT 중 `CHANNEL`이 있는 것은 이 두 줄뿐이다.
- `ELECTRONIC`을 `ONLINE`의 다른 표기로 받는 코드 변경은 하지 않았다.

### 3.3 데이터 수정 스크립트

-816 방식이다. 공개 차수를 `get_extraction_result`로 읽어 일정(·공고 행동)만 바꾸고, `keep_public_fields`로 새 차수를 만들어 `save_notice_revision`으로 저장한다. apply 때는 `save_complex_links`까지 한다.

| 인자 | 공고 | 바꾸는 것 |
| --- | --- | --- |
| `845` | `NV-GH-845-2`(차수 1) | `B12-04`·`B12-05`에 `,RANK=1,2,3`(키와 `natural_key`), `B12-07` 시작일 2026-11-23 |
| `843` | `NV-GH-843-1`(차수 7) | `B09-01/02/03`(VISIT)을 빼고 근거를 `B08-02/04/06`에 합침. 뺀 일정을 기한으로 가리키는 공고 행동은 남는 줄로 옮김 |
| `32` | `NV-LH-2015122300020958-1`(차수 7) | `B33-06`·`B33-07`을 `ALL`로. 둘이 같은 `CONTRACT|ALL`이 되므로 파이프라인(`_split_bundle_schedules`)처럼 원문 표기를 키에 붙임(`CONTRACT|ALL|계약체결전자계약`) |

- **안전장치**: 바꿀 줄의 현재 값을 `assert`로 확인한다. `applies_if` 식이 있으면 멈추고, `natural_key`가 겹쳐도 멈춘다.
- **check 출력**: 일정 밖 객체(일정·공고 행동 제외)가 공개 차수와 같은지, 공고 행동이 같은지, 바뀐 일정 줄의 앞·뒤를 보여 준다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/validate/test_notice_data.py`(`ai/`) | 39 passed |
| `uv run ruff check .` | All checks passed |
| `uv run ruff format --check .` | 312 files already formatted(새 테스트 한 곳을 포맷함) |
| `uv run python -m compileall -q src` | 성공 |
| `uv run pytest` | 2840 passed, 66 skipped |
| 스크립트 문법·import(`ast.parse`, 같은 import를 로컬에서) | 성공. 서버 이미지 `oinkoink-ai:bf84e0da`(develop 최신)에서 돌린다 |
| 서버 DB 읽기(11/16): 세 공고 공개 차수 일정, 공개 공고 전체의 ONSITE·VISIT 쌍, CONTRACT의 CHANNEL | 2절·3절의 수 |

- 생략·실행 불가 항목과 이유: 스크립트 `check`·`apply`는 서버 DB에 쓰는 작업이라 재현님이 실행한다. 실제 843 처리 기록으로 새 합치기를 재생하지는 않았다(공개 차수 7은 일정을 고친 차수라, 같은 모양은 단위 테스트로 확인).
- 최신 기준 브랜치 반영 여부: `origin/develop`(`be6c0fd8`)에서 분기했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 845·843·동탄 새 차수 저장·공개: 재현님이 서버에서 스크립트를 실행한다(아래 명령)
  - 세 공고 새 공개 차수 DB 확인과 예원님께 알리기
- 티켓 본문 3·4번은 3.2절 결정대로 고쳤다(11/16).
- 남은 작업·위험:
  - 동탄 계약을 공통 일정으로 두면, FE가 이름으로 나눈 임시 처리(「전자·인터넷」/「현장·방문」)와 어긋난다. 그 처리를 둘지는 예원님이 정한다.
  - 스크립트 적재 뒤 `ai/eval/README.md` 「판정 개방 기록」에 세 줄을 더한다.

서버 실행 명령(`~/839/fix_apply.py`, 공고마다 check → apply):

```bash
IMG=oinkoink-ai:bf84e0da
for t in 845 843 32; do sudo docker run --rm -i --network oinkoink --env-file /opt/oinkoink/env/ai-worker.env $IMG python -I - $t check < ~/839/fix_apply.py; done
```
