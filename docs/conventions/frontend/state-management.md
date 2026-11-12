# 프런트엔드 상태 관리

프런트엔드에서 상태를 어디에 두는지 정리한 안내다. 전역 상태 라이브러리(zustand 등)는 쓰지 않는다(-419에서 정함). 아래 경로는 `frontend/src/` 기준이다.

| 상태                       | 두는 곳                                                                        | 예                                                                          |
| -------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| 한 화면 안의 상태          | 그 화면·컴포넌트의 `useState`·`useReducer`                                     | 필터 시트, 온보딩 답변(`features/onboarding/hooks/useOnboardingAnswers.ts`) |
| 여러 화면이 함께 쓰는 상태 | React Context                                                                  | 로그인 세션(`features/auth/AuthProvider.tsx`)                               |
| 기기에 저장하는 값         | 공통 저장 모듈(`storage/deviceStorage.ts`, 웹은 `.web.ts`)과 키를 가진 모듈·훅 | Refresh 토큰(`api/authToken.ts`), 관심 지역(`hooks/useInterestRegions.ts`)  |
| 서버 데이터                | react-query 또는 `features/<도메인>/hooks/`의 훅                               | 아래 「서버 데이터」                                                        |

## 서버 데이터

서버 데이터 요청은 모두 react-query(`@tanstack/react-query`)로 한다(-419에서 정하고 -453에서 옮김). 화면 복귀 시 다시 부르기와 저장 뒤 다른 화면 새로 받기를 명세 「호출 구성」대로 맞추려는 것이다. 새로 만드는 화면도 react-query로 짓는다.

- 다시 부르는 때는 화면마다 다르다.
  - 홈은 탭 복귀 때 다시 부른다(명세).
  - 공고 목록은 탭 복귀 때는 그대로 두고, 앱 복귀와 하단 「공고」 다시 누름(맨 위로 + 첫 쪽부터) 때 새로 받는다. 하단 탭 바(`app/(tabs)/_layout.tsx`)가 `tabPress`를 보내서 화면이 「다시 누름」을 알 수 있다.
  - 공고 상세·주택 상세·근거는 보는 유형·주택·근거 대상이 바뀔 때와 앱 복귀 때 다시 부른다. 같은 공고를 다시 열면 받아 둔 값을 먼저 보이고 새로 받는다. 원문 뷰어 등에 갔다 돌아오면 그대로다.
  - 원문 파일 접근(A9)은 앱 복귀 때 다시 받지 않고 캐시도 남기지 않는다. 새 서명 URL을 받으면 보던 PDF를 처음부터 다시 그리기 때문이다.
- 화면에 `data`·`error`·`reload`로 넘길 때는 `api/queryState.ts`의 `getRequestState`를 쓴다. 다시 받다 실패해도 받아 둔 값을 그대로 보인다(-717). `error`는 보여 줄 값 없이 실패했을 때만 채운다.
  - 낡은 값을 보면 잘못 판단할 수 있는 조회는 `{ hidesDataOnError: true }`로 실패 뒤 이전 값을 숨긴다. 판정(조건 `useConditions`·예상 순위 `useRanking`)이 그렇다(COM-04: 이전 판정을 대신 보이지 않음).

공통 설정:

- `api/queryClient.ts`: 앱 전체의 `QueryClient` 하나. 서버가 답한 HTTP 오류(`ApiError`)는 다시 보내지 않고 네트워크 오류만 한 번 더 보낸다. 로그인 전이 되면(로그아웃·세션 만료) 루트 레이아웃이 캐시를 비운다.
- 앱이 배경에서 돌아오면 `hooks/useAppStateFocus.ts`가 react-query에 알린다(루트 레이아웃에서 한 번).
- 탭·화면에 다시 들어올 때 다시 부르려면 화면에서 `hooks/useRefetchOnFocus.ts`에 쿼리 키 앞부분을 넘긴다(예: 홈은 `homeKeys.all`). 꺼 둔(`enabled: false`) 쿼리는 부르지 않는다.

쿼리 키:

- 도메인마다 `features/<도메인>/queryKeys.ts`에 모은다(예: `features/home/queryKeys.ts`의 `homeKeys`). 첫 칸은 도메인 이름이고, 요청 값(지역 코드·기간 등)을 뒤에 붙인다.

저장 뒤 다른 화면 새로 받기:

- 저장 API는 `useMutation`으로 부르고, 성공하면 영향받는 화면의 키를 `queryClient.invalidateQueries`로 무효화한다. 보고 있는 화면은 바로 다시 부르고, 나머지는 다음에 들어올 때 새로 받는다.
- 예: 신청 유형 저장(A6) 성공 → 공고 목록 `noticeKeys.all`(판정 배지가 바뀔 수 있음).
- 예: 신청 상태 변경(B4, -186) 성공 → `features/application/queryKeys.ts`의 `applicationKeys.all`(신청 목록(B2) 두 탭, 그 신청의 상세(B3)·다음 할 일)과 서류 `documentCheckKeys.all`. 홈(B1)은 탭 복귀 때 다시 부른다.

## 전역 상태 라이브러리

Context로 감당하기 어려운 전역 상태(자주 바뀌어 다시 그리기가 많은 값 등)가 생기면 그때 도입을 따로 정한다. 그 전에는 스토어 폴더(`src/stores/`)를 만들지 않는다.
