# S15P31A303-448 — 자격완화 공고의 배제 요건과 재계약 규칙으로 틀리는 판정 수정

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-448
- 브랜치: `fix/S15P31A303-448-relaxed-notice`
- 계획서: [S15P31A303-448-relaxed-notice.md](../../plan/ai/S15P31A303-448-relaxed-notice.md)
- 한 줄 요약: 자격완화 공고가 배제한 소득·총자산 규칙을 후처리로 빼고, 엔진에서 재계약 규칙과 답하기 전 탈락을 고쳤다. 익산 재생에서 기대한 판정을 확인했고, 개발 DB 적재는 머지·배포 뒤에 한다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/validate/notice_finish.py` | `_drop_excluded_requirements` 추가 |
| `ai/src/oinkoink_ai/judgment/evaluate.py` | `_UNCOUNTED_STAGES`, `_wait_for_input` 추가 |
| `ai/src/oinkoink_ai/judgment/engine.py`, `backend/src/main/resources/application.yml` | 엔진 버전 `0.4.1` |
| `ai/tests/validate/test_notice_finish.py`, `ai/tests/judgment/test_evaluate.py` | 테스트 |

## 3. 코드

- **배제 규칙:** 잘못 빼면 잘못된 지원 가능이 나오므로 조건을 좁혔다. 공고에 완화 문구가 있고, 적용단위 없는 `APPLY`·`ELIGIBLE` 규칙이며, 주제가 `INCOME`·`ASSET`이고, 규칙의 근거 조항에 그 주제의 배제 문구가 있어야 뺀다. 같은 규칙 합치기 전에 빼서 합쳐진 근거로 넓게 걸리지 않게 했다. 뺀 규칙은 `dropped_rule_ids`와 `notice_marks`에 남는다.
- **재계약 규칙:** `RENEW`를 `counted`에서 뺐다. 조건 목록에는 그대로 나온다. `MOVE_IN` 등은 그대로다.
- **충돌 묶음:** `MET`과 `NOT_MET`이 함께 있지 않고 `NEEDS_INPUT`이 있으면 `NOT_MET`을 입력 필요로 맞춘다. 답을 받은 뒤 동작은 그대로이고 지원 가능이 새로 생기지 않는다.
- **엔진 버전:** 같은 입력에 결과가 바뀌는 수정이라 올렸다. 서버 env에 `JUDGMENT_ENGINE_VERSION`이 없어 `application.yml` 기본값을 쓴다.
- **값참조표:** 쓰이지 않는 `LT-…-B11-01`이 남는다. 재생에서 검증에 걸리지 않아 빼지 않았다.

### 가독성 검토

- `_drop_excluded_requirements`는 조건을 한 `if`에 모아 빠지는 경우를 한곳에서 읽게 했다. 문구는 주제별 표(`_EXCLUDED_REQUIREMENTS`)로 뺐다.
- `_wait_for_input`을 따로 두어 `_resolve_conflict`의 흐름을 그대로 뒀다.
- 남은 한계: 배제 문구를 정규식으로 찾아 표기가 다르면 놓친다.

## 4. 검증 결과

GMS·Upstage를 부르지 않았다. 재생은 0크레딧(LLM 기록 재사용 24회)이다. 서버는 읽기만 했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest`(`ai/`) | 1061 passed, 38 skipped(DB 테스트). 이 뒤에 엔진 버전만 올렸다 |
| `uv run pytest tests/judgment tests/evaluation`(버전 올린 뒤) | 224 passed |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `./gradlew test --tests '*judgment*'`(JDK 21) | 149개 중 111개 통과, 38개 실패. 실패는 모두 Docker를 못 찾아 Testcontainers 컨텍스트를 못 띄운 것(`AssessmentConditionServiceTest`, `NoticeJudgmentRecordTest`, `NoticeAssessmentServiceTest`, `MyTrackServiceTest`) |
| 익산 `run-local --replay` | 규칙 14개 → 12개. `B11-02`·`B11-03`만 빠지고 `B02-01`·`B11-04`는 남음. `PARTIALLY_UNRESOLVED`는 `B03-01` 때문에 그대로 |
| 재생 결과를 엔진으로 판정 | 아래 표 |
| `python -m oinkoink_ai.evaluation`(11/04 공개 차수 파일) | 6개 상품 지표가 11/04와 같음. 5개 합격, SH 행복주택 12/27 불합격(기존), 잘못된 지원 가능 0. 버전을 올리기 전에 돌렸다 |
| 개발 DB 공개 공고 9건에 배제 조건 적용(읽기만, 조건을 스크립트로 옮겨 실행) | 익산의 2개만 해당. `RENEW` 규칙도 익산뿐 |

| 가상 사용자 | 자가 확인 | 수정 전 | 수정 후 |
| --- | --- | --- | --- |
| 요건 충족 | 미답 | `NEEDS_INPUT` | `NEEDS_INPUT` |
| 요건 충족 | 모두 답함(완화 예) | `NEEDS_REVIEW` | `ELIGIBLE` |
| 요건 충족 | 모두 답함(완화 아니오) | `NEEDS_REVIEW` | `NEEDS_REVIEW` |
| 월소득 3,000만 원 | 모두 답함(완화 예) | `INELIGIBLE` | `ELIGIBLE` |
| 총자산 10억 원 | 모두 답함(완화 예) | `INELIGIBLE` | `ELIGIBLE` |
| 주택 소유 | 미답 | `INELIGIBLE` | `NEEDS_INPUT` |
| 주택 소유 | 모두 답함(완화 예) | `NEEDS_REVIEW` | `NEEDS_REVIEW` |
| 주택 소유 | 모두 답함(완화 아니오) | `INELIGIBLE` | `INELIGIBLE` |
| 자동차 1억 원 | 모두 답함(완화 예) | `INELIGIBLE` | `INELIGIBLE` |

- 생략·실행 불가 항목과 이유: DB 테스트와 backend Testcontainers 테스트는 로컬에 Docker가 꺼져 있어 돌리지 못했다. 앱 화면과 서버 적재 뒤 판정은 아직 보지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`4c978d9`)에서 브랜치를 땄다. push 전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 개발 DB에 익산 새 차수 적재와 서버 판정 확인.
- 남은 작업·위험:
  - **S15P31A303-392:** 자가 확인이 없어지면 재추출 전까지 익산에 `ELIGIBLE`이 다시 나오지 않을 것으로 본다. 티켓 본문을 읽고 판단한 것이고 돌려 보지는 않았다.
  - **다른 표기:** 다른 표기의 완화 공고는 놓칠 수 있다. 근본 해결은 S15P31A303-415에서 본다.
  - **주택 없는 사람의 "아니오":** 완화 질문에 "아니오"로 답하면 `NEEDS_REVIEW`다. 소형·저가주택을 판정할 칸이 없어 자가 확인으로 둔다.
  - **소득 증빙 서류:** 규칙이 빠지며 서류 `B16-08`의 규칙 연결이 사라진다. 서류는 그대로 남는다.
  - **QA:** 11/6 13:00 전에 머지·배포·적재가 끝나지 않으면 국민임대를 닫을지 재현님이 정한다.
