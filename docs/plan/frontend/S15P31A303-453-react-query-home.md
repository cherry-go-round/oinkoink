# S15P31A303-453 — react-query 공통 설정과 홈 옮기기(1단계)

## 티켓·완료 기준

- 티켓: [S15P31A303-453](https://ssafy.atlassian.net/browse/S15P31A303-453) (진행 중)
- 브랜치: `refactor/S15P31A303-453-react-query-home`
- 도입 계획: [-419 계획서 「react-query 도입 계획」](S15P31A303-419-state-management-docs.md)의 1단계
- 이번 작업의 완료 기준(티켓 기준 1~4):
  - [ ] `@tanstack/react-query` 설치, `QueryClient` 기본값(HTTP 오류 재시도 없음, 로그아웃·세션 만료 시 캐시 비움), `QueryClientProvider`, 앱 복귀(AppState)·화면 복귀 재조회 공통 훅
  - [ ] 홈 A20·A21·B1을 react-query로 옮기고, 다른 탭에서 홈으로 돌아오면 세 요청이 다시 나간다
  - [ ] 관심 지역 변경·다시 시도·mock 모드·mock 시나리오 칩이 지금처럼 동작한다
  - [ ] 신청 관리(-206·-208) 저장 뒤 B1·B2·B3 키를 무효화하는 방식을 문서로 정리한다
- 티켓 기준 5(3·4단계, `useKeyedRequest` 삭제)는 이번 범위가 아니다. 이 MR 뒤 일정에 맞춰 이 티켓에서 이어 하거나 후속 티켓으로 나눈다.

## 왜 필요한가

- 명세 「홈 호출 구성」은 A20·A21·B1을 "홈 진입·탭 복귀" 때 다시 부르라고 한다. 지금 `useKeyedRequest`는 요청 키가 같으면 다시 부르지 않아서, 다른 탭에 갔다 오면 홈 숫자·달력·내 공고가 그대로다.
- 신청 관리가 들어오면 B4 저장 뒤 홈 B1도 새로 받아야 한다. react-query의 키 무효화로 처리하려면 홈이 먼저 react-query 위에 있어야 한다.

## 할 일 — 파일 단위

### 의존성

- `frontend/package.json`·`package-lock.json`: `npm install @tanstack/react-query@5.104.5`(순수 JS라 frontend README 규칙대로 `npm install`). peer React `^18 || ^19`(지금 19.2.3). 같은 버전의 `@tanstack/query-core`가 함께 들어온다. devtools는 넣지 않는다.

### 공통 설정

- `frontend/src/api/queryClient.ts`(새 파일)
  - 앱 전체가 쓰는 `QueryClient` 하나.
  - `retry`: `ApiError`(서버가 답한 HTTP 오류: 401·404·5xx 등)는 다시 시도하지 않는다. 네트워크 오류만 1회. 401 재발급은 지금처럼 `requestApi`가 맡고, 404 「준비 중」 표시(`isNotReady`)도 바로 보인다.
  - `staleTime` 0(기본값), `refetchOnWindowFocus`는 기본값(웹 창 포커스, 앱은 아래 AppState).
  - 재시도 판단 함수를 따로 내보내 테스트한다.
- `frontend/src/hooks/useAppStateFocus.ts`(새 파일): 앱이 배경에서 돌아오면(`AppState` `active`) react-query `focusManager`에 알린다(react-query React Native 공식 안내 방식). 웹은 브라우저 포커스를 react-query가 직접 본다.
- `frontend/src/hooks/useRefetchOnFocus.ts`(새 파일): 탭·화면에 다시 들어올 때(`useFocusEffect`) 넘긴 `refetch`를 부른다. 처음 들어올 때는 `useQuery`가 이미 부르므로 건너뛴다.
- `frontend/src/app/_layout.tsx`
  - `QueryClientProvider`로 감싼다(`AuthProvider` 바깥).
  - 로그인 상태가 `signedOut`이 되면(로그아웃·세션 만료) `queryClient.clear()`로 이전 회원 데이터를 지운다.
  - `useAppStateFocus`를 한 번 건다.

### 홈

- `frontend/src/features/home/queryKeys.ts`(새 파일)
  - `homeKeys.all = ['home']`
  - `noticeCounts(regionCodes)`
  - `schedules(from, to, regionCodes)`
  - `applications()`
- `frontend/src/features/home/screens/HomeScreen.tsx`
  - `useKeyedRequest` 세 곳을 `useQuery`로 바꾼다. 부르는 조건은 지금과 같다: 관심 지역을 읽은 뒤(A20·A21), mock 개발용 시나리오가 아닐 때(B1).
  - 화면에 쓰는 값(`data`·`error`·다시 시도)은 지금과 같은 뜻으로 맞춘다.
  - 세 쿼리에 `useRefetchOnFocus`를 건다.
- 차이 하나(의도한 개선): 탭 복귀로 다시 부르는 동안 이전 숫자·달력·카드를 그대로 보이고 새 응답이 오면 바꾼다. 관심 지역이나 주를 바꾸면 지금처럼 새로 불러온다(키가 바뀜).

### 문서

- `frontend/src/stores/README.md`
  - 「서버 데이터」를 "1단계(공통 설정·홈) 적용, 새 화면은 react-query로"로 고친다.
  - 쿼리 키 규칙(`features/<도메인>/queryKeys.ts`)을 적는다.
  - 저장 뒤 무효화 방식(티켓 기준 4)을 적는다. 예: B4 성공 시 `invalidateQueries`로 `homeKeys.applications()`, 신청 목록(B2) 두 탭 키, 상세(B3) 키. B2·B3 키 이름은 -206·-208에서 `features/applications/queryKeys.ts`로 정한다.
- 계획서·결과 문서.

### 테스트

- `frontend/src/api/queryClient.test.ts`(새 파일): `ApiError`(401·404·500)는 다시 시도하지 않고, 네트워크 오류는 1회만 다시 시도한다.
- 화면·훅 렌더 테스트는 지금 저장소에 테스트 도구(`@testing-library/react-native`)가 없어서 넣지 않는다. 동작은 아래 수동 확인으로 본다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`가 통과한다.
- mock 웹(`EXPO_PUBLIC_USE_MOCK=true` 임시) → 홈 세 영역이 지금처럼 나온다. 관심 지역을 바꾸면 건수·달력이 바뀐다. mock 시나리오 칩(단지형·물색형·직접 입력·계약 완료·신청 없음)이 지금처럼 바뀐다.
- 탭 복귀 재조회 → 웹 실서버(로그인은 사용자가 직접)에서 다른 탭에 갔다 홈으로 돌아오면 브라우저 네트워크에 `/me/home/notice-counts`·`/me/home/schedules`·`/me/home/applications`가 다시 찍힌다. mock 모드는 요청이 네트워크로 나가지 않아 이것으로 확인할 수 없다.
- 에뮬레이터 실서버 → 홈이 오류 없이 나온다. 앱을 배경으로 보냈다 돌아와도 오류가 없다.
- 로그아웃 → 로그아웃 뒤 다시 로그인하면 홈이 새로 불린다(이전 데이터가 잠깐 보이지 않는다).

## 하지 않을 것

- 공고 목록·상세·근거 훅 이전(3·4단계), `useKeyedRequest` 삭제.
- 신청 관리 화면·B4 저장 연결(-206·-208·-186).
- 오프라인 감지(`onlineManager`)와 그에 필요한 `@react-native-community/netinfo`.
- 화면·훅 렌더 테스트 도구 추가.

## 열린 질문

없음. 버전·순서·기본값은 -419 계획서에서 확인받은 대로다.
