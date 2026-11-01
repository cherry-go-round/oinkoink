# S15P31A303-192 — [FE] 앱 기본 구조 (하단 탭 4개·화면 이동·API 공통)

## 티켓·완료 기준

- 티켓: [S15P31A303-192](https://ssafy.atlassian.net/browse/S15P31A303-192)
- 브랜치: `feat/S15P31A303-192-app-structure` (`origin/develop` 6803136에서 분리)
- 완료 기준(Jira):
  - [ ] 탭 4개를 눌러 화면 사이를 오갈 수 있음
  - [ ] mock JSON으로 API 호출 예시 1개가 동작
  - [ ] 실 API 주소로 바꾸는 설정이 한 곳에 있음
- 추가로 지킬 것: lint(기존 `PdfViewer.tsx` 1건 제외)·typecheck·format:check, 웹·iOS 시뮬레이터에서 탭 이동 확인. 기존 화면(홈·공고 목록·공고 상세·원문 뷰어)의 주소와 동작은 바꾸지 않는다.

크기: 보통. 라우트 폴더 구조와 공용 컴포넌트·API 공통 코드를 바꾼다(공용 코드라 MR에서 담당자 확인 필요).

## 지금 상태

- 하단 탭(`components/BottomNavigation`)은 모양만 있고 누를 수 없다. 홈·공고 목록 화면이 각자 그린다.
- 라우트는 루트 Stack 하나에 모두 있다. '내 정보' 화면은 없다.
- `src/api/`는 README만 있다. 기본 주소 환경변수 이름(`EXPO_PUBLIC_API_URL`)과 `.env.example`은 있다.
- 백엔드 응답은 `{ success, data, error: { code, message, errors } }`로 감싸서 오고, 인증은 `Authorization: Bearer <access-token>`이다(`global/response/ApiResponse`, `JwtAuthenticationFilter`).

## 할 일 — 파일 단위

### 1. 하단 탭

- `src/app/(tabs)/_layout.tsx` (새): expo-router `Tabs`. 탭 바는 기존 `BottomNavigation` 모양을 그대로 쓰는 커스텀 `tabBar`.
- 라우트 옮기기(주소는 그대로): `app/index.tsx` → `app/(tabs)/index.tsx`, `app/announcements/index.tsx` → `app/(tabs)/announcements/index.tsx`, `app/applications/index.tsx` → `app/(tabs)/applications/index.tsx`.
- `src/app/(tabs)/profile.tsx` (새): '내 정보' 자리표시 화면(`PlaceholderScreen`).
- 공고 상세(`announcements/[id]`)·원문 뷰어(`documents/[documentId]`)·개발 화면은 탭 밖 루트 Stack에 그대로 둔다. 상세에 들어가면 탭 바가 가려지고 뒤로 가기로 돌아온다.
- `src/components/BottomNavigation.tsx`: 탭을 누를 수 있게 `onTabPress`를 받는다. 홈·공고 목록 화면에서 직접 그리던 `<BottomNavigation>`은 지운다(탭 레이아웃이 그림).
- 탭 이름은 Figma·기존 코드대로 홈 / 공고 / 신청 관리 / 내 정보(Jira의 '내 신청'은 '신청 관리'로 둠).

### 2. API 공통

- `src/api/config.ts` (새): **실 API 주소·mock 전환 설정을 모으는 한 곳**. `apiBaseUrl`(=`EXPO_PUBLIC_API_URL`), `isMockApi`(=`EXPO_PUBLIC_USE_MOCK`, 기본 `true`).
- `src/api/client.ts` (새): `requestApi<T>(method, path, options)`.
  - 실 API: 기본 주소 + 경로로 `fetch`, 토큰이 있으면 `Authorization: Bearer` 헤더, 응답 envelope에서 `data`를 꺼낸다.
  - 오류: HTTP 오류·`success: false`·네트워크 오류를 `ApiError`(status·code·message)로 바꿔 던진다.
  - mock: `isMockApi`면 경로에 맞는 mock JSON을 같은 envelope로 돌려준다(경로 → JSON 표는 `src/api/mocks/index.ts`).
- `src/api/authToken.ts` (새): 접근 토큰 보관 자리(`setAccessToken`·`getAccessToken`). 지금은 메모리에만 두고, 로그인 화면 티켓에서 기기 저장으로 바꾼다.
- `src/api/selectionMethods.ts` + `src/api/mocks/selection-methods.json` (새): **mock JSON 호출 예시 1개**. A5 `GET /notices/{noticeId}/selection-methods`(로그인 불필요)를 `requestApi`로 부른다.
- `frontend/.env.example`: `EXPO_PUBLIC_USE_MOCK` 줄과 설명 추가.
- `src/api/README.md`: 위 구조와 전환 방법을 적는다.
- 예시 연결: 공고 상세의 `getSelectionMethods`가 기본 시나리오('처음 방문')일 때 이 함수를 쓰게 바꾼다. 다른 개발용 시나리오는 지금처럼 TS 목 데이터.

### 3. 바텀시트

- 지금 쓰는 방식(React Native `Modal` + 바닥 고정 시트, 예: 필터 시트·신청 유형 시트)을 표준으로 README(`components/README.md`)에 적는다. 새 라이브러리는 넣지 않는다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run lint`, `npm run typecheck`, `npm run format:check`
- 웹(375×812)·iOS 시뮬레이터에서
  - 탭 4개를 차례로 눌러 홈 → 공고 → 신청 관리 → 내 정보로 이동, 선택한 탭이 남색으로 표시된다.
  - 홈의 접수 전·접수 중 칸 → 공고 탭(해당 상태 탭)으로, 공고 상세 → 탭 바 없이 뜨고 뒤로 가기로 돌아온다.
  - 공고 상세 '처음 방문'에서 선정 방식 단계가 mock JSON으로 나온다(네트워크 요청 없음).
- 설정 전환 → `EXPO_PUBLIC_USE_MOCK=false`로 띄우면 `apiBaseUrl`로 요청이 나가는지 네트워크 탭에서 확인(백엔드가 없으면 오류가 `ApiError`로 처리되는지까지만).

## 하지 않을 것

- 로그인 화면·토큰 기기 저장·토큰 갱신(로그인 티켓)
- react-query·zustand 같은 새 의존성
- 공고 상세 A1~A4의 실제 API 연결(-179)
- 내 정보·신청 관리 화면 내용(각 화면 티켓)

## 열린 질문

1. **mock 전환 기본값**: `EXPO_PUBLIC_USE_MOCK`이 없으면 mock으로 동작하게 한다(지금 화면이 모두 목 데이터라서). 실 API를 쓰려면 `.env`에 `false`. 괜찮은지.
2. **'내 정보' 자리표시의 티켓 키**: 내 정보 화면 티켓 키를 모른다. 알려 주면 넣고, 없으면 "준비 중인 화면이에요"만 보인다.
3. **탭 이름**: Jira는 '내 신청', Figma·기존 코드는 '신청 관리'. 기존대로 '신청 관리'로 둔다.
