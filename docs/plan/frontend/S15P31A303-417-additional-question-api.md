# S15P31A303-417 — 추가 질문 API 초안을 docs/api에 반영

## 티켓·완료 기준

- 티켓: [S15P31A303-417](https://ssafy.atlassian.net/browse/S15P31A303-417)
- 브랜치: `docs/S15P31A303-417-additional-question-api`
- 원본: Notion FE-BE API 명세서 「추가 질문」 영역(A22~A27, 11/05 BE 답 반영본)
- 완료 기준:
  - [ ] `docs/api/notice-analysis-api.md`에 A22~A27과 호출 흐름이 Notion과 같은 내용으로 들어간다
  - [ ] 빠른 탐색, Endpoint 목록, 오류 코드, 변경 이력에서 A22~A27을 찾을 수 있다
  - [ ] A3·A4의 `linkAction` 설명이 추가 질문 규칙과 맞는다
  - [ ] BE가 아직 정하는 항목 중 화면이나 API 모양에 영향이 있는 5건이 「추가 질문 구현 전 맞출 것」으로 남아 있다

## 왜 필요한가

-309·-454·-455·-456 구현과 -323 FE 연동이 저장소의 API 문서를 기준으로 삼는다. 지금 `docs/api`에는 추가 질문 API가 없다.

## 할 일 — 파일 단위

- `docs/api/notice-analysis-api.md`
  - 변경 이력: `### 11/05 추가 질문 API 초안 (-417)`을 더한다.
  - 빠른 탐색: 표에 「추가 질문」 줄을, Endpoint 목록의 A21과 B1 사이에 A22~A27을 더한다.
  - 호출 구성: 「등록 핵심 원칙」 뒤에 `### 추가 질문 호출 흐름`, `### 추가 질문 핵심 원칙`을 더한다.
  - 본문: A21과 B1 사이에 Notion 순서대로 넣는다. A22, A23, 선행 질문, 세대원 카드, A24~A26, 공통 Response, A27, `linkAction.questionIds` 채우기, 추가 질문 주요 오류, 추가 질문 구현 전 맞출 것.
  - 오류 코드: `ANSWER_STATE_NOT_ALLOWED`, `QUESTION_NOT_FOUND`, `MEMBER_NOT_FOUND`, `QUESTION_NOT_AVAILABLE`, `GATE_NOT_ANSWERED`, `MEMBER_NOT_DELETABLE`을 더한다.
  - A3·A4: `linkAction`의 `INPUT` 조건 줄에 모름 답을 더하고, 「질문 id는 -309 전까지 빈 목록」 문구는 구현 전까지 유지한다.
  - 표기: Notion의 `<code>`는 백틱으로, 토글은 일반 제목으로, 제목 단계는 이 문서의 `##`·`###`으로 맞춘다.

## 검증 — 단계 → 확인 방법

- 내용 일치 → Notion 본문을 변환 스크립트로 옮겨 손으로 옮긴 차이가 없게 한다
- JSON 예시 → 새 구간의 `json` 블록을 모두 파싱한다
- 번호·참조 → A22~A27이 표·목록·본문에 모두 있고, Notion 전용 「확인 N번」 참조가 남지 않았는지 확인한다
- 형식 → `git diff --check`
- 앱 검사 → 문서만 바뀌므로 생략하고 결과 문서에 적는다

## 하지 않을 것

- Notion의 Figma 화면 대조 표는 옮기지 않는다. 화면 구현 참고 자료이고 API 계약이 아니다
- 질문 목록 표는 옮기지 않는다. 엑셀로 관리하고 -454에서 카탈로그 파일로 옮긴다
- BE·FE 코드, 타입, mock은 고치지 않는다(-309·-323·-454·-455·-456)
- B2~B13 등 다른 영역의 Notion 차이는 맞추지 않는다

## 열린 질문

- 없음. BE가 정하는 항목이 남은 상태로 머지하기로 했다(11/05 사용자). FE 영향이 없는 6건은 BE 답 문서에만 둔다.
