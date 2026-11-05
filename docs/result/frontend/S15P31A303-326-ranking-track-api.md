# S15P31A303-326 — [FE][ELG] 순위·가점·선정 방식·내 신청 경로 API 연동

## 1. 머리말

- 티켓: [S15P31A303-326](https://ssafy.atlassian.net/browse/S15P31A303-326)
- 브랜치: `feat/S15P31A303-326-ranking-track-api` (-325 브랜치 81aa381 위에서 분리. 앞 티켓 머지 후 develop으로 rebase)
- 계획서: [S15P31A303-326 계획](../../plan/frontend/S15P31A303-326-ranking-track-api.md)
- 한 줄 요약: 예상 순위·가점(A4)과 내 신청 경로 지정(A6)을 명세 v0.3 경로로 부르도록 바꿨다. A4가 실패하면 순위(없으면 가점) 자리에 '다시 시도'를, A6이 실패하면 보던 유형을 그대로 두고 알림을, 정정으로 경로가 사라졌으면(409) 판정을 다시 불러 '다시 고르기' 시트를 띄운다. A5는 -202에서 이미 공통 호출 함수를 거친다. 실제 BE에 A4·A5·A6이 없어 실 서버 확인은 남았다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/api.ts` | `getRanking`: 기본 시나리오에서 A4 `GET /me/evaluations/{evaluationId}/ranking`. `updateMyTrack`: A6 `PUT /me/notices/{noticeId}/my-track`(mock 모드에서만 메모리에 저장해 A1 응답에 덮음). 머리 주석·TODO 정리 |
| `frontend/src/api/mocks/index.ts` | mock 경로 표에 A4·A6 추가. 응답 함수가 경로 값과 요청 본문을 받는다 |
| `frontend/src/api/client.ts` | mock 조회에 요청 본문을 넘긴다 |
| `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts` | `applyTrack` 실패 처리(일반 실패 알림, 409 `TRACK_NOT_AVAILABLE`이면 판정 다시 불러 다시 고르기) |
| `frontend/src/features/announcementDetail/components/JourneyArea.tsx` | A4 실패 시 순위(없으면 가점) 단계 한 곳에 '다시 시도' |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | A4 실패 상태·다시 부르기 연결 |
| `frontend/src/features/announcementDetail/mocks.ts` | 머리 주석 정리 |

## 3. 코드

- **A4는 -325의 A3와 같은 방식**: 기본 시나리오만 `requestApi`를 거치고, mock 모드면 화면 목 데이터의 기본 시나리오 값을 돌려준다.
- **A6은 시나리오와 무관하게 공통 호출 함수를 거친다**: 실제 API에 시나리오 인자가 없고, 저장 동작은 시나리오마다 다를 이유가 없다. mock 모드에서는 mock 응답을 받은 뒤 기존처럼 메모리에 저장해, 판정을 다시 불러도 내 경로가 반영되게 했다.
- **mock 응답이 요청 본문을 받는다**: A6 응답의 `trackId`는 요청 본문 값이어야 해서, mock 경로 표의 응답 함수에 본문을 넘기도록 공통 호출 함수(`client.ts`)의 mock 조회를 한 줄 넓혔다. 실 API 호출 경로는 바뀌지 않는다.
- **A6 실패**: 저장이 끝나기 전에는 보던 유형을 바꾸지 않으므로, 실패하면 그대로 두고 시트를 닫은 뒤 "신청 유형을 저장하지 못했어요. 다시 시도해 주세요" 알림을 띄운다. 시트(Modal)가 알림을 가리기 때문에 닫는다.
- **409 `TRACK_NOT_AVAILABLE`**: 고른 경로 이름을 기억해 두고 판정(A1)을 다시 부른다. 다시 받은 판정에 기존 '정정으로 없어진 내 유형' 흐름(`removedTrackName` → `repick` 시트)을 그대로 태워 "정정 공고에서 '…' 유형이 없어졌어요" 시트를 띄운다.
- **A4 실패**: 순위·가점이 한 응답(A4)이라, 다시 시도는 순위 단계에 한 번만 보여 준다(순위 단계가 없는 공고면 가점 단계). A4 결과가 없을 때 순위·가점 카드를 만들지 않던 기존 규칙은 그대로다.
- **A5**: -202에서 이미 `requestApi`를 거친다. 이번에 바꾼 것은 없다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과(경고·오류 없음) |
| `npm run format:check` (`frontend/`) | 통과 |
| 웹 미리보기, mock 모드, 공고 상세 | 첫 시트에서 '일반공급 · 청년'을 고르면 A6 mock이 응답하고 유형이 바뀜. 그 경로의 A3(조건 4개 충족)·A4(예상 3순위, 2순위 확인 중, 가점 7점 / 최대 9점)가 보임 |
| 웹 미리보기, 실 API 모드, 로컬 가짜 서버(A4 500) | 순위 단계 자리에 "순위·가점을 불러오지 못했어요" + 다시 시도. 누르면 A4를 다시 요청함(네트워크 기록 확인) |
| 같은 가짜 서버(A6 500) | 첫 시트에서 저장 → PUT 500 → 시트가 닫히고 "신청 유형을 저장하지 못했어요. 다시 시도해 주세요" 알림, 보던 유형 그대로 |
| 같은 가짜 서버(A6 409 `TRACK_NOT_AVAILABLE`) | '변경'에서 신혼부부 선택 → PUT 409 → A1 다시 요청 → "신청 유형을 다시 골라 주세요 / 정정 공고에서 '일반공급 · 신혼부부' 유형이 없어졌어요" 시트 |

- 생략·실행 불가 항목과 이유: 실제 BE로 확인하지 못했다. BE에 A4·A5·A6이 없고, 만들 BE 티켓도 아직 없다. 가짜 서버는 확인용으로만 쓰고 저장소에 넣지 않았다.
- 최신 기준 브랜치 반영 여부: origin/develop에 -325 이후 새 커밋 없음(작업 직전 확인).

## 5. 남은 것·위험

- 미충족 완료 기준:
  - [ ] 예상 순위·가점이 **실제 데이터**로 보이고, 미확정 항목에 입력 연결이 있다 — 호출 구조와 mock·가짜 서버 확인까지. 입력 연결 지점은 기존대로 있음. 실제 BE 확인 남음.
  - [ ] 선정 방식 단계가 **실제 데이터**로 보인다 — 호출은 -202부터 있음. BE A5 없음.
  - [ ] 내 신청 경로 지정이 저장되고 **다시 열어도 유지**된다 — 저장 호출과 실패 처리까지. 서버 저장 유지는 BE A6 이후 확인.
  - [x] 순위·가점제가 없는 공고에서 해당 칸이 나오지 않는다(기존 규칙 유지, mock 시나리오 확인)
- 남은 작업·위험:
  - A4·A5·A6 BE 담당·일정 확인(계획서 열린 질문 1).
  - A6 동시 수정(`If-Match`) 여부는 BE 결정 전이라 쓰지 않았다.
  - 409 뒤 다시 고르기는 서버가 새 판정에서 사라진 경로를 빼 준다는 전제다. 서버가 계속 같은 경로를 내려 주면 다시 고르기 시트에 그 경로가 남는다.
- 전달 상태: 커밋·push·MR 전. Jira는 진행 중. -325 브랜치 위에 쌓여 있어 -325 머지 후 develop으로 rebase가 필요하다.
