# S15P31A303-180 — 판정 확정도 덮기 사유 코드 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-180](https://ssafy.atlassian.net/browse/S15P31A303-180)
- 브랜치: `feat/S15P31A303-180-certainty-reason`
- 완료 기준:
  - [ ] 확정도 덮기에 전용 사유 코드가 붙고, `NO_EVIDENCE`는 본래 뜻에만 쓰인다(테스트)
  - [ ] 판정 계약 문서와 Java DTO·화면 문구 담당에게 반영됐다(석호 확인)
  - [ ] 리뷰와 develop Merge

크기: 보통(2 SP). AI 판정 계약·엔진 각 한 줄, 테스트, BE 문구 한 줄, API 명세 사유 코드 표를 바꾼다.

## 왜 필요한가

엔진은 확정도가 `NEEDS_REVIEW`인 규칙이 충족돼도 "확인 필요"로 덮는다(-270 D12). 이때 사유 코드가 임시값 `NO_EVIDENCE`(-270 Q2)라, BE 화면에 **"공고문에서 이 기준을 찾지 못했어요"**가 나온다.

실제로는 기준을 찾았지만 해석이 확실하지 않은 경우다. -283·-233에서 "확인 필요"의 가장 흔한 사유가 이것이었다(전북·든든·김제·SH 대부분).

## 지금 `NO_EVIDENCE`가 나오는 곳

| 곳 | 뜻 | 이번에 |
| --- | --- | --- |
| `judgment/evaluate.py` D12 확정도 덮기 | 원문 해석이 확실하지 않음 | **새 코드로 바꾼다** |
| `judgment/combine.py` 규칙이 없는 경로 | 검증된 규칙이 없음(-272 열린 질문 4) | 그대로 둔다(본래 뜻) |
| 검증 실패 규칙(`UNRESOLVED`)의 `failure_reasons` | 숫자·날짜·근거 id가 원문에 없음 | 그대로 둔다(본래 뜻) |

## 정한 것

| # | 항목 | 결정 |
| --- | --- | --- |
| 1 ★ | 새 사유 코드 | **`CLAUSE_UNCERTAIN`**(공고문 해석이 확실하지 않음). 같은 쪽의 `CLAUSE_CONFLICT`(조항끼리 다름)와 이름을 맞췄다 |
| 2 | 사유 순서 | 공고 원문 쪽(`REASON_SIDE` 1). 같은 쪽 안에서는 지금처럼 먼저 붙은 사유가 대표다 |
| 3 | 엔진 | D12 덮기만 `CLAUSE_UNCERTAIN`. 규칙 없는 경로·검증 실패 사유의 `NO_EVIDENCE`는 그대로 |
| 4 ★ | BE 화면 문구 | `JudgmentPhrases`에 `CLAUSE_UNCERTAIN` → **"공고문 해석이 확실하지 않아 원문 확인이 필요해요"** 한 줄을 더한다(이 MR, 석호님 리뷰). 지금은 모르는 코드라 기본 문구("공고문 또는 기관 확인이 필요해요")가 나오므로 BE가 먼저 배포돼도 깨지지 않는다. Java DTO는 사유를 문자열로 받아 바꿀 곳이 없다 |
| 5 | 계약 문서 | `contract.py` `ReasonCode`·`REASON_SIDE`에 더한다. 판정·근거 API 명세(`docs/api/notice-analysis-api.md`) 13절에 사유 코드 표를 새로 둔다(지금은 목록이 없다). 노션 "0 용어·ID"·U4 사유 표는 저장소 밖이라 따로 고친다 |

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/judgment/contract.py`: `ReasonCode`·`REASON_SIDE`에 `CLAUSE_UNCERTAIN`.
- `ai/src/oinkoink_ai/judgment/evaluate.py`: D12 덮기 사유를 `CLAUSE_UNCERTAIN`으로. "-270 Q2 임시" 주석을 정리한다.
- `ai/tests/judgment/test_evaluate.py`: D12 테스트 2개의 기대 사유를 바꾸고, 규칙 없는 경로·검증 실패 규칙이 `NO_EVIDENCE` 그대로인지 확인을 더한다.
- `backend/src/main/java/com/oinkoink/domain/judgment/application/JudgmentPhrases.java`: 문구 한 줄.
- `backend/src/test/java/com/oinkoink/domain/judgment/application/TrackJudgmentAssemblerTest.java`: 새 코드 문구 확인 한 줄(기존 테스트 모양에 맞춤).
- `docs/api/notice-analysis-api.md`: 13절 "사유 코드" 표(코드·쪽·뜻·BE 문구).
- `docs/plan/ai/S15P31A303-180-certainty-reason.md`, `docs/result/ai/S15P31A303-180-certainty-reason.md`: 계획서·결과 문서.

## 검증 — 단계 → 확인 방법

- 엔진 → `ai/`에서 `uv run pytest tests/judgment`(U4·MT 정답 12건 포함. 정답 케이스에는 D12가 없어 바뀌지 않아야 한다)
- 전체 AI → `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`
- 평가셋 → 평가 실행기를 233과 같은 개발 DB 공개 차수 6개로 돌려 결과·사유만 바뀌고 합격 여부·경로 일치는 그대로인지 확인(평가셋은 대표 사유를 `NO_EVIDENCE`로 기대하는 케이스가 없다)
- BE → `backend/`에서 `./gradlew test --tests '*TrackJudgmentAssemblerTest*'`(가능하면 전체 `./gradlew test`)

## 하지 않을 것

- D12 덮기 규칙 자체(언제 덮는지) 바꾸기, 추출의 확정도 과다 고치기(재현님 쪽).
- `NO_EVIDENCE`의 BE 문구 바꾸기.
- 노션 "0 용어·ID"·U4 사유 표 수정(저장소 밖, 사용자가 노션에서).

## 열린 질문

- ★ 1번 코드 이름 `CLAUSE_UNCERTAIN`과 4번 문구를 이대로 쓸지 정해 주세요. 다른 후보는 `INTERPRETATION_UNCERTAIN`이다. Q2는 "은진·재현에게 확인"으로 남아 있어, MR에서 재현·석호님 확인을 받는 안을 추천한다.
- ★ 4번 BE 한 줄을 이 MR에 넣는 안을 추천한다. 석호님이 직접 넣기를 원하면 AI 쪽만 바꾸고 BE는 공유만 한다.
