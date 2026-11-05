# S15P31A303-352 — 공고 상세 판정·근거 API 계약 열린 결정 정리

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-352
- 브랜치: `docs/S15P31A303-352-assessment-api-decisions`
- 완료 기준:
  - [ ] 1·2의 항목마다 결정 또는 담당·기한이 명세에 기록됨
  - [ ] 3의 항목에 AI 담당 답변 또는 논의 일정이 기록됨
  - [ ] 변경된 명세를 FE와 공유함

## 왜 필요한가

A1~A9 구현 티켓(-355·-251·-356·-357·-358·-301)이 모두 이 결정을 따르게 되어 있다. FE는 -325·-326에서 명세 v0.3 경로로 이미 연동해 두어서, BE가 결정을 미루면 실 API 확인이 계속 막힌다. 결정은 지금 코드·DB에서 할 수 있는 것을 기준으로 정하고, 못 하는 것은 v1 처리와 담당을 적는다.

같은 브랜치에서 FE가 공유한 11/02 이름 변경(`assessment`·신청 구분·`linkAction` 등)도 명세에 반영한다(작업 트리에 반영해 둠).

## 결정안 — 근거

### 1. API 계약

| 항목 | 결정안 | 근거 |
| --- | --- | --- |
| A2 동기/비동기 | **동기.** 판정 API를 바로 부르고 결과를 저장해 응답한다. `UPDATING`은 판정이 오래 걸릴 때가 아니라 공고 쪽이 분석·정정 반영 중(판정 API `NOT_READY`)일 때만 쓴다. 이전 기록이 있으면 `freshness: PREVIOUS`로 함께 내린다. `retryAfterSeconds`는 `UPDATING`일 때 30, 그 밖에는 `null` | 상세 판정 시간 상한이 1.5초(`application.yml` `detail-timeout`). -236이 이미 `NOT_READY` → `UPDATING` + 이전 결과로 처리한다 |
| A1 재사용 기준 | **-236 재사용 키 그대로.** 회원·입력 버전·공고 버전·규칙 차수·스키마 버전·엔진 버전·판정 요청 본문(지정 신청 구분·공고별 답변·선택값·자가 확인 답 포함)이 같고, 신청일 기준 판정(`uses_apply_date`)이면 같은 KST 날짜일 때만 재사용한다. 하나라도 다르면 `404 ASSESSMENT_NOT_FOUND`. A1은 판정 API를 부르지 않는다. 프로필이 없으면 `200 NOT_EVALUATED`, 판정을 열지 않은 상품이면 `200 NOT_SUPPORTED`로 A1에서 바로 답한다(POST가 필요 없어서) | `ReuseKeyCalculator`, `NoticeJudgmentService` |
| 동시 POST | **중복 기록을 허용한다.** 같은 기준이면 결과가 같고, 기록은 추가만 하며(`assessment_record`는 UPDATE 금지), A1은 최신 1건을 읽는다. DB 유일 제약·잠금은 v1에 두지 않는다 | 재사용 키에 유일 제약이 없다. 중복의 해는 행이 하나 더 생기는 것뿐이다 |
| A3/A4 조회 단위 | **A안 유지.** 판정 기록은 공고당 한 행(모든 신청 구분이 한 행의 JSON에 들어 있음)이라, `assessmentId`는 `"{assessment_record_id}:{trackId}"` 형식의 문자열로 만든다. FE는 이 값을 해석하지 않고 그대로 쓴다. BE는 나눠서 기록 소유자와 신청 구분을 확인한다 | FE -325·-326이 A안 경로로 이미 연동함. 기록을 신청 구분별로 쪼개는 DDL 변경 없이 된다 |
| `NO_MATCH` 신청 구분의 `assessmentId` | **판정 기록이 있으면 모든 신청 구분에 준다.** `NO_MATCH`도 기록 안에 결과가 있으므로 A3·A4를 열 수 있다. `null`은 판정 기록이 없을 때(`NOT_EVALUATED`·`NOT_SUPPORTED`·`FAILED`이고 이전 기록 없음)만이다. 엔진이 `NO_MATCH` 신청 구분의 조건을 비워 보내면 A3는 빈 `conditions[]`를 낸다 | 엔진 응답 `tracks[]`가 신청 구분마다 `conditions`를 갖는다(`contract.py` `Track`) |
| A6 `If-Match` | **쓰지 않는다.** 본인 한 사람이 값 하나를 덮어쓰는 것이라 마지막 저장을 따른다 | `notice_specific_response`(회원·공고 유일)의 `apply_track_id`에 저장하면 되고 새 테이블이 필요 없다 |

### 2. 구현·데이터 연결

