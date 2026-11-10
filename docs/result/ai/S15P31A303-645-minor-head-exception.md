# S15P31A303-645 — 성년 요건의 미성년 세대주 예외를 원문대로 추출

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-645
- 브랜치: `fix/S15P31A303-645-minor-head-exception`
- 계획서: [S15P31A303-645-minor-head-exception.md](../../plan/ai/S15P31A303-645-minor-head-exception.md)
- 한 줄 요약: 추출 지시(645-v1)가 성년 요건의 미성년 예외를 세대주 조건과 `minor_head_exception_type`(원문에 있는 유형만)으로 쓰게 했다. 평택·안성 신청자격 묶음 하나만 GMS로 다시 불러(843크레딧) 지시대로 나오는 것을 확인했다. 엔진은 형제자매를 부양하는 미성년 세대주를 지원 가능으로 보고, 미성년 세대원은 묻지 않고 지원 불가로 본다. 개발 DB에는 적재하지 않았다. 640 판정 개방 기록 한 줄을 함께 넣었다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/prompts.py` | 지시 645-v1. 성년 요건 미성년 예외 단락을 새 조건식과 유형 고르기로 바꿈. 「좁은 범위」 예시에서 「미성년 세대주에 형제자매 부양 포함」을 뺌 |
| `ai/tests/extract/test_rules.py` | 645-v1 문구 시험 하나를 더하고, 옛 문구를 보던 시험 두 개를 고침 |
| `ai/eval/README.md` | 판정 개방 기록 표에 11/10 16:49 LH 10년 공공임대 열기 줄(-640) |

저장소 밖(`C:\Work\free\2026-11-10\640-run\`):

- `NV-LH-0000061206-1/rec-645/`(재생에 쓴 640 처리 기록), `out-645/`(B12만 새로 부른 결과), `645.log`.
- `check_645.py`: 사본 판정 스크립트. `eval-645/`(옛 성년 규칙 B01-02를 뺀 사본 + 광주선운3 공개 차수), `eval-645.json`(평가 보고서).

## 3. 코드

### 지시

- 조건식: `{"any": [만 나이 >= 19, {"all": [is_household_head == true, {"in": {"user": "minor_head_exception_type"}, "set": [원문에 있는 유형]}]}]}`, `certainty="CONFIRMED"`, `topic_code="OTHER_ADULT"`.
- 유형 대응
  - 「자녀가 있는 (미성년) 세대주」 → `HAS_CHILD`
  - 「직계존속의 사망·실종 등으로 형제자매를 부양하는 미성년 세대주」 → `SUPPORTS_SIBLINGS`
  - 「외국인 부모와 미성년 자녀(내국인) 세대주로 된 한부모가족」 → `FOREIGN_PARENT_SINGLE_PARENT`
  - 「같은 등본 등재」 단서는 유형 뜻에 들어 있다고 보고 `unextracted`로 넘기지 않는다.
- **세대주 조건을 남긴 이유:** 엔진의 `all`은 하나라도 「아님」이면 「아님」이다. 그래서 미성년 세대원은 `minor_head_exception_type`을 묻지 않고 바로 지원 불가가 된다. 성인은 첫 갈래에서 통과해 이 칸을 묻지 않는다.
- 363의 결정(지영님 답 「표현되는 대안만 조건식으로」)을 바꿨다. 그때는 칸이 없었다(11/10 재현님 계획 승인).

### GMS 확인(`claude-sonnet-5-5`)

- 평택·안성 B12(신청자격)만 `--live`로 부르고, 나머지 35개 호출은 640 처리 기록을 재생했다.
- **크레딧 843**(처리 기록 추정). 실제 차감은 GMS 사용량으로 대조하지 않았다. 계획 예상은 1,000~2,000이었다.
- B12 성년 규칙(`R-308f3f8d-B12-02`)은 `minor_head_exception_type in [HAS_CHILD, SUPPORTS_SIBLINGS, FOREIGN_PARENT_SINGLE_PARENT]`이고 `PASSED`다. 원문 세 갈래를 모두 담았고, `unextracted`에 미성년 항목이 없다.
- 이 결과에는 옛 성년 규칙 `R-308f3f8d-B01-02`(B01, 재생)도 함께 남는다. 조건이 달라 하나로 합쳐지지 않는다. 공고 전체를 새 지시로 다시 부르면 B01·B02도 새 모양이 될 것으로 본다(확인하지 않음).

### 엔진 동작(사본, 0크레딧)

사본에서 옛 성년 규칙 B01-02를 빼고 판정했다.

| 사람 | 결과 | 성년 규칙 |
| --- | --- | --- |
| 17세 세대주, 자녀 있음(`HAS_CHILD`) | 지원 가능 | MET |
| 17세 세대주, 형제자매 부양(`SUPPORTS_SIBLINGS`) | 지원 가능 | MET |
| 17세 세대주, 해당 없음(`NONE`) | 지원 불가 | NOT_MET |
| 17세 세대주, 값 없음 | 입력 필요(물을 칸 `minor_head_exception_type` 하나) | NEEDS_INPUT |
| L10-03 공고일에 만 19세 | 지원 가능 | MET |
| L10-04 18세 세대원 | 지원 불가(묻지 않음) | NOT_MET |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/extract -q`(`ai/`) | 513 passed |
| `uv run pytest -q`(`ai/`) | 2134 passed, 56 skipped(DB 테스트) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과(265 files already formatted) |
| 사본 평가: `uv run python -m oinkoink_ai.evaluation --extraction-dir <eval-645> --product "LH\|SALE_CONVERSION\|10년공공임대"` | `eval-20261110T075909Z`. 경로 15/15, 잘못된 "지원 가능"·"지원 불가" 0, 처리 실패 0 |

- LGP-11(전북 일반매입, 17세 세대원)은 그 공고의 공개 차수가 옛 지시로 추출돼 있어 이번에 결과가 바뀌지 않는다. 새 지시로 다시 추출되면 L10-04와 같이 세대주 조건에서 「아님」이 된다.

## 5. 남은 것·위험

- **미충족 완료 기준:** 리뷰와 develop 머지.
- **개발 DB:** 적재하지 않았다. 평택·안성 공개 차수(차수 1)의 성년 규칙은 아직 옛 모양(B01-02)이다. 미성년 세대주만 결과가 다르다. 다음 재추출이나 배치부터 새 지시가 쓰인다.
- **추가 질문 화면:** 미성년 세대주는 이제 `minor_head_exception_type`을 추가 질문으로 받는다. 카탈로그에 선택지·문구가 있어 BE·FE 변경은 없다고 봤다. 실제 화면에서는 확인하지 않았다.
