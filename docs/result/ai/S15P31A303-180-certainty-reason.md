# S15P31A303-180 — 판정 확정도 덮기 사유 코드 정리

## 1. 머리말

- 티켓: [S15P31A303-180](https://ssafy.atlassian.net/browse/S15P31A303-180)
- 브랜치: `feat/S15P31A303-180-certainty-reason`
- 계획서: [S15P31A303-180-certainty-reason.md](../../plan/ai/S15P31A303-180-certainty-reason.md)
- 한 줄 요약: 확정도 덮기(-270 D12)의 사유를 임시값 `NO_EVIDENCE`에서 새 코드 `CLAUSE_UNCERTAIN`(공고문 해석이 확실하지 않음)으로 바꿨다. `NO_EVIDENCE`는 본래 뜻(검증된 규칙이 없는 경로, 근거가 원문에 없는 검증 실패 규칙)에만 남는다. BE 문구와 판정·근거 API 명세 사유 코드 표도 맞췄다.

## 2. 구조

```
ai/src/oinkoink_ai/judgment/contract.py   # ReasonCode·REASON_SIDE에 CLAUSE_UNCERTAIN(공고 원문 쪽), 두 코드 뜻 주석
ai/src/oinkoink_ai/judgment/evaluate.py   # D12 덮기 사유 CLAUSE_UNCERTAIN
ai/tests/judgment/test_evaluate.py        # D12 기대 사유 2곳, 검증 실패 규칙은 NO_EVIDENCE 그대로 1개 추가
backend/.../judgment/application/JudgmentPhrases.java        # CLAUSE_UNCERTAIN 문구 한 줄
backend/.../judgment/application/TrackJudgmentAssemblerTest.java  # 새 문구 확인 1개
docs/api/notice-analysis-api.md           # 13절 reasonCode(사유 코드) 표 새로
```

## 3. 코드

| `NO_EVIDENCE`가 나오던 곳 | 뜻 | 지금 |
| --- | --- | --- |
| `evaluate.py` D12 확정도 덮기 | 기준은 찾았지만 원문 해석이 확실하지 않음 | **`CLAUSE_UNCERTAIN`** |
| `combine.py` 규칙이 없는 경로 | 검증된 규칙이 없음(-272) | `NO_EVIDENCE` 그대로 |
| 검증 실패 규칙(`UNRESOLVED`)의 `failure_reasons` | 숫자·날짜·근거 id가 원문에 없음 | `NO_EVIDENCE` 그대로 |

- **이름:** `CLAUSE_UNCERTAIN`은 같은 공고 원문 쪽 사유 `CLAUSE_CONFLICT`(조항끼리 다름)와 맞췄다.
- **대표 사유 순서:** 공고 원문 쪽(`REASON_SIDE` 1)이다. D12 덮기는 이 사유 하나만 붙여 다른 사유와 겨루지 않는다. 검증 실패·미지원·기준일 덮기가 먼저 걸리면 D12는 걸리지 않는다(지금 코드 순서 그대로).
- **BE 문구:** `JudgmentPhrases`에 "공고문 해석이 확실하지 않아 원문 확인이 필요해요"를 더했다.
  - BE는 사유를 문자열로 받아 Java DTO는 바꿀 곳이 없다.
  - 모르는 코드는 기본 문구("공고문 또는 기관 확인이 필요해요")로 보인다. 그래서 AI·BE 배포 순서가 달라도 깨지지 않는다.
- **API 명세:** 지금까지 사유 코드 목록이 없어 13절에 표(코드·쪽·뜻·BE 문구)를 새로 뒀다. 다른 코드의 뜻·문구는 지금 코드와 `JudgmentPhrases` 그대로 옮겼다.

### 실제 데이터에서 바뀌는 것 (개발 DB 공개 차수 6개 공고, 평가셋 71케이스)

- "확인 필요" 경로의 대표 사유: `CLAUSE_UNCERTAIN` 18건. 전에는 이 18건이 모두 `NO_EVIDENCE`("공고문에서 이 기준을 찾지 못했어요")로 보였다. 나머지는 `FIELD_MISSING` 63·`BASE_DATE_UNKNOWN` 7·`USER_UNKNOWN` 1이다.
- 조건 사유: `CLAUSE_UNCERTAIN` 89건, `NO_EVIDENCE` 22건(검증 실패 규칙, 본래 뜻)이다.
- 평가 실행기 결과(합격 여부·지표·케이스별 채점)는 171과 같다. 평가셋에 대표 사유를 `NO_EVIDENCE`로 기대한 케이스가 없다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest tests/judgment` | 178 passed. U4·MT 정답 12건 그대로(정답에 D12가 없고, MT의 `NO_EVIDENCE`는 규칙 없는 경로) |
| `ai/`에서 `uv run pytest` | 702 passed, 33 skipped(로컬 PostgreSQL이 필요한 기존 DB 테스트) |
| `ai/`에서 `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `uv run python -m oinkoink_ai.evaluation --extraction-dir <개발 DB 공개 차수 6개>` | 6개 상품 불합격, 171 보고서와 지표·케이스별 채점 같음 |
| `backend/`에서 `./gradlew checkstyleMain checkstyleTest test --tests '*TrackJudgmentAssemblerTest*'` | 성공, `TrackJudgmentAssemblerTest` 10건 통과(새 1건 포함) |
| `backend/`에서 `./gradlew build`(Docker 켜고 Testcontainers 포함) | BUILD SUCCESSFUL, 테스트 144건 실패 0 |
| `git diff --check` | 통과 |

- 생략·실행 불가 항목과 이유: 개발 서버 판정 API로는 확인하지 않았다. 판정 개방이 모두 닫혀 있어 개발 서버 판정은 `NOT_SUPPORTED`다(-171).
- 최신 기준 브랜치 반영 여부: 작업 시작(`a2ab56b`) 이후 develop 변경 없음을 확인했다. push 전에 한 번 더 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 판정 계약 문서와 Java DTO·화면 문구 담당 반영의 **석호님 확인**(MR 리뷰)
  - 리뷰와 develop Merge
- 남은 작업·위험:
  - -270 Q2는 "은진·재현에게 사유 코드 확인"으로 남아 있다. MR에서 재현님 확인을 받는다.
  - 노션 "0 용어·ID"와 U4 사유 표(화면 표시값)에 `CLAUSE_UNCERTAIN`을 더해야 한다. 저장소 밖이라 노션에서 고친다.
  - 확정도 덮기가 많은 것은 추출의 확정도 과다 탓이다(재현님 쪽). 이번에는 사유 이름만 바꿨다.
- 전달 상태: 로컬 변경만. 커밋·push·MR 하지 않음.
