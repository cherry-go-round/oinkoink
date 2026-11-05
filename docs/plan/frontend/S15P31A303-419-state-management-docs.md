# S15P31A303-419 — 상태 관리 도구 방향 정하기와 문서 맞추기

## 티켓·완료 기준

- 티켓: [S15P31A303-419](https://ssafy.atlassian.net/browse/S15P31A303-419) (진행 중)
- 브랜치: `docs/S15P31A303-419-state-management-docs`
- 완료 기준(티켓):
  - [ ] 문서 수정과 도구 도입 중 하나로 방향을 정하고 이유를 기록한다
  - [ ] `src/stores/README.md`(그리고 상태·요청 처리를 언급하는 다른 FE 문서)가 실제 구현과 일치한다
  - [ ] 도입하기로 정했다면 의존성 추가·적용 범위를 별도 계획서로 확인받는다

## 정한 방향 (사용자 확인)

| 도구 | 방향 | 이유 |
| --- | --- | --- |
| zustand(전역 상태) | **문서를 코드에 맞춘다.** 도입하지 않는다 | 여러 화면이 함께 쓰는 상태는 로그인 세션(Context)과 관심 지역(기기 저장 + 화면 들어올 때 다시 읽기)뿐이고 둘 다 문제없다. 예정된 화면에도 Context로 어려운 전역 상태가 없다 |
| react-query(서버 데이터) | **코드를 문서에 맞춘다.** 도입한다 | 명세 「홈 호출 구성」·「신청 관리 호출 구성」이 탭 복귀 시 재조회와 저장(B4 등) 뒤 여러 화면 재조회를 요구한다. 지금 `useKeyedRequest`는 둘 다 못 하고, 홈은 이미 탭 복귀 재조회가 빠져 있다. 신청 관리(-206·-208)의 저장 API 8개가 곧 들어온다 |

경위: 두 도구는 10/16 프로젝트 생성(-41) 때 "쓰는 티켓에서 넣는다"는 예정으로 문서에 적었다. 그 뒤 기능 티켓(-192·-194·-195)이 설치를 미뤘고, -202에서 만든 `useKeyedRequest`가 표준처럼 퍼졌다. 쓰지 않기로 정한 기록은 없다.

## 이 티켓에서 할 일 — 문서 (파일 단위)

- `frontend/src/stores/README.md`: 다시 쓴다.
  - 전역 상태 라이브러리(zustand)는 쓰지 않는다. 여러 화면이 함께 쓰는 상태는 React Context로 둔다(예: `features/auth/AuthProvider.tsx`).
  - 기기에 저장하는 값은 저장 모듈(SecureStore, 웹은 localStorage)과 그 값을 읽는 훅으로 둔다(예: `api/tokenStorage.ts`, `features/home/useInterestRegions.ts`).
  - 한 화면 안의 상태는 `useState`·`useReducer`.
  - 서버 데이터는 react-query로 옮기는 중이며 순서는 아래 도입 계획을 따른다. 옮기기 전 화면은 `features/<도메인>/hooks/`의 `useKeyedRequest` 훅을 쓴다.
  - Context로 감당하기 어려운 전역 상태가 생기면 라이브러리 도입을 따로 정한다. `stores/` 폴더는 이 안내를 위해 남긴다.
- `frontend/README.md`: 폴더 구조의 `stores/  # zustand 전역 상태`를 실제에 맞게 고친다(전역 상태 규칙 안내, 라이브러리 없음).
- 코드·의존성은 이 티켓에서 바꾸지 않는다.

## react-query 도입 계획 (구현은 새 티켓)

구현은 새 티켓 [S15P31A303-453](https://ssafy.atlassian.net/browse/S15P31A303-453) 「[FE][COM] 서버 데이터 요청을 react-query로 옮기기」에서 진행한다(-419가 막는 관계로 연결). 단계마다 MR을 나눈다.

### 의존성

- `@tanstack/react-query` `5.104.5`. 순수 JS 라이브러리라 frontend README 규칙대로 `npm install`로 넣는다. peer는 React `^18 || ^19`(지금 19.2.3).
- 개발 도구(devtools)는 넣지 않는다.

### 공통 설정 (1단계)

- `src/api/queryClient.ts`(새 파일): `QueryClient` 하나와 기본값.
  - `retry`: 네트워크 오류만 1회. `ApiError` 4xx(401·404 등)는 다시 시도하지 않는다. 401 재발급은 지금처럼 `requestApi`가 맡는다.
  - `staleTime`: 0(기본값). 명세가 진입·복귀마다 새로 부르라고 해서 캐시는 "다른 화면에서 무효로 만들기"와 "돌아올 때 이전 값을 먼저 보이기"에만 쓴다.
- `src/app/_layout.tsx`: `QueryClientProvider`로 감싼다. 로그아웃하면 `queryClient.clear()`로 다른 회원 데이터를 지운다.
- 앱 화면 복귀: React Native에는 창 포커스가 없어서 공식 안내대로 `AppState`를 `focusManager`에 연결하고, 탭·화면 복귀는 `useFocusEffect`로 `refetch`하는 공통 훅(`src/hooks/useRefetchOnFocus.ts`)을 둔다.
- 쿼리 키: 도메인마다 `features/<도메인>/queryKeys.ts`에 모은다. 예: `['home', 'noticeCounts', regionCodes]`.
- mock 모드: `queryFn`이 지금처럼 `features/<도메인>/api.ts` 함수를 부르므로 그대로 동작한다.
- 테스트: 훅 테스트용 `QueryClientProvider` 감싸기 도우미를 하나 둔다.

### 옮기는 순서

| 단계 | 대상 | 이유 |
| --- | --- | --- |
| 1 | 공통 설정 + 홈 A20·A21·B1(`HomeScreen`) | 탭 복귀 재조회가 지금 빠져 있는 곳. 효과를 바로 확인할 수 있다 |
| 2 | 신청 관리 새 화면(-206·-208): B2·B3 `useQuery`, B4~B7·B12·B13 `useMutation` + 성공 시 B1·B2·B3 키 무효화 | 새로 만드는 화면은 처음부터 react-query로 짓는다 |
| 3 | 공고 목록(`useNoticeList` → `useInfiniteQuery`, `useNoticeCount`, `useNoticeFilterOptions`) | 쪽 넘김 로직을 직접 만든 곳 |
| 4 | 공고 상세(`useAnnouncementDetail`, `useConditions` 등 7개, 주택 상세)·근거(`useEvidences`, `useFileAccess`) | 동작이 안정적이라 마지막 |
| 5 | `useKeyedRequest` 삭제, `stores/README.md`의 "옮기는 중" 문구 정리 | 다 옮긴 뒤 |

- 교체 대상 규모: `useKeyedRequest`를 쓰는 13개 파일(15곳)과 직접 구현 2개(`useNoticeList`, `useAnnouncementDetail`).
- 화면에 넘기는 값(`data`·`error`·`reload`)은 단계마다 훅 안에서 같은 모양으로 맞춰 화면 코드 변경을 줄인다.

### 검증(구현 티켓에서)

- 단계마다 `typecheck`·`lint`·`format:check`·`test`.
- 1단계: 다른 탭에 갔다가 홈으로 돌아오면 A20·A21·B1 요청이 다시 나가는지(mock 웹 네트워크·에뮬레이터 실서버). 관심 지역 변경, 다시 시도 버튼이 지금처럼 동작하는지.
- 2단계: B4 저장 뒤 홈 B1·목록 B2 두 탭·상세 B3이 새로 받아지는지.
- 로그아웃 뒤 다른 계정으로 로그인해도 이전 회원 데이터가 보이지 않는지.

### 위험

- 2차 릴리스(11/12)까지 1주일이다. 기존 화면(3·4단계)은 릴리스 일정에 맞춰 미룰 수 있다. 1·2단계만 먼저 해도 명세 요구는 맞출 수 있다.
- FE 코드를 함께 쓰는 팀원(조은진·이가은)도 새 방식을 따라야 한다. 이 계획을 팀에 공유하고 이견이 있으면 구현 티켓 전에 다시 정한다.

## 검증 — 이 티켓(문서)

- 문서 내용 → 적은 파일 경로·훅 이름이 develop에 실제로 있는지 하나씩 확인한다.
- 남은 언급 → `git grep -i -E "zustand|react-query|tanstack"`(계획서·결과 문서 제외)에서 고친 두 파일 말고 남은 곳이 없는지 확인한다.
- 형식 → 고친 문서를 `npx prettier --check`로 확인한다.
- 문서만 바뀌므로 `typecheck`·`lint`·`test`는 생략하고 결과 문서에 이유를 적는다.

## 하지 않을 것

- 이 티켓에서 react-query 설치·코드 교체(새 티켓에서).
- zustand 도입.
- 기능 간 직접 import 정리(-420).

## 열린 질문

없음. 구현 티켓은 -453(작업, 담당 김예원, Medium, SP 3, Label `FE`·`Refactor`·`COM`)으로 만들었다.
