# S15P31A303-197 — [FE][NTC] NTC-04 공고 상세 화면 (02)

## 1. 머리말

- 티켓: [S15P31A303-197](https://ssafy.atlassian.net/browse/S15P31A303-197)
- 브랜치: `feat/S15P31A303-197-notice-detail` (`origin/develop` 6642348에서 분리)
- 계획서: [S15P31A303-197 계획](../../plan/frontend/S15P31A303-197-notice-detail.md)
- 한 줄 요약: 공고 상세(02)의 최소 컨테이너를 목 데이터로 만들었다. 공고 요약·히어로 카드·탭·「내 분석」 자리·하단 버튼이 있고, 보는 경로를 바꾸면 4.3·4.5·4.6 자리의 값이 바뀌며, 판정 상태 6가지를 개발용 칩으로 바꿔 볼 수 있다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/app/announcements/[id].tsx` | Placeholder → `AnnouncementDetailScreen`. 경로 파라미터 `id`를 넘긴다 |
| `frontend/src/features/announcementDetail/types.ts` | 새 파일. 공고 요약(임시), A1·A2 응답과 `tracks[]` 중 컨테이너가 쓰는 칸 |
| `frontend/src/features/announcementDetail/labels.ts` | 새 파일. 경로 이름·경로 요약·히어로 카드 문구 |
| `frontend/src/features/announcementDetail/mocks.ts` | 새 파일. 제주 청년매입 공고 요약, 경로 5개, 판정 상태 시나리오 6개 |
| `frontend/src/features/announcementDetail/api.ts` | 새 파일. `getAnnouncementSummary`, `getAnalysis`. 지금은 목 데이터를 Promise로 돌려준다 |
| `frontend/src/features/announcementDetail/hooks/useAnnouncementDetail.ts` | 새 파일. 요약·판정 불러오기, 보는 경로, 다시 불러오기 |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | 새 파일. 화면 배치와 판정 상태 분기 |
| `frontend/src/features/announcementDetail/components/` | 새 파일 7개: `AnnouncementSummarySection`, `AnalysisHeroCard`, `DetailTabs`, `TrackAreaPlaceholder`, `JourneyAreaPlaceholder`, `AnalysisStatePanel`, `MockScenarioSwitcher` |
| `frontend/src/theme/spacing.ts` | 접수 상태 점·히어로 카드·탭 높이 크기 추가 |

## 3. 코드

- **도메인 폴더를 새로 만듦**: 공고 상세는 목록과 데이터·화면이 달라 `features/announcementDetail/`에 두었다. -199·-200·-202도 이 폴더에 들어온다. 도메인끼리 import하지 않는 규칙 때문에 홈의 `MockScenarioSwitcher`를 가져오지 않고 같은 모양으로 따로 만들었고, 원문 뷰어의 공고문 id는 공고 요약 목 데이터에 넣었다.
- **API 교체 지점은 `api.ts` 하나**: 화면과 훅은 `types.ts`의 타입만 쓴다. 실제 API에는 없는 목 시나리오 인자만 `getAnalysis`에 있고, 연결할 때 뺀다.
- **판정 타입은 명세 이름 그대로**: `judgmentState`·`freshness`·`defaultTrack`·`idStatus`·`result`·`rank.state` 값은 명세 13장과 AI 코드(`ApplicantType`·`SupplyClass`)에서 가져왔다. `tracks[]`의 나머지 칸(allocation·trackResult 등)은 -199에서 더하도록 TODO를 달았다.
- **문장은 FE가 만듦**: `labels.ts`가 코드로 경로 이름("우선공급 · 청년", OTHER는 "기타 유형"), 경로 요약("신청 가능 · 예상 1순위"), 히어로 문구를 만든다. 히어로의 공고 대표 결과는 판정 엔진 D23과 같은 순서(지원 가능 > 입력 필요 > 확인 필요 > 지원 불가)로 고른다.
- **판정 상태별 화면**: READY가 아니면 「내 분석」 결과 대신 `AnalysisStatePanel`을 보여 준다(Figma `773:1103`). 분석 중은 선정 과정 뼈대, 정정 반영 중·실패는 버튼과 안내 한 줄 아래에 이전 결과를 35%로 흐리게(누를 수 없음), 미지원·프로필 없음은 버튼과 선정 방식 자리다. 히어로 문구도 상태별로 바뀌고, 결과 문구("신청 불가" 등)는 READY일 때만 만든다.
- **처음 분석과 정정 반영을 가르는 법**: 둘 다 `UPDATING`이라 지금은 경로 결과가 함께 오면 이전 결과가 있다고 본다(`hasPreviousResult`). 백엔드가 가르는 칸을 정하면 이 함수만 바꾼다.
- **보는 경로**: 훅이 `defaultTrack.trackId`로 시작하고, 경로를 바꿔도 다시 불러오지 않는다. 그래서 공고 요약은 그대로이고 4.3·4.5·4.6 자리만 바뀐다. React 규칙(`set-state-in-effect`)에 맞춰 로딩 여부는 "불러온 결과의 요청 키가 지금 요청과 같은지"로 계산한다.
- **4.3·4.5·4.6 자리**: `TrackAreaPlaceholder`는 지금 보는 유형과 유형을 바꿔 보는 임시 칩, `JourneyAreaPlaceholder`는 신청 자격(-200)·순위(-202) 자리에 그 경로의 값을 보여 준다. 각 티켓에서 실제 화면으로 바꾼다.
- **하단 버튼**: [공고 원문 보기]는 4.8 원문 뷰어(`/documents/[documentId]`)로 연결했다. [신청하러 가기]는 범위 밖이라 비활성이다.
- **히어로 마스코트**: 앱에 있는 `pig-gentle-tilt` 하나를 쓴다. 상태별 포즈 이미지는 아직 없다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (frontend) | 성공. 처음에는 Expo 라우트 타입(`.expo/types`)이 develop의 새 라우트를 몰라 실패했고, `expo start --web`으로 다시 만든 뒤 통과 |
| `npm run lint` (frontend) | 실패 1건, 이번 변경과 무관: `src/components/PdfViewer.tsx` `react-native-webview` import/no-unresolved(-194에서 들어온 파일). `npm ci` 후에도 같다 |
| `npx eslint src/features/announcementDetail src/app/announcements/[id].tsx src/theme/spacing.ts` | 성공(이번에 바꾼 파일) |
| `npm run format:check` (frontend) | 성공 |
| `npm run start -- --web`, 375×812에서 `/announcements/lh-jeju-youth-purchase` | 공고 요약·히어로("이 공고에 신청할 수 있어요 / 우선공급 · 청년 외 1개 유형")·탭·신청 유형·하단 버튼이 보인다 |
| 같은 화면에서 '기타 유형' 칩을 누름 | 신청 유형 카드가 "기타 유형 · 공고 확인 필요", 선정 과정 자리가 "공고 확인 필요 / 순위를 아직 몰라요"로 바뀌고 공고 요약은 그대로 |
| 시나리오 칩 5개(분석 중·정정 반영 중·분석 실패·미지원·프로필 없음)를 차례로 누르고 화면 글자에서 "신청 불가·미충족·신청할 수 없" 검색 | 모두 없음. 정정·실패는 버튼·안내 아래 흐린 이전 결과, 분석 중은 뼈대, 미지원·프로필 없음은 버튼과 선정 방식 자리 |
| 브라우저 네트워크 요청에서 `/api` 검색 | 요청 없음 |
| [공고 원문 보기] 누름 | `/documents/DOC-b40127b8ea0f0d07`로 이동 |
| iOS 시뮬레이터(iPhone 17) Expo Go로 같은 주소 열기 | 화면이 뜬다. 공고명이 "공\|고"처럼 단어 가운데서 꺾여 `lineBreakStrategyIOS="hangul-word"`를 넣었고, 다시 열어 "모집 \| 공고"로 바뀐 것을 확인 |

- 생략·실행 불가 항목과 이유: Android 에뮬레이터·실기기 확인은 하지 않았다(웹과 iOS 시뮬레이터로 확인).
- 최신 기준 브랜치 반영 여부: `origin/develop` 6642348에서 분리했다. 커밋 전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 4.3·4.5·4.6의 실제 화면은 -199·-200·-202 범위다.
- 이번 범위 밖(Jira 본문과 같음): 임대조건 표(-198), 일정·유의사항·신청 바로가기, 신청 기록 버튼 분기(APP), 제출서류 미리보기, 중복신청 한 줄(DUP), 실제 API(-171·-179), 공유·스크랩, 비로그인 분기.
- 남은 작업·위험:
  - `UPDATING`이 처음 분석인지 정정 반영인지 가르는 칸(백엔드 질문).
  - 주택·일정·서류·공고 정보 탭은 "다음 작업에서 만들어요" 빈 화면이다.
  - [정정 내용 보기](-214)·[내 정보 입력하기] 버튼은 아직 아무 데도 가지 않는다.
  - lint 실패 1건(`PdfViewer.tsx`)은 develop에 이미 있는 문제라 CI에서 막힐 수 있다. 담당(-194)에게 알린다.
- 전달 상태: 커밋·push·MR 전.
