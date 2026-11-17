# S15P31A303-852 — 공고 상세 내 분석에서 상태 확인 중복신청 안내가 안 보이는 문제

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-852
- 브랜치: `fix/S15P31A303-852-notice-status-check-bar` (`origin/develop` 86435646에서 땄다)
- 완료 기준:
  - [ ] 공고 상세 내 분석에서 상태 확인 안내도 빨간 줄로 보인다(짧은 한 줄 문장). 신청 관리 카드는 그대로 숨긴다
  - [ ] 누르면 시트가 열리고, 확실하지 않은 안내는 타임라인 대신 이 공고 기준 설명 문장을 보인다
  - [ ] frontend 검사(lint·format:check·typecheck·test) 통과, 웹 목 화면 확인

## 왜 필요한가

-846에서 신청 관리 카드와 똑같이 상태 확인(`STATUS_CHECK`) 안내를 숨겼다. 카드는 같은 카드의 「진행 단계 알려 주기」가 이미 상태를 묻지만, 공고 상세는 아니다. 그리고 B14는 아래 경우 안내를 상태 확인으로 보낸다(백엔드 `MultipleApplicationRule`).

- 보는 공고에도 진행 중 기록이 있음 → 지금 제한을 「이 신청이 인정되지 않을 수 있어요」(`ALREADY_APPLIED_MAY_NOT_COUNT`)로 바꿈
- 조항이 지역 범위 → `RESTRICTED`·`MAY_BE_RESTRICTED`를 상태 확인으로
- 해제 날짜가 지남 → `RESULT_CHECK`
- 상대 기록 진행 단계 모름 → `STATUS_UNKNOWN`

그래서 11/17 실기기에서 공주 국민임대 서류 제출 완료 상태로 평택송화 국민임대를 열어도 안내가 하나도 없었다(사용자 확인: 백엔드·AI는 바뀐 것이 없음).

## 할 일 — 파일 단위

- `frontend/src/features/multipleApplication/cardBar.ts`
  - `getNoticePlaceBarText`: 상태 확인을 빼지 않는다. 지역 범위(`RESTRICTED`·`MAY_BE_RESTRICTED`)는 지금 문장 그대로, 나머지 상태 확인 문형은 짧은 문장(열린 질문). 카드 쪽 `getNoticeBarText`는 그대로 숨긴다
  - `getNoticeSheetContent`(`place: 'notice'`): 상태 확인 중 확실하지 않은 문형(`ALREADY_APPLIED_MAY_NOT_COUNT`·`STATUS_UNKNOWN`·`RESULT_CHECK`)은 타임라인 없이 제목 「이 공고 신청을 확인해 주세요」 + 본문(지금 공고 상세 문장, 예: 「공주시(…) 국민임대에 서류를 먼저 냈다면 이 신청은 인정되지 않을 수 있어요.」). 지역 범위는 지금처럼 타임라인 + 「지역에 따라 적용 범위가 달라요.」
- `cardBar.test.ts`: 상태 확인 줄·시트 경우를 더하고, -846의 「상태 확인은 줄을 두지 않는다」 테스트를 바꾼다

## 검증 — 단계 → 확인 방법

- 문장 → `cardBar.test.ts`
- 로컬 검사 4종 → `frontend`에서 `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`
- 웹 목 → 기록이 있는 공고(`mock-record-seoul`, 상태 확인만 오는 공고)에서 빨간 줄과 시트. 신청 관리 카드에는 상태 확인 줄이 여전히 없는지
- 실기기 → 실서버 APK로 평택송화 국민임대 내 분석(사용자 확인)

## 하지 않을 것

- B14·B15 서버 규칙 바꾸기
- 신청 관리 카드에 상태 확인 줄 보이기
- 상태 확인 줄을 다른 색으로 나누기(11/16 A안: 신청 관리와 똑같이 빨간 줄)

## 열린 질문

1. **상태 확인 줄 문장(이 공고가 주어, 한 줄 목표)**: 제안
   - 이 공고에도 기록이 있음(`ALREADY_APPLIED_MAY_NOT_COUNT`): 「이 공고 신청이 인정되지 않을 수 있어요」
   - 상대 기록 단계 모름(`STATUS_UNKNOWN`): 「다른 공고 진행 단계에 따라 신청이 막힐 수 있어요」
   - 해제 날짜 지남(`RESULT_CHECK`): 「다른 공고 결과에 따라 신청이 막힐 수 있어요」
   - 지역 범위: -846 문장 그대로(「지금은 이 공고 신청이 막힐 수 있어요」 등)
