# src/stores

상태를 어디에 두는지 정리한 안내다. 전역 상태 라이브러리(zustand 등)는 쓰지 않아서 지금 이 폴더에는 코드가 없다(-419에서 정함).

| 상태                       | 두는 곳                                                     | 예                                                                                    |
| -------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 한 화면 안의 상태          | 그 화면·컴포넌트의 `useState`·`useReducer`                  | 필터 시트, 온보딩 답변(`features/onboarding/hooks/useOnboardingAnswers.ts`)           |
| 여러 화면이 함께 쓰는 상태 | React Context                                               | 로그인 세션(`features/auth/AuthProvider.tsx`)                                         |
| 기기에 저장하는 값         | 저장 모듈(SecureStore, 웹은 localStorage)과 그 값을 읽는 훅 | Refresh 토큰(`api/tokenStorage.ts`), 관심 지역(`features/home/useInterestRegions.ts`) |
| 서버 데이터                | `features/<도메인>/hooks/`의 훅                             | 아래 「서버 데이터」                                                                  |

## 서버 데이터

react-query(`@tanstack/react-query`)로 옮기기로 했다(-453, 아직 설치 전). 화면 복귀 시 다시 부르기와 저장 뒤 다른 화면 새로 받기를 명세 「호출 구성」대로 맞추려는 것이다. 순서와 설정은 [-419 계획서](../../../docs/plan/frontend/S15P31A303-419-state-management-docs.md)의 「react-query 도입 계획」을 따른다.

- -453의 공통 설정이 들어온 뒤 새로 만드는 화면은 react-query로 짓는다.
- 그 전과 아직 옮기지 않은 화면은 공통 `useKeyedRequest`(`src/hooks/`)를 쓴다. 요청 키가 바뀌면 다시 부르고 캐시는 없다.

## 전역 상태 라이브러리

Context로 감당하기 어려운 전역 상태(자주 바뀌어 다시 그리기가 많은 값 등)가 생기면 그때 도입을 따로 정한다. 그 전에는 이 폴더에 스토어를 만들지 않는다.
