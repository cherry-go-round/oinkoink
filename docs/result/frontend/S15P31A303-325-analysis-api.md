# S15P31A303-325 — [FE][ELG·EVD] 공고 상세 판정 결과·조건별 판정 API 연동

## 1. 머리말

- 티켓: [S15P31A303-325](https://ssafy.atlassian.net/browse/S15P31A303-325)
- 브랜치: `feat/S15P31A303-325-analysis-api`
- 계획서: [S15P31A303-325 계획](../../plan/frontend/S15P31A303-325-analysis-api.md)
- 한 줄 요약: 공고 상세 「내 분석」의 판정 결과(A1·A2)와 조건별 판정(A3)을 명세 v0.3 경로로 부르도록 바꿨다. A1이 404 `JUDGMENT_NOT_FOUND`면 A2를 한 번 실행한다. 판정·조건 요청이 실패하면 공고 요약은 두고 그 영역만 '다시 시도'로 바뀐다. 실제 BE가 아직 이 경로를 구현하지 않아, 실 서버 확인은 남았다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/api.ts` | `getAnalysis`: 기본 시나리오에서 A1 `GET /me/notices/{noticeId}/analysis` → 404 `JUDGMENT_NOT_FOUND`면 A2 `POST` 같은 경로. `getConditions`: 기본 시나리오에서 A3 `GET /me/evaluations/{evaluationId}/conditions`. 그 밖의 시나리오는 기존 목 데이터 |
| `frontend/src/api/mocks/index.ts` | mock 경로 표에 A1·A2·A3 추가. `:이름` 값을 받아 응답을 만드는 함수형 항목 허용 |
| `frontend/src/api/README.md` | mock 경로 표의 함수형 항목 설명 한 줄 |
| `frontend/src/features/announcementDetail/hooks/useKeyedRequest.ts` | `{ data, error, reload }`를 돌려준다(실패 상태와 다시 부르기) |
| `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts` | 공고 요약과 판정을 따로 불러 오류를 나눈다(`summaryError`·`analysisError`, `reloadSummary`·`reloadAnalysis`) |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | 판정 실패 시 「내 분석」 탭 자리만 '다시 시도'. 요약 실패 시에만 전체 오류 화면 |
| `frontend/src/features/announcementDetail/components/JourneyArea.tsx` | A3 실패 시 신청 자격 자리에 '다시 시도' |
| `frontend/src/features/announcementDetail/mocks.ts` | 머리 주석의 낡은 TODO(-171·-179)를 지금 구조로 정리 |

## 3. 코드

- **계약은 명세 v0.3을 따른다**: `docs/api/notice-analysis-api.md` 4장·5장의 경로와 응답 타입(`AnalysisResponse`·`ConditionsResponse`)을 그대로 쓴다. 지금 BE의 `GET /api/notices/{noticeVersionId}/judgment`(응답 모양이 다름)에 맞춘 변환은 만들지 않았다(계획서 열린 질문 1).
- **목 처리는 A5와 같은 방식**: 기본 시나리오(`ready`)만 공통 호출 함수(`requestApi`)를 거친다. mock 모드면 `src/api/mocks`가, 실 API 모드(`EXPO_PUBLIC_USE_MOCK=false`)면 서버가 응답한다. 상태 확인용 개발 시나리오는 기존 TS 목 데이터를 쓴다.
- **mock 응답을 JSON으로 복제하지 않았다**: A3는 경로(`evaluationId`)마다 응답이 달라서, mock 경로 표에 경로 값을 받는 함수형 항목을 허용하고 화면 목 데이터(`mocks.ts`)의 기본 시나리오 값을 그대로 돌려준다. 같은 데이터가 JSON과 TS 두 곳에서 어긋나지 않게 하려는 선택이다(계획서의 "JSON 새 파일"에서 바꾸고 계획서를 고쳤다).
- **A1 → A2**: `ApiError`의 status 404 + code `JUDGMENT_NOT_FOUND`일 때만 A2를 한 번 부른다. 다른 오류는 그대로 올려 화면이 '다시 시도'를 띄운다.
- **실패 처리(COM-04)**: 판정 요청이 실패하면 이전 판정을 대신 보여 주지 않고(`analysis`를 비움) 공고 요약은 유지한다. 업무 상태(`UPDATING`·`FAILED` 등 200 응답)는 기존 상태 패널 그대로다. 히어로 카드는 판정이 없으면 숨기되, 고정 탭(`stickyHeaderIndices`)의 순서가 밀리지 않게 빈 자리(View)를 남겼다.
- **mock 모드의 내 경로(A6) 흉내**: mock 모드에서만 A1 응답에 메모리에 저장한 내 경로를 덮는다(`applyMockMyTrack`). 실 API 모드에서는 서버 응답을 그대로 쓴다. A6 실제 연동은 -326.
- 공통 오류 컴포넌트(-204)가 아직 없어 '다시 시도'는 글과 버튼으로 두고 TODO(-204·-342)를 남겼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과. 처음 실행 때 develop에 있던 expo-router 라우트 타입 오류 8건이 나왔다. git에서 제외된 생성 파일(`.expo/types/router.d.ts`)이 오래돼서였고, `npx expo start`로 다시 생성한 뒤 사라졌다(코드 변경 없음) |
| `npm run lint` (`frontend/`) | 통과(경고·오류 없음) |
| `npm run format:check` (`frontend/`) | 통과 |
| 웹 미리보기, mock 모드, 공고 상세(`/announcements/lh-jeju-youth-purchase`) | 기본 시나리오가 이전과 같게 보임(처음 1회 유형 시트, 우선공급·청년 결과, 신청 자격 조건 목록, 순위·가점·추첨 단계) |
| 웹 미리보기, 실 API 모드, 닿지 않는 주소 | 공고 요약은 남고 「내 분석」 자리에 "판정 결과를 불러오지 못했어요" + 다시 시도. 누르면 A1을 다시 요청함(네트워크 기록 확인) |
| 웹 미리보기, 실 API 모드, 로컬 가짜 서버(A1 404 `JUDGMENT_NOT_FOUND`, A2 판정 1건, A3 500) | 요청 순서 A1 GET 404 → A2 POST 200 → A3 GET 500. 화면에 A2 결과(일반공급 · 청년, 예상 2순위)가 보이고, 신청 자격 자리에 "조건별 판정을 불러오지 못했어요" + 다시 시도. 누르면 A3를 다시 요청함 |

- 생략·실행 불가 항목과 이유: 실제 BE로 확인하지 못했다. BE에 명세 경로(A1·A2·A3)가 아직 없다. 가짜 서버는 확인용으로만 쓰고 저장소에 넣지 않았다.
- 최신 기준 브랜치 반영 여부: 작업 시작 때 최신 develop(`ab32b30`)에서 브랜치를 땄다. 커밋 전 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - [ ] 공고 상세 진입 시 **실제 API**로 경로별 종합 판정이 보인다 — 호출 구조와 mock·가짜 서버 확인까지. 실제 BE 확인 남음.
  - [ ] 경로를 바꾸면 해당 경로의 조건별 판정이 **실제 데이터**로 보인다 — 위와 같음(BE -251 대기).
  - [x] 판정 상태 5종과 요청 실패가 지원 불가처럼 보이지 않는다
  - [x] 정보 입력 필요 → 입력하기, 확인 필요 → 원문 보기 연결 지점이 동작한다(기존 연결 유지)
  - [x] 목 데이터 경로를 남길지·지울지 정리됐다 — 기본 시나리오는 공통 호출 함수(mock/실 API 전환), 개발 시나리오는 상태 확인용으로 남김
- 남은 작업·위험:
  - BE 경로·모양 확정(계획서 열린 질문 1). 지금 BE의 `/api/notices/{noticeVersionId}/judgment`를 유지하면 변환 함수가 필요하다.
  - 인증 전 BE가 요구하는 `X-User-Id` 헤더를 어떻게 보낼지(열린 질문 2).
  - 정정으로 사라진 내 경로 이름은 아직 목 함수(`getRemovedMyTrackName`)다(열린 질문 3).
- 전달 상태: 커밋·push·MR 전. Jira는 진행 중.
