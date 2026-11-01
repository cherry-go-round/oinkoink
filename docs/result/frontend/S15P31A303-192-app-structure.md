# S15P31A303-192 — [FE] 앱 기본 구조 (하단 탭 4개·화면 이동·API 공통)

## 1. 머리말

- 티켓: [S15P31A303-192](https://ssafy.atlassian.net/browse/S15P31A303-192)
- 브랜치: `feat/S15P31A303-192-app-structure` (`origin/develop` 6803136에서 분리)
- 계획서: [S15P31A303-192 계획](../../plan/frontend/S15P31A303-192-app-structure.md)
- 한 줄 요약: 하단 탭 4개(홈·공고·신청 관리·내 정보)를 expo-router `Tabs`로 연결해 눌러서 오갈 수 있게 했고, API 공통 코드(설정 한 곳·공통 호출 함수·토큰 자리·mock JSON 전환)를 만들어 공고 상세의 선정 방식(A5) 호출 하나를 mock JSON으로 동작시켰다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/app/(tabs)/_layout.tsx` | 새 파일. `Tabs` + 기존 `BottomNavigation` 모양의 커스텀 탭 바 |
| `frontend/src/app/(tabs)/index.tsx`, `announcements/index.tsx`, `applications/index.tsx` | 루트에서 옮김(주소는 그대로 `/`, `/announcements`, `/applications`) |
| `frontend/src/app/(tabs)/profile.tsx` | 새 파일. '내 정보' 자리표시(`/profile`) |
| `frontend/src/components/BottomNavigation.tsx` | 탭을 누를 수 있게 `onTabPress` 추가, 접근성 tab 역할 |
| `frontend/src/components/PlaceholderScreen.tsx` | 티켓 키를 선택값으로, 탭 첫 화면용 `hasBackButton` |
| `frontend/src/features/home/screens/HomeScreen.tsx`, `announcements/screens/AnnouncementListScreen.tsx` | 직접 그리던 하단 탭 제거(탭 레이아웃이 그림) |
| `frontend/src/api/config.ts` | 새 파일. 실 API 주소·mock 전환 설정을 모으는 한 곳 |
| `frontend/src/api/client.ts` | 새 파일. `requestApi`, `ApiError` |
| `frontend/src/api/authToken.ts` | 새 파일. 접근 토큰 보관 자리(메모리) |
| `frontend/src/api/mocks/index.ts`, `selection-methods.json` | 새 파일. mock 경로 표와 A5 응답 JSON |
| `frontend/src/features/announcementDetail/api.ts` | 기본 시나리오의 A5를 `requestApi`로 부름 |
| `frontend/src/features/announcementDetail/hooks/useKeyedRequest.ts` | 불러오기 실패를 잡아 그 영역을 비워 둠(처리되지 않은 Promise 오류 방지) |
| `frontend/.env.example` | `EXPO_PUBLIC_USE_MOCK` 추가 |
| `frontend/src/api/README.md`, `frontend/src/components/README.md` | API 구조·실 API 전환 방법, 바텀시트 표준 |

## 3. 코드

- **탭은 그룹 폴더로**: `(tabs)` 그룹은 주소에 나타나지 않아 기존 주소와 `router.push('/announcements')` 같은 이동이 그대로 동작한다. 공고 상세·원문 뷰어·개발 화면은 루트 Stack에 남겨, 들어가면 탭 바가 가려지고 뒤로 가기로 탭 화면에 돌아온다.
- **탭 이동은 주소로**: 처음에는 탭 내비게이터의 `navigation.navigate('announcements/index')`로 바꿨는데, 주소만 바뀌고 화면이 홈에 머물렀다(루트의 `announcements/[id]`와 이름이 겹침). 그래서 `router.navigate('/announcements')`처럼 주소로 이동하게 했다. 선택 표시는 탭 내비게이터의 현재 라우트 이름으로 정한다.
- **기존 탭 바 모양 유지**: Figma 하단 탭(`BottomNavigation`)을 그대로 쓰고 누름 동작만 더했다. 화면마다 그리던 탭 바를 지워 탭을 바꿔도 탭 바가 다시 그려지지 않는다.
- **설정 한 곳**: `api/config.ts`만 환경변수를 읽는다. `EXPO_PUBLIC_USE_MOCK`이 `'false'`일 때만 실 API를 부르고, 없으면 mock(열린 질문 1 결정).
- **공통 호출 함수**: 백엔드 응답 껍데기(`{ success, data, error }`, `global/response/ApiResponse`)에서 `data`를 꺼낸다. HTTP 오류·`success: false`·네트워크 오류(status 0)를 `ApiError(status, code, message)`로 바꾼다. 토큰이 있으면 `Authorization: Bearer`(`JwtAuthenticationFilter`와 같은 형식).
- **mock JSON**: mock 모드면 경로 표(`/notices/:noticeId/selection-methods` 같은 패턴)에서 JSON을 찾아 같은 껍데기로 돌려준다. 새 엔드포인트는 JSON 파일과 표 한 줄만 더하면 된다.
- **예시 연결 위치**: A5 응답 타입은 공고 상세 도메인 타입이라, 호출 함수를 `src/api`가 아니라 `features/announcementDetail/api.ts`에 두고 `requestApi`를 부르게 했다(`src/api`가 도메인 타입을 import하지 않도록). README에 이 기준을 적었다.
- **내 정보 자리표시**: 티켓 키를 몰라 "준비 중인 화면이에요"만 보인다(열린 질문 2). 신청 관리·내 정보는 탭 첫 화면이라 뒤로 가기 버튼을 숨겼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npx eslint src/app src/api src/components src/features` | 성공 |
| `npm run lint` | 실패 1건, 이번 변경과 무관(기존 `PdfViewer.tsx` `react-native-webview` import/no-unresolved) |
| `npm run format:check` | 성공 |
| 웹 375×812 · 탭 4개 누르기 | 주소가 `/announcements`, `/applications`, `/profile`, `/`로 바뀌고 화면·선택 표시(굵은 남색 글자)가 바뀜 |
| 웹 · 공고 탭에서 카드 → 공고 상세 → 뒤로 가기 | 상세는 탭 바 없이 위에 뜨고, 뒤로 가기로 `/announcements`에 돌아옴 |
| 웹 · 공고 상세 '처음 방문'(mock 모드) | 선정 과정 2~4단계(예상 1순위·가점·"가점까지 같으면 추첨해요 (6개월 유효)")가 mock JSON으로 나옴, 네트워크에 `selection-methods` 요청 없음 |
| 웹 · 임시 `.env`(`EXPO_PUBLIC_API_URL=http://localhost:8080/api`, `EXPO_PUBLIC_USE_MOCK=false`)로 다시 띄움 | `GET http://localhost:8080/api/notices/lh-jeju-youth-purchase/selection-methods` 요청이 나감(백엔드가 없어 연결 거부). 화면은 1단계까지만 보이고 앱은 멈추지 않음. 확인 뒤 `.env`를 지우고 mock 모드로 다시 띄움 |
| iOS 시뮬레이터(iPhone 17) Expo Go | 홈 → 공고 → 내 정보 탭 이동과 선택 표시 확인 |

- 생략·실행 불가 항목과 이유: Android 확인은 하지 않았다. 실 API 성공 응답은 백엔드 A5가 아직 없어 확인하지 못했다.
- 최신 기준 브랜치 반영 여부: `origin/develop` 6803136에서 분리했다. 커밋 전 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 이번 범위 밖: 로그인 화면·토큰 기기 저장·토큰 갱신, react-query·zustand 같은 새 의존성, 공고 상세 A1~A4 실제 연결(-179), 신청 관리·내 정보 화면 내용.
- 남은 작업·위험:
  - 신청 관리·내 정보 탭의 활성 아이콘은 Figma에서 아직 받지 않아 비활성 아이콘을 쓴다(기존과 같음).
  - 공통 호출 함수의 실패 화면은 실제 API 연결 때(-179·-204) 넣는다. 지금 공고 상세는 실패한 영역을 비워 둔다.
  - 백엔드 경로 접두사: 명세 경로에는 `/api`가 없고 기존 백엔드는 `/api/**`라, 기본 주소에 `/api`를 넣는 것으로 정했다(`.env.example`의 기존 값과 같음).
  - 라우트 폴더 구조와 공용 컴포넌트(`BottomNavigation`·`PlaceholderScreen`)를 바꿨으니 MR에서 공용 코드 담당 확인이 필요하다.
- 전달 상태: 커밋·push·MR 전.
