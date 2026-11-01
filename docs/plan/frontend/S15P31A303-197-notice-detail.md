# S15P31A303-197 — [FE][NTC] NTC-04 공고 상세 화면 (02)

## 티켓·완료 기준

- 티켓: [S15P31A303-197](https://ssafy.atlassian.net/browse/S15P31A303-197)
- 브랜치: `feat/S15P31A303-197-notice-detail` (`origin/develop` 6642348에서 분리)
- 이번 범위: 공고 상세(02)의 **최소 컨테이너**. 4.3(-199)·4.5(-200)·4.6(-202)이 들어갈 자리를 만들고, 목 데이터로 경로 선택과 판정 상태에 따라 영역이 바뀌는 구조까지 만든다. 실제 API는 연결하지 않는다.
- 완료 기준(Jira):
  - [ ] 공고 상세 화면 안에 4.3·4.5·4.6 영역이 배치되어 목데이터로 동작함
  - [ ] 신청 경로를 바꾸면 4.5·4.6 영역이 그 경로의 목데이터로 바뀜
  - [ ] 판정 상태별로 "지원 불가"류 문구가 잘못 보이지 않음
  - [ ] 실제 API 요청이 발생하지 않음
  - [ ] 이번 범위 밖 기능이 본문에 표시됨
- 추가로 지킬 것: lint·typecheck·format:check 통과, Expo(web)로 화면이 뜨는지 확인.

크기: 보통. 새 도메인 폴더와 화면이 생기지만 라우팅·API 공통 구조는 바꾸지 않는다.

## 왜 필요한가

4.3·4.5·4.6 화면(-199·-200·-202)은 모두 공고 상세의 「내 분석」 탭 안에 들어간다. 세 티켓이 같은 화면·같은 목 데이터·같은 "선택한 경로" 상태를 써야 하므로, 이 티켓에서 그 바탕을 먼저 만든다.

## Figma 기준

`06 최종 Wireframes` › 섹션 `721:755`의 확정 화면.

| 쓰는 부분 | 프레임 |
| --- | --- |
| 상단 바·공고 요약·히어로 카드·탭·하단 버튼 배치 | `760:1116` 기본 |
| 판정 상태별 히어로 카드와 「내 분석」 영역 | `773:1103` 내 분석 상태 모음 |
| 결과 히어로 카드 4가지 | `792:1195` 히어로 카드·순위·가점 상태 모음 |

## 할 일 — 파일 단위

도메인 폴더는 `features/announcementDetail/`로 새로 만든다. 공고 목록(`features/announcements/`)과 화면·데이터가 달라서 나누고, 도메인끼리는 import하지 않는다.

- `src/app/announcements/[id].tsx`: 자리표시 화면을 `AnnouncementDetailScreen`으로 바꾼다. 경로 파라미터 `id`를 넘긴다.
- `src/features/announcementDetail/types.ts`: 화면이 쓰는 타입.
  - 공고 요약(제목·기관·공급유형·총 호수·접수 기간·접수 상태). 공고 상세 API(-171) 전까지 쓰는 임시 모양이다.
  - A1 응답의 최상위 모양: `judgmentState`(5값), `freshness`, `defaultTrack`(`trackId`·`source`), `tracks[]`의 화면 전환에 필요한 칸(`trackId`·`applicantType`·`supplyClass`·`idStatus`·`result`·`rank`·`isMyTrack`·`evaluationId`). 나머지 칸은 -199에서 채운다.
- `src/features/announcementDetail/mocks.ts`: 제주 청년매입 공고 1건 + 시나리오별 A1 응답.
  - 시나리오: 판정 완료(경로 여러 개), 분석 중(이전 결과 없음), 정정 반영 중(이전 결과 있음), 분석 실패, 판정 미지원, 프로필 없음.
  - 경로마다 4.5·4.6 영역이 바뀌는 것을 볼 수 있게 경로별 표시용 값을 둔다. 실제 조건·순위 데이터는 -200·-202에서 채운다.
- `src/features/announcementDetail/api.ts`: `getAnnouncementSummary(noticeId)`, `getAnalysis(noticeId, scenario)`. 지금은 목 데이터를 Promise로 돌려준다. 나중에 같은 타입을 돌려주는 실제 호출로 이 파일만 바꾼다.
- `src/features/announcementDetail/hooks/useAnnouncementDetail.ts`: 요약·판정을 불러오고, 선택한 경로(`selectedTrackId`)를 `defaultTrack`으로 시작해 바꿀 수 있게 한다.
- `src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 화면 배치.
  - 상단 바(뒤로 가기) → 공고 요약 → 히어로 카드 → 탭(내 분석·주택·일정·서류·공고 정보) → 「내 분석」 영역 → 하단 버튼.
  - 「내 분석」 순서: 신청 유형 영역(-199 자리) → 선정 과정 영역(-200·-202 자리).
  - 판정 상태가 `READY`가 아니면 결과 영역 대신 상태 영역(Figma `773:1103`)을 보여 준다. 이때 "신청 불가"·"미충족" 같은 문구가 나오지 않게 한다.
- `src/features/announcementDetail/components/`
  - `AnnouncementSummary.tsx`: 접수 상태·마감·제목·기관·접수일.
  - `AnalysisHeroCard.tsx`: 히어로 카드. 결과 4가지 + 판정 상태 5가지 문구. 링크 줄은 넣지 않는다.
  - `DetailTabs.tsx`: 탭 4개. 「내 분석」 외 탭은 "다음 작업에서 만들어요" 빈 화면.
  - `TrackAreaPlaceholder.tsx`, `JourneyAreaPlaceholder.tsx`: -199·-200·-202가 바꿔 끼울 자리. 지금은 선택한 경로 이름과 그 경로의 표시값을 보여 주고, 경로를 바꿔 볼 수 있는 임시 선택지를 둔다.
  - `AnalysisStatePanel.tsx`: 판정 상태별 「내 분석」 영역(분석 중 뼈대, 정정·실패 시 안내 한 줄과 버튼, 미지원·프로필 없음 버튼).
  - `MockScenarioSwitcher`: 개발 모드에서만 보이는 시나리오 전환 칩. 홈의 같은 이름 컴포넌트와 모양을 맞춘다. 도메인 간 import를 피하려고 이 도메인에 따로 둔다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check` (frontend에서)
- 화면 → `npx expo start --web`으로 공고 목록의 제주 청년매입 카드를 눌러 상세에 들어간다.
  - 경로 임시 선택지를 바꾸면 신청 유형 영역과 선정 과정 영역의 값이 바뀌고, 공고 요약은 그대로다.
  - 시나리오 칩으로 분석 중·정정·실패·미지원·프로필 없음을 고르면 히어로 카드와 「내 분석」 영역이 바뀌고, "신청 불가"·"미충족" 문구가 없다.
- API 요청 없음 → 웹 개발자 도구 네트워크 탭에서 판정·공고 요청이 없는지 본다.

## 하지 않을 것

- 4.3 경로 선택 UI(처음 팝업·변경 시트·고정 바) → -199
- 4.5 조건별 판정, 4.6 순위·가점·선정 방식의 실제 화면 → -200, -202
- 임대조건 표·보증금 전환 → -198
- 일정·유의사항, 신청 바로가기(외부 브라우저) → 하단 [신청하러 가기]는 누를 수 없게 두거나 숨긴다(열린 질문 2)
- '이 공고 신청 기록하기'·'내 신청 보기' 분기(APP), 제출서류 미리보기, 중복신청 안내 한 줄(DUP)
- 공고 상세·판정 실제 API 연결 → -171, -179
- 상단 바의 공유·스크랩 버튼(명세 1차 미포함)
- 비로그인 상태: 앱에 로그인 흐름이 아직 없어 시나리오만 두고 실제 분기는 하지 않는다

## 열린 질문

1. **도메인 폴더 이름**: `features/announcementDetail/`로 새로 만들고 -199·-200·-202도 여기에 넣을지. 공고 목록과 같은 `features/announcements/`에 넣는 방법도 있다. 추천은 새 폴더다.
2. **하단 버튼**: [공고 원문 보기]·[신청하러 가기]를 이번에 보이게 할지. 둘 다 범위 밖 기능으로 이어져서, 추천은 Figma대로 보이되 [공고 원문 보기]는 4.8 원문 뷰어(`documents/[documentId]`)로 연결하고 [신청하러 가기]는 비활성으로 두는 것이다.
3. **히어로 카드 마스코트**: 앱에는 `pig-gentle-tilt`·`pig-contract-celebrate` 두 장뿐이다. Figma처럼 상태마다 포즈가 다르려면 이미지가 더 필요하다. 이번에는 `pig-gentle-tilt` 하나로 두고, 이미지를 받으면 바꾼다.
