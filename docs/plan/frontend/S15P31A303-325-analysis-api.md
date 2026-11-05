# S15P31A303-325 — [FE][ELG·EVD] 공고 상세 판정 결과·조건별 판정 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-325](https://ssafy.atlassian.net/browse/S15P31A303-325)
- 브랜치: `feat/S15P31A303-325-analysis-api`
- 완료 기준(Jira):
  - [ ] 공고 상세 진입 시 실제 API로 경로별 종합 판정이 보인다
  - [ ] 경로를 바꾸면 해당 경로의 조건별 판정이 실제 데이터로 보인다
  - [ ] 판정 상태 5종과 요청 실패가 지원 불가처럼 보이지 않는다
  - [ ] 정보 입력 필요 → 입력하기, 확인 필요 → 원문 보기 연결 지점이 동작한다
  - [ ] 목 데이터 경로를 남길지·지울지 정리됐다
- 크기: 보통.

## 왜 필요한가

공고 상세 「내 분석」(4.3·4.5)은 목 데이터로만 동작한다(-199·-200). S0 완료를 위해 판정 결과(A1·A2)와 조건별 판정(A3)을 실제 호출로 바꾸고, 요청 실패를 화면 상태로 처리해야 한다. BE 실제 구현 전이라도 계약(`docs/api/notice-analysis-api.md` v0.3)대로 호출 구조를 먼저 만들어 두면, BE가 나왔을 때 확인과 수정만 하면 된다.

## 결정

1. **계약 기준은 명세 v0.3이다.** A1 `GET /me/notices/{noticeId}/analysis`, A2 `POST` 같은 경로, A3 `GET /me/evaluations/{evaluationId}/conditions`의 경로·응답 모양으로 호출한다. 지금 BE에 있는 `GET /api/notices/{noticeVersionId}/judgment`(-176·-280)는 응답 모양이 다르다(`judgmentStatus`, `X-User-Id` 헤더 필수, `evaluationId` 없음). 이 차이는 열린 질문 1에서 정하고, 추측으로 맞추지 않는다.
2. **목 처리는 A5(-202) 방식을 따른다.** 기본 시나리오(`ready`)는 공통 호출 함수(`requestApi`)를 거쳐 mock 모드면 `src/api/mocks`의 응답이, 실 API 모드(`EXPO_PUBLIC_USE_MOCK=false`)면 서버 응답이 온다. 상태 확인용 개발 시나리오(갱신 중·분석 실패 등)는 기존 TS 목 데이터를 그대로 쓴다.
3. **A1 → A2 흐름**: A1이 `404 JUDGMENT_NOT_FOUND`면 A2 POST를 한 번 부르고 그 결과를 쓴다. 다른 실패는 다시 부르지 않는다.
4. **실패 처리(COM-04)**: 판정 요청이 실패해도 공고 요약은 유지하고 판정 영역만 '다시 시도'로 바꾼다. A3가 실패하면 조건 영역에 '다시 시도'를 띄운다(지금은 비워 둠). 업무 상태(`UPDATING`·`FAILED` 등 200 응답)는 오류로 처리하지 않는다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/api.ts`: `getAnalysis`를 A1 호출 + 404 시 A2 호출로, `getConditions`를 A3 호출로 바꾼다(기본 시나리오). 개발 시나리오 분기는 유지한다. 낡은 TODO(-171·-179 표기)를 정리한다.
- `frontend/src/api/mocks/index.ts`: mock 경로 표에 A1·A2·A3를 더한다. A3는 경로마다 응답이 달라서, 경로 값(`:evaluationId`)을 받아 응답을 고르는 함수형 항목을 허용하도록 조금 넓힌다. 응답은 JSON으로 복제하지 않고 화면 목 데이터(`features/announcementDetail/mocks.ts`)의 기본 시나리오 값을 그대로 쓴다(같은 데이터가 두 곳에서 어긋나지 않게).
- `frontend/src/features/announcementDetail/components/JourneyArea.tsx`: A3 실패 시 신청 자격 자리에 '다시 시도'.
- `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts`: 요약과 판정을 따로 불러, 판정 실패가 요약을 지우지 않게 한다. 판정만 다시 부르는 `reloadAnalysis`를 유지한다.
- `frontend/src/features/announcementDetail/hooks/useKeyedRequest.ts`: 실패 상태와 다시 부르기를 돌려준다(A3·A4·A5 공통).
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`(및 조건 영역 컴포넌트): A3 실패 시 '다시 시도' 표시.
- `frontend/src/api/README.md`: mock 경로 표의 함수형 항목 사용법 한 줄.
- 결과 문서: `docs/result/frontend/S15P31A303-325-analysis-api.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check` (`frontend/`). develop에 이미 있는 타입 오류(expo-router 라우트 타입 4건)는 이 작업과 무관하면 구분해 기록한다.
- mock 모드 → 공고 상세에서 기본 시나리오가 이전과 같게 보이고, 경로를 바꾸면 그 경로의 조건별 판정이 바뀐다. 개발 시나리오 5종(판정 완료·갱신 중·분석 실패·판정 미지원·프로필 없음)이 지원 불가처럼 보이지 않는다.
- 실패 처리 → mock에서 A1·A3를 실패시키면 공고 요약은 남고 판정·조건 영역만 '다시 시도'가 나오며, 누르면 다시 부른다.
- A1 → A2 흐름 → mock에서 A1을 404 `JUDGMENT_NOT_FOUND`로 돌려 A2가 한 번 불리는지 확인한다.
- 실 API → BE가 계약대로 구현되면 `EXPO_PUBLIC_USE_MOCK=false`로 완료 기준 1·2를 확인한다. **BE 구현 전에는 확인할 수 없으며, 결과 문서에 미충족으로 남긴다.**

## 하지 않을 것

- A4 순위·가점, A6 내 신청 경로 지정 연동 → S15P31A303-326
- A7·A8·A9 근거·원문 연동 → S15P31A303-321(은진)
- 공통 오류 컴포넌트·전역 오류 매핑 → S15P31A303-204·-342
- 지금 BE 응답(`judgmentStatus` 모양)에 맞춘 임시 변환 — 열린 질문 1이 정해지기 전까지 만들지 않는다
- 로그인·토큰 처리(-322)

## 열린 질문

1. **판정 API 경로·모양**: BE가 명세 v0.3의 A1·A2·A3(`/me/notices/{noticeId}/analysis` 등)로 구현하는지, 지금의 `/api/notices/{noticeVersionId}/judgment`를 유지하는지. 유지한다면 FE에 변환 함수를 하나 두고 맞춘다. → 지영님·석호님 확인 필요.
2. **사용자 식별**: 인증 전 BE는 `X-User-Id` 헤더를 요구한다. 실 API 확인 때 FE가 개발용 사용자 id를 헤더로 보낼지(환경변수 한 칸 추가), 로그인(-322)까지 기다릴지.
3. **정정으로 사라진 내 경로 이름**: A1에 칸이 없어 지금은 목 함수(`getRemovedMyTrackName`)로 둔다. BE에 칸 추가를 요청할지.
4. **완료 처리 시점**: BE 구현 전에는 완료 기준 1·2를 확인할 수 없다. 이번 브랜치는 호출 구조·mock·실패 처리까지 MR하고 티켓은 진행 중으로 두거나, BE 구현 후 함께 MR할지.
