# S15P31A303-308 — 판정 기간 경계(「N년 이내」) 계산 약속 정하기와 반영

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-308
- 브랜치: `feat/S15P31A303-308-period-boundary` (develop `aa3074a`에서 분리, 커밋 뒤 `e629ef5`로 올림)
- 계획서: [S15P31A303-308-period-boundary.md](../../plan/ai/S15P31A303-308-period-boundary.md)
- 한 줄 요약: 「N년·N개월 이내 = `date_diff < N`(만 N년이 되기 전)」을 엔진 설계 D6·명세에 적었다. 엔진은 바꾸지 않았다(이미 공고 예시와 같은 계산). 추출 검증에 기간을 `<=`·`between`으로 쓴 규칙을 재추출하는 검사를 더했고, 평가셋에 경계 케이스 2건(출산·졸업 정확히 2년)을 더했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/validate/checks.py` | `validate_period_direction`: 생년월일 밖 날짜의 years·months `date_diff`를 `<=`·`between`으로 비교하면 SCHEMA_INVALID(재추출 대상). 묶음 검사 함수에 연결 |
| `ai/src/oinkoink_ai/validate/README.md` | 검사 안내 |
| `ai/tests/validate/test_checks.py` | 걸리는 꼴 4개(`<=`·뒤집힌 `>=`·`between`·중첩), 안 걸리는 꼴 4개(`<`·나이·「N년 이상」·일 단위) |
| `ai/tests/validate/test_jeju_validation.py` | 녹화 재생에서 새 검사를 빼고, 녹화의 졸업 규칙(`<= 2`)이 새 검사에 걸리는지 따로 확인 |
| `ai/tests/judgment/test_evaluate.py` | 엔진 경계: 정확히 2년·하루 짧음·6개월, 2월 29일 시작 |
| `ai/tests/fixtures/extraction_samples/{jeju-youth-purchase,happy-housing,youth-jeonse}.json` | 졸업 2년 조건 `<= 2` → `< 2` |
| `ai/eval/cases/lh-dd-jeonse/LDJ-13.json`(새), `ai/eval/cases/sh-happy/SHH-14.json`(새), `ai/eval/README.md` | 경계 케이스 2건과 케이스 표 |
| `docs/plan/ai/S15P31A303-270-judgment-engine-design.md` D6 | 약속 |
| `docs/api/notice-analysis-api.md` 3.2 `threshold.op`, 변경 이력 | `<` → 「미만」, 약속 |

## 3. 코드

계획서 열린 질문 1~5는 추천안대로 했다(11/03).

- **명세 재점검**: Drive 「FE-BE API 명세서(11/02)」(노션 11/03 14:33)는 지난 확인과 같다. 기간 약속은 명세에 없었고, `threshold.op` FE 예에 `<`가 없어 더했다.
- **약속**: 「N년·N개월 이내」 = `date_diff`(years·months) `< N`. 엔진의 만 나이식 내림(D6)과 합치면 「사건일 > 기준일 − N년」이고, 공고 예시 「2019.4.22. 이후 혼인한 사람」(공고일 2026.4.21)과 같다. 2월 29일 시작도 달력 계산과 같다. 「N일 이내」도 `< N`. 나이 「만 N세 이하」·「N년 이상」은 `<=`·`>=`.
- **추출 쪽은 이미 따른다**: -304(11/02)에서 추출 지시에 이 약속이 들어갔고(`304-v3`), -337 재추출 뒤 든든 12/12·잘못된 「지원 가능」 0이었다. 이번에 지시는 바꾸지 않았다. 「N일 이내」를 지시에 적는 일은 재현님께 넘긴다.
- **추출 검증**: 지시를 어겨도 막는 장치가 없어(-337 결과 문서: 같은 방향 오류를 코드로 막는 검사 없음) 재추출 대상 검사를 더했다. 걸리면 그 묶음만 1회 재추출하고, 남으면 UNRESOLVED라 엔진이 「지원 가능」을 내지 않는다. 자녀 생년월일에서 잰 기간(출산 N년 이내)은 나이와 구별할 수 없어 검사에서 빠진다.
- **평가셋**: LDJ-13(자녀 2024-04-21생, 원문 「2024.4.22. 이후 출산」에 들지 않음 → 지원 불가)과 SHH-14(취업준비생 졸업 2024-08-28 → 대학생 계층 불가, 청년 1순위)를 이웃 케이스에서 날짜만 바꿔 만들었다. 혼인 7년 경계는 LDJ-04·05로 이미 있다.

### 가독성 검토

- Java 변경 없음.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/judgment tests/validate tests/eval -q` (`ai/`) | 성공. 493건(판정·검증) + 평가셋 형식 162건 |
| `uv run ruff check src tests`, `uv run ruff format --check src tests` (`ai/`) | 성공 |
| `uv run pytest -q` (`ai/` 전체) | 성공. 967건, 건너뜀 37 |
| 평가 실행기(LDJ-05·새 케이스, 잘못된 「지원 가능」 0) | 하지 않았다. 추출 결과가 개발 서버 DB에만 있다(`ai/eval/README.md` 「추출 결과 받기」). -337 재평가에서 든든 12/12·잘못된 「지원 가능」 0(LDJ-05 포함)을 확인한 기록이 있다 |

- 생략·실행 불가 항목과 이유: 평가 실행기(위)
- 최신 기준 브랜치 반영 여부: 커밋 뒤 develop `e629ef5`(-328·-374 등) 위로 올렸다(충돌 없음). 올린 뒤 `uv run pytest tests/judgment tests/validate tests/eval` 497건 통과

## 5. 남은 것·위험

- 미충족 완료 기준:
  - [ ] 「LDJ-05가 지원 불가로 나오고, 평가 실행기에서 새로 생긴 잘못된 지원 가능이 0」: 이번 브랜치로는 돌리지 못했다(-337 기록으로 갈음). 개발 서버에서 새 케이스 2건까지 넣고 돌려야 한다
  - [ ] 리뷰와 develop Merge
- 남은 작업·위험:
  - SHH-14의 졸업 기준일(공고일로 둠)은 원문 대조가 필요하다(재현님)
  - SH 혼인 7년 규칙은 개발 DB에서 `<= 2555 days`였다(티켓 표). SH는 -337에서 재추출하지 않았고 SH 신혼 계층은 평가셋 2차라 채점에 안 잡힌다. 새 검사는 일 단위를 보지 않아 이 규칙을 걸러 내지 못한다. 다음 SH 재추출 때 지시대로 years `< 7`로 뽑혀야 한다(재현님)
  - 「N일 이내」 약속을 추출 지시에 적는 일(재현님)
  - 자녀 생년월일 기준 기간은 검사로 못 막는다
- 전달 상태: 커밋 3개, 미push, MR 없음.
