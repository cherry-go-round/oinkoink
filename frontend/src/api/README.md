# src/api

백엔드와 통신하는 공통 코드를 둔다.

| 파일             | 역할                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `config.ts`      | **실 API 주소·mock 전환 설정을 모으는 한 곳.** `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_USE_MOCK`을 읽는다                                                                                                                                                                                                                                                                                                       |
| `client.ts`      | `requestApi(method, path, options)`. 기본 주소 붙이기, `Authorization: Bearer` 토큰, 백엔드 응답 껍데기(`{ success, data, error }`)에서 `data` 꺼내기, 실패를 `ApiError`(status·code·message)로 바꾸기, mock 모드면 JSON 돌려주기. `data`가 없는 응답(로그아웃)은 `requestApiWithoutData`. `/auth/` 밖의 요청이 401이면 Refresh 토큰으로 한 번 재발급해 다시 보내고, 재발급까지 거절되면 세션 만료를 알린다 |
| `apiError.ts`    | `ApiError`(status·code·message). `client.ts`와 mock 응답이 같이 쓴다. status 0은 네트워크 오류다                                                                                                                                                                                                                                                                                                            |
| `authToken.ts`   | 로그인 토큰 보관. Access 토큰은 메모리, Refresh 토큰은 기기 저장(`tokenStorage.ts`: SecureStore, 웹은 `tokenStorage.web.ts`: localStorage)                                                                                                                                                                                                                                                                  |
| `queryClient.ts` | 앱 전체가 쓰는 `QueryClient` 하나. 서버가 답한 HTTP 오류는 다시 보내지 않고 네트워크 오류만 한 번 더 보낸다. 쓰는 규칙은 [상태 관리 안내](../../../docs/conventions/frontend/state-management.md)                                                                                                                                                                                                           |
| `queryState.ts`  | `getRequestState`. react-query 조회 결과를 화면이 쓰는 `data`·`error`·`reload`로 바꾼다                                                                                                                                                                                                                                                                                                                     |
| `mocks/`         | mock 모드의 경로별 응답(`data` 부분만)과 경로 표(`mocks/index.ts`). 경로 값마다 응답이 다르면 `:이름` 값을 받는 함수로 둔다(예: A3 `:assessmentId`)                                                                                                                                                                                                                                                         |

mock 응답 함수는 Promise를 돌려주거나 `ApiError`(`apiError.ts`)를 던져 비동기 응답·실패를 흉내 낼 수 있다(예: 근거 A7·A9, `features/evidence/mocks.ts`).

## 실 API로 바꾸기

1. `frontend/.env`(`.env.example` 복사)에 `EXPO_PUBLIC_API_URL`을 실제 주소로, `EXPO_PUBLIC_USE_MOCK=false`로 둔다.
2. Metro를 다시 띄운다(`npm start`). 환경변수는 번들할 때 들어간다.

코드에 주소를 직접 쓰지 않는다. 경로는 명세의 경로(예: `/notices/{noticeId}/selection-methods`)를 쓰고, `/api` 같은 접두사는 기본 주소에 넣는다.

## 엔드포인트 함수

- 호출 함수 이름은 `getAnnouncementSummary`, `listNotices`, `updateMyTrack`처럼 동사 + 대상으로 짓는다.
- 응답 타입이 화면 도메인 타입과 같으면 `features/<도메인>/api.ts`에서 `requestApi`를 불러 쓴다(예: 공고 상세 A5 `getSelectionMethods`). 백엔드 OpenAPI에서 타입을 생성하면 이 폴더로 옮긴다.
- React 훅은 두지 않는다. 훅은 `features/<도메인>/hooks/`에서 이 폴더의 함수를 감싼다.