| 항목 | 결정안 | 근거 |
| --- | --- | --- |
| `autoTransferTrackId` | **v1에서는 연결하지 못한다. 항상 `null`.** 추출 값 `selection_method.rejected_transfer`가 신청 구분 ID가 아니라 원문 문자열이다. 신청 구분 ID로 추출할지는 재현과 논의(3과 함께) | `ai/src/oinkoink_ai/schema/models.py` `SelectionMethod`, `extract/llm_models.py` "탈락 시 … 원문(문자열)" |
| `shortfallTransferTrackId` | **위와 같다. 항상 `null`** | `shortfall_transfer`도 원문 문자열 |
| `checkGuide` | **v1은 항상 `null`.** 질문 도움말 원문을 저장하는 곳이 지금 없다. 출처는 -309(추가 질문)에서 질문 목록을 정할 때 함께 정한다 | DDL·AI 스키마에 도움말 칸이 없다 |
| `member_id` → `relation` | **된다.** 판정 요청의 세대원 `member_id`·`relation` 표를 되돌려 붙인다. 표에 없는 id면 `relation: "HOUSEHOLD_MEMBER"` | `TrackJudgmentAssembler.findRelations`가 이미 같은 표를 만든다 |
| `missing_fields` → `{field, relation}` | **된다.** `.`이 있고 앞부분이 요청 세대원 id면 `{field: 뒷부분, relation}`, 아니면 `{field: 전체, relation: null}` | 판정 계약의 `M1.monthly_income` 형식 |
| A7 구조 | **유지.** 판정 기록의 조건·순위·가점 결과에 있는 `evidence_clause_ids`로 기록의 공고 버전(`notice_version_id`)에서 `source_evidence`를 찾는다. 이전 판정이어도 기록 당시 버전으로 찾는다 | `source_evidence`가 공고 버전별로 유일(`uq_source_evidence__source_version`). 기록에 근거 id가 남는지는 -301 구현 첫 단계에서 확인 |
| A8 `PREVIOUS` | **A8은 항상 현재 공고 버전 기준.** 공고 데이터라서 사용자 판정 시점과 묶지 않는다. 이전 판정의 근거는 A7이 기록 당시 버전으로 준다. `isPreviousNotice`는 A7에서만 `true`가 될 수 있다 | A8은 `noticeId`만 받는다 |
| `pageLabel` | **명세대로 확정.** `printed_page`가 있으면 그 문자열(2-up "22-23" 포함), 없으면 `pageIndex + 1`. 쪽이 없는 근거(엑셀 행 등)는 `null` | `source_evidence.payload` 계약의 `printed_page`(문자열) |

### 3. AI와 함께 정할 것

`topic_code`·`lookup_table` 기준 종류·`selection_method.steps` 고정 목록, 그리고 위 전환 대상 ID 추출. 재현에게 질문하고 받은 답 또는 논의 일정을 명세에 적는다. 답이 오기 전까지는 명세의 임시 규칙(마지막 조각·원문 이름·`OTHER`)을 그대로 둔다.

## 할 일 — 파일 단위

- `docs/api/notice-analysis-api.md`
  - 11/02 이름 변경 반영(작업 트리에 반영해 둠)
  - (11/02 추가) 노션 「FE-BE API 명세서(10/30)」 최신본의 A10 공고 첨부 목록·`openAction` 값·A9 호출 조건 반영, 이후 장 번호 하나씩 밀기(결정 기록은 16장). A10에서 BE가 정할 것은 -301 범위로 적는다
  - 15장 「열린 결정」을 「결정 기록」으로 바꿔 항목마다 결정·근거·담당을 적고, 정해지지 않은 3번 항목은 담당·논의 일정을 적는다
  - 본문 반영: 1.1 흐름(A1이 바로 답하는 상태), 4장(A1/A2 동기·재사용·`NO_MATCH`의 `assessmentId`·`retryAfterSeconds`·전환 ID `null`), 5장(`assessmentId` 형식, `checkGuide` v1 `null`, `missingFields` 나누기), 7장(`shortfallTransferTrackId` v1 `null`), 8장(`If-Match` 없음), 9~11장(A7 기록 버전 기준, A8 현재 버전, `pageLabel`)
  - 각 절의 「추가 검토·확인」 표에서 결정된 행을 결정 내용으로 바꾼다
- `docs/result/backend/S15P31A303-352-assessment-api-decisions.md`: 결과 문서
- Jira·메신저: 재현 질문(3번), FE 공유 문구는 초안만 만들어 사용자에게 드린다(보내는 건 사용자)

## 검증 — 단계 → 확인 방법

- 이름 변경 누락 → `grep -n "evaluation\|/analysis\|judgmentState\|JUDGMENT_NOT_FOUND\|nextAction"`이 변경 기록 줄에만 나온다
- 결정 누락 → 티켓 1·2의 14개 항목이 15장에 하나씩 있고, 본문 절과 서로 맞는다
- 근거 확인 → 결정안 표의 근거 파일·설정 값을 다시 열어 확인한다
- 문서만 바뀌므로 애플리케이션 테스트는 생략하고 결과 문서에 이유를 적는다. `git diff --check`는 실행한다

## 하지 않을 것

- A1~A9 코드 구현(-355·-251·-356·-357·-358·-301)
- DDL 변경(기록 분할·유일 제약·도움말 칸)
- AI 추출 스키마 변경(전환 대상 ID·`topic_code` 등)
- 구현 티켓의 Jira 본문 이름 바꾸기(`evaluationId` → `assessmentId` 등). 각 티켓을 시작할 때 고친다
- FE 코드의 이름 바꾸기(FE 담당)

## 열린 질문

11/02 사용자 확인: 결정안대로 반영한다.

1. `assessmentId` 형식 → `"{assessment_record_id}:{trackId}"`
2. 전환 대상 → v1은 `null`만 내리고 원문 필드는 더하지 않는다
3. 동시 POST → v1은 중복 기록 허용
