# S15P31A303-352 — 공고 상세 판정·근거 API 계약 열린 결정 정리

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-352
- 브랜치: `docs/S15P31A303-352-assessment-api-decisions` (develop `ecd91ce`에서 분리)
- 계획서: [S15P31A303-352-assessment-api-decisions.md](../../plan/backend/S15P31A303-352-assessment-api-decisions.md)
- 한 줄 요약: 공고 상세 「내 분석」 API 명세의 열린 결정 14개를 정해 본문과 15장 「결정 기록」에 적었다. 노션 「FE-BE API 명세서(10/30)」의 최신 변경(11/02 이름 변경, A10 공고 첨부 목록·`openAction` 값)도 함께 반영했다. AI와 정할 4개는 11/02 추출 담당(재현) 답변대로 적었고, 답변에서 새로 나온 3개(`INCOME_ASSET`, 선정 단계 순서, SH 선정 방식 누락)는 담당과 함께 남겼다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `docs/api/notice-analysis-api.md` | 11/02 이름 변경, -352 결정 반영, 15장 「결정 기록」 |
| `docs/plan/backend/S15P31A303-352-assessment-api-decisions.md` | 결정안과 근거, 사용자 확인 |
| `docs/result/backend/S15P31A303-352-assessment-api-decisions.md` | 이 문서 |

명세에서 바뀐 절:

| 절 | 변경 |
| --- | --- |
| 머리 | 「11/02 용어사전·추출 코드에 맞춘 것」(A10 줄 포함), 「11/02 BE 결정」 |
| 0.1 | 용어 표(새 절) |
| 1 | A10 줄 |
| 1.1 | 근거 흐름에 A10. A1이 `NOT_EVALUATED`·`NOT_SUPPORTED`도 200으로 답함 |
| 2 | A안 채택, B안 채택하지 않음 |
| 4 | 재사용 기준·동시 POST·`retryAfterSeconds`·`assessmentId` 형식, `autoTransferTrackId` v1 `null`, 추가 확인 표에 상태 칸 |
| 5 | A안 표기, `causeMembers`·`missingFields` 변환 규칙, `checkGuide` v1 `null`, 추가 확인 표에 상태 칸 |
| 7 | `shortfallTransferTrackId` v1 `null`, 추가 확인 표에 상태 칸 |
| 8 | `If-Match` 없음, 저장 위치 |
| 9·10·11 | A7은 판정 기록의 공고 버전, A8은 현재 공고 버전, `isPreviousNotice`, `pageLabel` 확정. `document.kind`·`format` 표, `categoryLabel`, `openAction`은 A10 값 |
| 12 | A9를 부르는 조건(`EXTERNAL_LINK`는 부르지 않음), 응답 JSON 검토 필요 |
| 13 | A10 공고 첨부 목록(새 장, 노션 원문 그대로) |
| 14·15 | (장 번호 하나씩 밀림) 판정 처리 값 `JUDGED`·`NOT_SUPPORTED`, 종합 결과 표, 정상 상태 목록 |
| 16 | 「열린 결정」 → 「결정 기록」(API 계약·구현·데이터 연결·AI와 정한 부분·답변에서 새로 나온 것) |
| 5·7 (AI 답변) | `itemCode`는 `Condition.topic_code`로 받음, `INCOME_ASSET` 결정 필요, `stepCodes` 고정 목록 8개, 전환 대상 ID는 추출 코드가 채우고 BE가 `trackId`로 바꿈 |

## 3. 코드

문서 전용 작업이다.

