# S15P31A303-326 — [FE][ELG] 순위·가점·선정 방식·내 신청 경로 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-326](https://ssafy.atlassian.net/browse/S15P31A303-326)
- 브랜치: `feat/S15P31A303-326-ranking-track-api` (-325 브랜치 위에서 분리. 앞 티켓 머지 후 develop으로 rebase)
- 완료 기준(Jira):
  - [ ] 예상 순위·가점이 실제 데이터로 보이고, 미확정 항목에 입력 연결이 있다
  - [ ] 선정 방식 단계가 실제 데이터로 보인다
  - [ ] 내 신청 경로 지정이 저장되고 다시 열어도 유지된다
  - [ ] 순위·가점제가 없는 공고에서 해당 칸이 나오지 않는다
- 크기: 보통.

## 왜 필요한가

예상 순위·가점·선정 방식(4.6)과 내 신청 경로 지정(4.3)이 목 데이터와 메모리 저장으로만 동작한다(-199·-202). -325와 같은 방식으로 A4·A6을 실제 호출 구조로 바꾸고, A5는 이미 공통 호출 함수를 거치므로(-202) 실 API 전환만 확인한다.

## 결정

1. **계약 기준은 명세 v0.3이다.** A4 `GET /me/evaluations/{evaluationId}/ranking`, A5 `GET /notices/{noticeId}/selection-methods`, A6 `PUT /me/notices/{noticeId}/my-track`.
2. **목 처리는 -325와 같다.** 기본 시나리오는 `requestApi`를 거치고, 개발 시나리오는 TS 목 데이터를 쓴다.
3. **A6 실패 처리**: 저장이 실패하면 보던 유형을 바꾸지 않고 시트를 닫은 뒤 알림을 띄운다(시트가 알림을 가리므로). `409 TRACK_NOT_AVAILABLE`(정정으로 경로가 사라짐)이면 판정을 다시 불러 '다시 고르기' 시트를 띄운다. 메모리 저장(`savedMyTracks`)은 mock 모드에서만 쓴다.
4. **A4 실패 처리**: 순위·가점 영역만 '다시 시도'(-325에서 넓힌 `useKeyedRequest` 사용).

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/api.ts`: `getRanking`을 A4 호출로, `updateMyTrack`을 A6 호출로 바꾼다(기본 시나리오). A5 `getSelectionMethods`는 그대로 두고 확인만 한다.
- `frontend/src/api/mocks/index.ts`: A4·A6 mock 응답. -325처럼 화면 목 데이터를 그대로 쓰고, A6 응답은 요청 본문의 `trackId`로 만든다.
- `frontend/src/api/client.ts`: mock 응답 함수가 요청 본문을 받을 수 있게 mock 조회에 본문을 넘긴다(A6용).
- `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts`: `applyTrack` 실패 시 되돌리기·알림, 409 처리(기존 TODO 해소).
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`(및 순위·가점 영역 컴포넌트): A4 실패 시 '다시 시도' 표시.
- 결과 문서: `docs/result/frontend/S15P31A303-326-ranking-track-api.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check` (`frontend/`).
- mock 모드 → 순위 상태 6종·가점 상태·선정 방식이 이전과 같게 보인다. 추첨제·순위 단계 없음 공고에 순위 카드가 없고, 가점제 없는 공고에 가점 카드가 없다.
- 내 경로 지정 → 유형을 바꾸면 A6이 불리고, mock에서 실패시키면 선택이 되돌아가고 알림이 뜬다. 409를 돌려주면 '다시 고르기' 시트가 뜬다.
- 실 API → BE A4·A5·A6이 구현되면 `EXPO_PUBLIC_USE_MOCK=false`로 완료 기준 1~3을 확인한다. **BE 구현 전에는 확인할 수 없으며, 결과 문서에 미충족으로 남긴다.**

## 하지 않을 것

- A1·A2·A3 연동 → S15P31A303-325
- 미확정 항목의 '입력하기' 뒤 추가 질문 화면·저장 → S15P31A303-201·-323(은진)
- 순위·가점 화면 자체의 디자인 변경

## 열린 질문

1. **A4·A5·A6 BE 담당**: 이 세 API를 만드는 BE 티켓이 없다. 담당과 일정을 확인해야 완료 기준을 확인할 수 있다. → 석호님·지영님 확인 필요.
2. **A6 동시 수정**: 명세의 미정 항목(`If-Match`/ETag 사용 여부). BE 결정 전에는 쓰지 않는다.
3. **완료 처리 시점**: -325 열린 질문 4와 같다.
