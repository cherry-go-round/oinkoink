# S15P31A303-182 — U4 판정 테스트 케이스 정답 JSON 작성 (1차 10개)

## 1. 머리말

- 티켓: [S15P31A303-182](https://ssafy.atlassian.net/browse/S15P31A303-182)
- 브랜치: `feat/S15P31A303-182-judgment-test-cases`
- 계획서: [S15P31A303-182-judgment-test-cases.md](../../plan/ai/S15P31A303-182-judgment-test-cases.md)
- 한 줄 요약: U4 테스트 10개를 입력(222 샘플 + patch, 사람 정보)과 기대 판정 응답(183 계약) JSON으로 옮겼다. 계약 모델을 `oinkoink_ai.judgment`에 들였고, 결합 규칙 + R1로 정답끼리 앞뒤가 맞는지 보는 테스트를 더했다.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/__init__.py` | 새 패키지. 판정 API 요청·응답 모델을 내보낸다 |
| `ai/src/oinkoink_ai/judgment/contract.py` | 183(임지영) `contract.py`를 그대로 들였다. 바꾼 것은 머리 주석(출처·쓰는 곳)과 ruff 줄 길이(100자)에 맞춘 줄바꿈뿐이다 |
| `ai/tests/fixtures/judgment_cases/U4-*.json` | 정답 10개: U4-01·02·03·06·06R·07·08·21·23·24 |
| `ai/tests/fixtures/judgment_cases/README.md` | 파일 모양, patch 규칙, 정답 칸과 뺀 칸, 임시 이름, R1, 케이스 표 |
| `ai/tests/fixtures/extraction_samples/guri-namyangju-happy-housing.json` | U4-21용 작은 바탕 샘플(LH 구리,남양주시 행복주택 1·7쪽 조항 7개, 경로 1, 단지 4, 규칙 4) |
| `ai/tests/fixtures/extraction_samples/README.md` | 새 샘플 행과 담은 범위·임시 사항 |
| `ai/tests/test_extraction_samples.py` | `test_samples_exist`의 샘플 목록에 새 샘플을 더했다 |
| `ai/tests/test_judgment_cases.py` | 정답 JSON 검사 9종 |

정답 JSON과 바탕 샘플은 저장소 밖의 생성 스크립트(`shim/poc/build_182_cases.py`, 커밋하지 않음)로 만들었다. 조건별 결과·묶음·경로·물을 칸은 스크립트 안에 케이스마다 손으로 적었고, 계산하지 않는다.

## 3. 코드

**케이스 모양.** `{case_id, title, u4_ref, note, base, patch, request, expected}`. `base`는 `extraction_samples`의 샘플 이름이고, `patch`는 객체 종류마다 `remove` → `replace` → `add`를 입힌다. 222 샘플 원본은 고치지 않았다.

**케이스별로 쓴 것.**

| 케이스 | 사람 정보에서 바꾼 것 | 기대 |
| --- | --- | --- |
| U4-01 | 부모 소득 4,000,000·0 | RANK 1 INELIGIBLE / 2 ELIGIBLE / 3 ELIGIBLE → 경로 ELIGIBLE(RANK 2), 예상 2순위 |
| U4-02 | 본인 소득 키 뺌 | RANK 2·3 NEEDS_INPUT → 경로 NEEDS_INPUT(RANK 2), 물을 칸 1개(본인 소득, 규칙 09·10) |
| U4-03 | 1986-03-01생(만 40세), 본인 소득 뺌 | 전부 INELIGIBLE, 물을 칸 없음, 예상 순위 NONE |
| U4-06 | 본인 소득 4,800,000, 부모 3,000,000·0 | RANK 2 ELIGIBLE(합산 7,800,000), RANK 3 INELIGIBLE(4,800,000 > 4,576,036) → 경로 ELIGIBLE(RANK 2) |
| U4-06R | 부모 2명의 수급 여부 뺌 | R-M08-05 NEEDS_INPUT, 06·07 NOT_MET → OR로 RANK 1 NEEDS_INPUT. 경로 ELIGIBLE(RANK 2), 부모 수급 여부 2칸을 묻는다 |
| U4-07 | 본인 소득 4,800,000, 부모 소득 없음 | RANK 2 NEEDS_INPUT, RANK 3 INELIGIBLE → 경로 NEEDS_INPUT(RANK 2), 부모 소득 2칸 |
| U4-08 | 민수 그대로(부모 소득 없음) | RANK 2 NEEDS_INPUT, RANK 3 ELIGIBLE → 경로 ELIGIBLE(RANK 3), 부모 소득 2칸 |
| U4-21 | 1990-03-15생 | 생년월일 규칙 2개 MET + `CONFLICT_SAME_RESULT` → ELIGIBLE, 단지 4/4 |
| U4-23 | (patch) R-M08-09 `UNRESOLVED`·`REF_UNRESOLVED`, Q&A 근거 뺌 | RANK 2 NEEDS_REVIEW → 경로 ELIGIBLE(RANK 3) |
| U4-24 | (patch) R-M08-01 `method = UNSUPPORTED`·`UNRESOLVED`, 주택 소유 "모름" | 사유 [USER_UNKNOWN, UNSUPPORTED], 대표 USER_UNKNOWN → 경로 NEEDS_REVIEW(RANK 2), 물을 칸 없음 |

**테스트(`test_judgment_cases.py`).** 엔진이 아니라 정답끼리 앞뒤가 맞는지만 본다(183 검사 ⑤와 같은 수준).

1. 케이스 10개가 모두 있다, 파일 이름 = `case_id`
2. `base` + `patch` → `ExtractionResult` 통과
3. `request` → `DetailRequest`, `expected` → `DetailResponse` 통과
4. 참조: 규칙·조항·경로·모집단위·세대원 id가 입력에 있고, `judged`가 요청·공고 버전·스키마 버전·판정일과 같다
5. 조건 ↔ 규칙: 경로의 필수 규칙이 모두 실리고 가점 규칙은 없다. 순위 묶음·단계·등급·근거·충돌 묶음이 규칙과 같다. 미해결 규칙은 NEEDS_REVIEW, 확정 결과에는 `INPUT_BASED`(본인확인은 `SELF_ANSWER`). 빠진 칸은 요청에 정말 없다
6. 충돌 묶음: 결과가 모두 같을 때만 `CONFLICT_SAME_RESULT`
7. 결합: 조건 → 순위 묶음(R1 OR + AND) → 경로(좋은 결과, 같으면 높은 순위) → 공고 대표·n/m
8. 물을 칸: 확정 미충족 묶음·NEEDS_REVIEW 조건·OR가 이미 MET인 순위 부여 규칙의 칸은 없고, 나머지 NEEDS_INPUT 조건의 빠진 칸은 모두 있다. 순서가 1부터 이어지고 높은 순위 묶음부터
9. 예상 순위: ELIGIBLE이면 RANKED·근거 = 그 묶음의 충족 순위 부여 규칙, NEEDS_*면 UNDETERMINED, INELIGIBLE이면 NONE

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run pytest tests/test_judgment_cases.py tests/test_extraction_samples.py` | 통과 (judgment 91개, 샘플 26개) |
| 일부러 틀린 정답 4개를 넣고 `uv run pytest tests/test_judgment_cases.py` | 4개 모두 잡힘. ① U4-08 RANK 3 결과를 NEEDS_INPUT으로 → 결합 검사 실패 ② U4-03(확정 미충족)에 소득 물을 칸 추가 → 물을 칸 검사 실패 ③ U4-06R을 AND 해석(RANK 1 INELIGIBLE, 물을 칸 없음)으로 → 결합·물을 칸 검사 실패 ④ U4-24 대표 사유를 UNSUPPORTED로 → 계약 모델이 거절. 확인 뒤 원래 파일로 되돌리고 다시 통과 확인 |
| `cd ai && uv run pytest` | 통과 (144개). `test_schema_export.py` 포함, 스키마 JSON 파일 영향 없음 |
| `cd ai && uv run ruff check .` | 통과 |
| `cd ai && uv run ruff format --check .` | 통과 (28개 파일) |
| 눈으로 대조 | U4-21 규칙 값이 PoC 161 구리·남양주 파싱 원문과 같다(C-447f24b0-0012 `1986.08.06.~2007.08.05`, C-447f24b0-0024 `1986.08.05∼2007.08.04`). U4-08이 183 보고서의 예시 01 판정(2순위 NEEDS_INPUT·FIELD_MISSING, 3순위 ELIGIBLE, 예상 3순위, 부모 2명 소득을 물음)과 같다. U4-01의 합산 6,800,000 ≤ 8,168,429(3인)도 183 ④와 같다 |

- 생략·실행 불가 항목과 이유: 183 예시 01 JSON 원본은 받지 못해(지영 PoC 폴더) 칸 단위로 비교하지 못했다. 보고서 본문의 판정 값과만 맞췄다. 판정 엔진이 없어 조건별 결과가 맞는지는 238에서 확인한다.
- 최신 기준 브랜치 반영 여부: `git fetch origin develop` 뒤 HEAD = origin/develop = `0d9cd14` 확인.

## 5. 남은 것·위험

- 미충족 완료 기준: "정답 JSON 위치를 재현과 정하고, 리뷰와 대상 브랜치 Merge" — 위치(`ai/tests/fixtures/judgment_cases`)는 정했고, 리뷰·머지는 남았다.
- 남은 작업·위험:
  - 담당·`contract.py` 들이기: 182는 지영님 티켓이고 지영님 파일 머리에 "팀 저장소로 옮기지 않는다"고 적혀 있었다. 들이는 것과 담당을 지영님께 확인받아야 한다(계획서 열린 질문 1·2).
  - R1은 석호·재현 확인 전이다. 바뀌면 U4-06R을 고친다.
  - 사용자 사실 칸 이름, `EMPLOYED`, 표기 태그, 세대원 빠진 칸 표기(`M1.monthly_income`)는 임시다(U1·R8).
  - 183 계약에서 찾은 점(지영님께 넘김): `Rank`에 `basis_rule_ids`를 비워도 되는 상태(UNDETERMINED·NONE)가 모델로 구분되지 않는다. `missing_fields`의 세대원 표기가 계약에 없다.
  - 구리·남양주 샘플은 공급 배정이 없어 n/m을 단지 4개로 셌다.
  - U4-12는 231로 넘겼다.
- 전달 상태: 커밋 3개 완료(`c707fae` 계약 모델, `38d89d9` 정답 JSON·검사, 계획서·결과 문서). push·MR 전이고 별도 허락이 필요하다. Jira 상태는 바꾸지 않았다.
