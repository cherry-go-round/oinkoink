# S15P31A303-453 — react-query 공통 설정과 홈 옮기기(1단계)

## 1. 머리말

- 티켓: [S15P31A303-453](https://ssafy.atlassian.net/browse/S15P31A303-453) (진행 중)
- 브랜치: `refactor/S15P31A303-453-react-query-home` (develop `a308513`에서 분리)
- 계획서: [S15P31A303-453 1단계 계획](../../plan/frontend/S15P31A303-453-react-query-home.md)
- 한 줄 요약: `@tanstack/react-query` 5.104.5를 넣고 공통 설정(재시도 규칙, 로그아웃 시 캐시 비우기, 앱·탭 복귀 재조회)을 만든 뒤 홈 A20·A21·B1을 옮겼다. 다른 탭에서 홈으로 돌아오면 세 요청이 다시 나간다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/package.json`·`package-lock.json` | `@tanstack/react-query` `^5.104.5`(lock: react-query·query-core 5.104.5) |
| `frontend/src/api/queryClient.ts` | 새 파일. 앱 전체 `QueryClient`, 재시도 판단 `shouldRetryQuery` |
| `frontend/src/api/queryClient.test.ts` | 새 테스트. HTTP 오류 401·404·500은 재시도 없음, 네트워크 오류는 1회 |
| `frontend/src/hooks/useAppStateFocus.ts` | 새 훅. 앱이 배경에서 돌아오면(`AppState` `active`) react-query `focusManager`에 알림. 웹은 건너뜀 |
| `frontend/src/hooks/useRefetchOnFocus.ts` | 새 훅. 탭·화면 복귀 때 넘긴 키로 시작하는 켜진(active) 쿼리만 `refetchQueries` |
| `frontend/src/app/_layout.tsx` | `QueryClientProvider`로 감쌈, `useAppStateFocus` 한 번, 로그인 상태가 `signedOut`이면 `queryClient.clear()` |
| `frontend/src/features/home/queryKeys.ts` | 새 파일. `homeKeys`(all·noticeCounts·schedules·applications) |
| `frontend/src/features/home/screens/HomeScreen.tsx` | `useKeyedRequest` 세 곳 → `useQuery`, `useRefetchOnFocus(homeKeys.all)` |
| `frontend/src/stores/README.md` | 서버 데이터: 1단계 적용, 공통 설정, 쿼리 키 규칙, 저장 뒤 무효화 방식(B4 → B1·B2·B3) |

## 3. 코드

- **재시도**: 서버가 답한 HTTP 오류(`ApiError`)는 다시 보내지 않는다. 401 재발급은 `requestApi`가 이미 하고, 404는 「준비 중」이 바로 보여야 하며, 나머지는 「다시 시도」 버튼으로 맡긴다. 응답이 없는 네트워크 오류만 1회 더 보낸다. -419 계획의 "4xx 재시도 없음"을 5xx까지 넓혔다(계획서에 적고 확인받음).
- **탭 복귀 재조회**: `useQuery`의 `refetch`는 꺼 둔(`enabled: false`) 쿼리도 불러 버린다. 그래서 관심 지역을 읽기 전 A20·A21이나 mock 개발용 시나리오의 B1까지 부를 수 있다. 이를 막으려고 `queryClient.refetchQueries({ queryKey, type: 'active' })`로 켜진 쿼리만 다시 부른다. 처음 들어올 때는 `useQuery`가 이미 부르므로 건너뛴다.
- **앱 복귀**: React Native에는 창 포커스가 없어서 공식 안내대로 `AppState`를 `focusManager`에 연결했다. 웹은 react-query가 브라우저 포커스를 직접 본다(`refetchOnWindowFocus` 기본값).
- **보이는 상태**: 다시 부르는 동안에는 오류 대신 불러오는 중으로 보이게 `getShownError`(fetching 중이면 null)를 두었다. 「다시 시도」를 누르면 지금처럼 로딩이 보인다. 탭 복귀로 다시 부르는 동안에는 이전 숫자·달력·카드가 그대로 보이다가 새 응답으로 바뀐다. 관심 지역이나 주가 바뀌면 키가 바뀌어 지금처럼 새로 불러온다.
- **로그아웃**: `AuthProvider`의 로그아웃·세션 만료가 모두 `signedOut`으로 끝나서, 루트 레이아웃이 그 상태를 보고 캐시를 비운다. `AuthProvider` 코드는 바꾸지 않았다.
- **staleTime**: 기본값 0. 명세가 진입·복귀마다 새로 부르라고 해서 캐시는 이전 값 보이기와 무효화에만 쓴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| `npm test` (`frontend/`) | 12개 묶음 105개 통과(새 테스트 4개 포함) |
| mock 웹(포트 8082, mock 로그인) · 홈 | 건수·달력·내 공고가 이전처럼 나옴. 시나리오 「신청 없음」 → 「진행 중인 신청이 없어요」. 관심 지역 서울 적용 → 버튼 「서울」, 저장값 `v1\|11000`, 새 키(`["home","noticeCounts",["11000"]]`)로 조회 |
| mock 웹 · 탭 복귀(임시 확인 코드로 쿼리 캐시 구독) | 홈 → 공고 탭에서는 홈 요청 없음. 공고 → 홈 복귀 때 `refetchQueries({queryKey:["home"],type:"active"})` 1회, B1·A20·A21 각 1회 실행. 꺼진 쿼리(관심 지역 읽기 전 `[]` 키)는 실행 안 됨 |
| mock 웹 · 로그아웃 | 쿼리 캐시 5개 → 0개, 시작 화면으로 이동 |
| 에뮬레이터 실서버(로그인 상태) | 홈이 오류 없이 나옴(접수 전 3·접수 중 1·마감 2, 달력, 「진행 중인 신청이 없어요」). 앱을 배경에 보냈다 최근 앱으로 복귀, 공고 탭 → 홈 복귀 모두 JS 오류·경고 없음 |
| 에뮬레이터 실서버 · 요청 기록(로컬 기록용 프록시 경유) | 홈 진입: `token/refresh` 뒤 `/me/home/applications`·`notice-counts`·`schedules` 각 1회. 공고 탭으로: `/notices`만, 홈 요청 없음. 홈으로 복귀: 세 요청 각 1회. 앱을 배경에 둔 동안: 요청 없음. 최근 앱으로 복귀: 세 요청 각 1회 |

- 확인용 설정: 로컬 `frontend/.env`(커밋 안 함)를 mock 확인 때만 잠시 `EXPO_PUBLIC_USE_MOCK=true`로 바꿨다가 되돌렸다. 탭 복귀 확인용으로 `queryClient`를 잠시 전역에 노출하는 한 줄을 넣었다가 확인 뒤 지웠다(커밋에 없음). 웹 localStorage의 확인용 값도 지웠다.
- 포트: 8081은 다른 세션(worktree)의 웹 서버가 쓰고 있어서 mock 웹·에뮬레이터 모두 8082로 띄웠다. 웹 카카오 로그인은 리다이렉트 주소가 `localhost:8081`이라 8082 창으로 결과를 넘기지 못해(출처가 달라 팝업이 계속 로딩) 웹 실서버 확인은 하지 못했다. 개발 서버에 CORS가 없어 웹은 원래 실 API를 부를 수 없다(`frontend/README.md`).
- 실서버 요청 기록: 저장소 밖 임시 프록시(`localhost:8787` → `https://oinkoink.kr`, 요청 경로만 출력)를 띄우고 `adb reverse tcp:8787`로 에뮬레이터 앱의 요청을 지나가게 했다. 이를 위해 로컬 `.env`의 `EXPO_PUBLIC_API_URL`을 잠시 프록시 주소로 바꾸고 Metro를 `--clear`로 다시 띄웠다(캐시에 이전 주소가 남아 있었음). 확인 뒤 프록시를 끄고 `.env`를 백업으로 되돌렸으며 `adb reverse`도 풀었다.
- 처음 탭 복귀를 확인할 때 세 요청이 두 번씩 찍혔다. 다시 재 보니 `refetchQueries` 호출 1회에 요청 1회씩이었다. 첫 측정의 추가 1회는 브라우저 창 포커스 재조회(웹 기본 동작)가 겹친 것으로 보인다.
- 최신 기준 브랜치 반영 여부: develop `a308513`에서 분리. push 전 origin/develop `381df96`(AI·BE·문서 변경, frontend 파일 없음)로 충돌 없이 rebase하고 `typecheck`·`lint`·`format:check`·`npm test`(105개)를 다시 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 티켓 기준 5(공고 목록·상세·근거 훅 이전, `useKeyedRequest` 삭제)는 이번 범위가 아니다. 이 MR 뒤 이 티켓에서 이어 하거나 후속 티켓으로 나눈다.
- 남은 작업·위험:
  - 화면·훅 렌더 테스트 도구가 없어 탭 복귀·로그아웃 동작은 자동 테스트가 없다.
  - 웹에서는 브라우저 창 포커스로도 홈을 다시 부른다(react-query 기본값). 명세의 진입·복귀 재조회와 어긋나지 않아 그대로 두었다.
- 전달 상태: 커밋·push 완료, develop 대상 MR 생성. 머지는 사람이 한다. 새 의존성이 들어가므로 FE 팀원에게 알린다.
