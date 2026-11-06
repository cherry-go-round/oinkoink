# S15P31A303-401 — SH 절 이름 참조 해결과 출생자녀 소득·자산 가산 추출

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-401
- 브랜치: `fix/S15P31A303-401-sh-newborn-surcharge`(S15P31A303-408 브랜치 위)
- 계획서: [S15P31A303-401-sh-newborn-surcharge.md](../../plan/ai/S15P31A303-401-sh-newborn-surcharge.md)
- 한 줄 요약: SH의 「공고문(4.신청자격…) 참고」를 가산 조항으로 잇고, 엔진이 출생자녀 수를 센다(`agg: count`, 0.6.4). S15P31A303-408 재호출 평가에서 찾은 엔진 처리 두 가지(분리 배우자, 미등록 신청 제한)와 지시 401-v2도 여기에 넣었다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/bundles.py` | 절 이름으로 못 찾은 참조를 주제 문구 줄과 그 아래 블록으로 잇기 |
| `ai/src/oinkoink_ai/schema/expr.py`, `ai/schema/extraction-result-1.5.schema.json` | `AggOperand.agg`에 `count` |
| `ai/src/oinkoink_ai/judgment/operands.py`, `contract.py` | `count` 계산·표시 |
| `ai/src/oinkoink_ai/judgment/household.py` | 세대 분리 배우자의 등본 사람(포함 여부 모름) |
| `ai/src/oinkoink_ai/judgment/classify.py` | 막는 쪽 미등록 규칙은 직접 확인 |
| `ai/src/oinkoink_ai/judgment/engine.py`, `backend/src/main/resources/application.yml` | 엔진 0.6.3 → 0.6.4 |
| `ai/src/oinkoink_ai/extract/prompts.py` | 401-v1(출생자녀 가산), 401-v2(분리 배우자, 되풀이한 순위·무주택) |
| `ai/tests/extract/test_bundles.py`, `test_rules.py`, `ai/tests/judgment/test_evaluate.py` | 시험 |

## 3. 코드

### 참조

- SH 계층별 요건 13곳이 "출생자녀 소득 및 자산 요건 가산 적용은 공고문(4.신청자격 및 입주자 선정 방법)을 참고"라고만 적는다. 그 제목은 본문 글로 파싱돼 이름으로 못 찾는다.
- 이름으로 못 찾으면 앞의 주제 문구("출생자녀 소득 및 자산 요건 가산 적용")와 같은 40자 이하 줄을 찾고, 같은 절에서 다음 제목 줄 전까지(최대 8블록)를 붙인다. 절 전체를 붙이지 않아 묶음 입력이 크게 늘지 않는다.
- SH 묶음 21개가 `C-c8036b71-0037`~`0040`(가산 비율 표)으로 풀렸다. 파싱은 바꾸지 않았다(묶음 번호가 밀리면 다른 공고 기록을 재생할 수 없다).

### 출생자녀 수

- 카탈로그에 출생자녀 수 칸이 없고 집계는 합·최대·최소뿐이었다. `count`는 세대범위에 든 사람 수이고, 누구를 셀지는 구성원 조건(`birth_date >= 기준일`)이 정한다. 태아는 출산 예정일이 기준일 뒤라 함께 센다.
- 포함 여부를 모르는 사람이 있으면 모름이다(`sum`과 같은 처리). 노드를 더하기만 해 `SCHEMA_VERSION`은 올리지 않았다(S15P31A303-416 `contains`와 같은 방식).
- 지시는 가구원 수 × 출생자녀 수 값참조표를 만들고 출생자녀 수 축을 0~5로 적게 한다(값참조표는 정확히 같은 칸만 찾는다).

### 분리 배우자 (S15P31A303-408에서 찾음)

- LH 세대구성원 정의는 세대 분리된 배우자의 등본에 있는 직계존비속까지 넣는다. 행이 없어 LLM이 무주택 규칙 전체를 확인 필요로 두었고, 배우자와 함께 사는 사람도 지원 가능이 나오지 않았다(김제 12 → 8).
- 배우자는 조건 없이, 직계존비속은 같은 등본 조건으로 적은 범위에서 `spouse_registered_separately`가 참이면 「분리 배우자 등본의 사람」을 포함 여부 모름으로 더한다. 미혼이거나 1-4 답에 배우자가 있으면 막지 않는다. 「본인과 부모」 범위는 보지 않는다.
- 지시 401-v2는 이 까닭만으로 확인 필요로 두지 않게 했다.

### 미등록 신청 제한 (S15P31A303-408에서 찾음)

- 415 뒤에는 칼럼 밖 조건이 자가 확인 대신 미등록(`method` UNSUPPORTED)으로 나온다. 옛 자가 확인 규칙은 막는 쪽이면 직접 확인으로 종합에서 뺐는데(S15P31A303-392 D1), 미등록은 확인 필요로 세어 경로가 지원 가능이 되지 못했다.
- 막는 쪽(CANNOT_APPLY·VOID) 미등록 규칙은 직접 확인으로 분류한다. 통과 조건형은 지금처럼 계산 뒤 확인 필요를 덧씌운다.

### 지시 401-v2

- 선정 방법·유의사항 절이 순위 유형 이름만 되풀이하면(든든 "경쟁이 있을 경우 ② 2순위: 신혼부부") 순위 규칙을 만들지 않는다. 혼인 7년 요건이 빠진 2순위 규칙이 생겨, 평가에서 고친 엔진으로 보면 잘못된 지원 가능 11건이 났다.
- 머리말이 세대구성원 정의를 되풀이하면 무주택 규칙을 다시 만들지 않는다.
- 혼인 7년은 지시의 기존 약속대로 `years < 7`이다(11/06 재현님 확인, 팀 약속).

### 함수 네이밍

- `_find_ref_subject`, `_resolve_ref_subject`, `_looks_like_title_line`, `_list_spouse_household`는 [함수 네이밍](../../conventions/ai/function-naming.md)을 따랐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest`(`ai/`) | 1431 passed, 38 skipped(DB 테스트) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `uv run python -m oinkoink_ai.schema.export` | 스키마 파일 갱신 |
| `./gradlew test --tests '*Judgment*'`(`backend/`) | 93개 중 73 통과. 20개(`NoticeJudgmentRecordTest` 19, `NoticeAssessmentServiceTest` 1)는 Docker가 없어 Testcontainers가 DB를 띄우지 못함 |
| SH 묶음 다시 만들기(0크레딧, `shim/2026-11-06/408-run/check_401_bundles.py`) | 절 이름 참조 21개 모두 가산 조항으로 풀림, 못 찾음 0 |
| 정선·SH 재호출(S15P31A303-408, 401-v1·v2) | SH 참조 미해결 규칙 11 → 0, 출생자녀 2축 표 1개·`count` 10회. 정선 2축 표 3개·`count` 7회 |
| 평가(S15P31A303-408 결과 문서) | 6개 상품 모두 지금 공개 차수와 같거나 나음, 잘못된 지원 가능 0 |