- **원본은 노션 「FE-BE API 명세서(10/30)」다.** Drive 사본(`자율 프로젝트 › 문서 DB › FE-BE API 명세서(10/30)`)은 11/02 확인 때 10/30 수정본에 멈춰 있어, 사용자가 붙여 준 노션 본문을 기준으로 했다.
- **붙여 넣은 문서로 덮어쓰지 않았다.** FE가 공유한 11/02 문서에는 저장소에만 있는 두 부분이 빠져 있었다: 조건 `result` 설명(-233)과 `reasonCode` 사유 코드 표(-180). 그래서 저장소 파일에 11/02 변경분만 넣었다.
- **결정은 지금 코드·DB로 할 수 있는 것을 기준으로 했다.**
  - `assessmentId`: 판정 기록(`housing.assessment_record`)이 공고당 한 행이고 모든 신청 구분이 그 안에 있다. 기록을 쪼개는 DDL 변경 없이 A안을 쓰려고 `기록 ID:trackId` 문자열로 정했다.
  - A2 동기: 상세 판정 시간 상한이 1.5초(`application.yml` `detail-timeout`)다.
  - 전환 대상 ID: 추출 값 `rejected_transfer`·`shortfall_transfer`가 원문 문자열이라(`ai/.../schema/models.py`, `extract/llm_models.py`) v1은 `null`로 두고 AI 논의 항목에 더했다.
  - `checkGuide`: DB·추출 스키마에 도움말 칸이 없어 v1은 `null`, 출처는 -309에서 정한다.
  - `relation` 되돌리기: `TrackJudgmentAssembler.findRelations`가 이미 같은 표를 만든다.
  - A6: `notice_specific_response`(회원·공고 유일)의 `apply_track_id`에 저장하면 돼 새 테이블이 필요 없다.
- **A8은 현재 버전만.** `PREVIOUS` 판정 근거를 A8에서 버전별로 열게 하면 A8이 사용자 판정과 묶인다. 판정 당시 근거는 A7이 기록의 공고 버전으로 주도록 나눴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `grep -n "evaluation\|/analysis\|judgmentState\|JUDGMENT_NOT_FOUND\|nextAction" docs/api/notice-analysis-api.md` | 머리의 11/02 변경 기록 두 줄에만 나온다 |
| `git diff --check` | 통과 |
| `grep -n "^## "` | 0·0.1·1~16장 순서, 장 번호 언급(16장·13장 A10)이 새 번호와 맞음 |
| 티켓 1·2 항목 14개 ↔ 15장 표 | 15장 API 계약 6행 + 구현·데이터 연결 8행, 본문 절과 대조함 |
| 근거 파일 확인 | `assessment_record` DDL, `ReuseKeyCalculator`, `application.yml` 시간 상한, `contract.py` `Track`, `SelectionMethod`, `TrackJudgmentAssembler`, `notice_specific_response` DDL, `source_evidence` 유일 제약을 열어 확인 |
| 애플리케이션 테스트 | 생략. 문서만 바뀌었다 |

## 5. 남은 것·위험

완료 기준:

- [x] **3의 항목에 AI 담당 답변 기록**: 11/02 재현 답변을 16장 「AI와 정한 부분」에 적었다.
- [ ] **변경된 명세를 FE와 공유**: 따로 전달하지 않고, 사용자가 노션 「FE-BE API 명세서(10/30)」 상단 「백엔드 담당자 확인&결정 필요」 목록을 고쳐 공유한다. 아직 고쳤는지 확인하지 못했다.

위험:

- `INCOME_ASSET`은 명세에만 있고 추출은 `INCOME`으로 낸다. FE·AI가 정하기 전까지 소득·자산 묶음 규칙은 "소득"으로만 보인다.
- AI 답변에 따른 후속 작업(`topic_code`를 판정 응답에 싣기, 기준표 원문 이름 정리, 선정 단계 코드 목록, 전환 대상 ID 채우기 337)은 AI 쪽 일이다. BE는 -355·-357에서 받아 쓴다.

- A10에서 BE가 정할 두 가지(받지 않은 공고문 HWP를 어느 PDF에 붙일지, A9 응답 JSON)는 -301에서 정한다고 적었다.

- A7 근거 조회는 판정 기록 JSON에 `evidence_clause_ids`가 남아 있다는 가정이다. -301 첫 단계에서 확인한다.
- FE 코드(`features/announcementDetail`, `features/evidence`)는 아직 예전 이름(`/analysis`, `evaluationId`, `JUDGMENT_NOT_FOUND`)을 쓴다. FE가 바꾸기 전까지 실 API와 맞지 않는다.
- 구현 티켓(-355·-251·-356·-357·-358·-301)의 Jira 본문은 예전 이름 그대로다. 각 티켓을 시작할 때 고친다.

전달 상태: 미커밋, 미push, MR 없음.