- 생략·실행 불가 항목과 이유:
  - **신생아 가구 평가 사례:** 쓰지 않았다. 가산 표 값이 원문 비율과 맞는지는 보지 못했다.
  - **혼인 7년 표현과 SH 신혼·한부모 식별 조건:** 재호출 출력과 대조하지 않았다.
  - **S15P31A303-338 표본의 같은 문장:** 보지 않았다.
  - **백엔드 DB 시험:** Docker가 없어 돌지 못했다. 엔진 버전 문자열만 바꿨다.
- 최신 기준 브랜치 반영 여부: S15P31A303-408 브랜치(`4a5d99f`, develop `b26f6d1` 위)에서 분기했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 가산 규칙의 원문 대조, 신생아 가구 평가 사례
  - SH 혼인 7년·신혼·한부모 식별 조건 확인
  - S15P31A303-338 표본 확인
  - 리뷰와 develop Merge
- 남은 작업·위험:
  - **지영님 크로스체크:** 분리 배우자 처리와 미등록 신청 제한의 직접 확인은 판정 정책이다. 엔진 계약에 `count`가 더해졌다.
  - **평가셋 기혼자:** 1-4 답에 배우자가 없으면 배우자가 세대 분리로 계산된다. 실제 회원 답도 같은 규칙이라, 온보딩에서 배우자를 1-4에 넣는지 FE·BE와 확인해야 한다.
  - **값참조표 축 0~5:** 출생자녀가 6명 이상이면 표 밖이라 판정 불가다.
