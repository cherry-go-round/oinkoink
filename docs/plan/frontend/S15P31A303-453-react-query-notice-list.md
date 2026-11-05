# S15P31A303-453 — 공고 목록 요청을 react-query로 옮기기(3단계)

## 티켓·완료 기준

- 티켓: [S15P31A303-453](https://ssafy.atlassian.net/browse/S15P31A303-453) (진행 중)
- 브랜치: `refactor/S15P31A303-453-react-query-notice-list`
- 도입 계획: [-419 계획서 「react-query 도입 계획」](S15P31A303-419-state-management-docs.md)의 3단계. 1단계(공통 설정·홈)는 MR !193으로 머지됐다.
- 이번 작업의 완료 기준:
  - [ ] 공고 목록 A11(`useNoticeList`), 필터 시트 건수 A13(`useNoticeCount`), 필터 선택지 A12(`useNoticeFilterOptions`)를 react-query로 옮긴다.
  - [ ] 목록 화면·필터 시트가 쓰는 값(`items`·`response`·`isLoading`·`error`·`loadMore`·`reload`, `data`)의 뜻은 그대로다.
  - [ ] 쪽 넘김이 지금처럼 동작한다: 20건씩 이어 붙이기, 탭·필터·관심 지역이 바뀌면 첫 쪽부터, 다음 쪽이 실패해도 받은 카드는 남기고 아래에 「다시 시도」.
  - [ ] 다시 부르는 때(사용자 확인):
    - 다른 탭에서 돌아오면 그대로 둔다(요청 없음, 스크롤 유지).
    - 앱이 배경에서 돌아오면 받은 쪽을 그대로 다시 받는다(스크롤 유지).
    - 공고 탭에서 하단 「공고」를 한 번 더 누르면 맨 위로 올리고 첫 쪽부터 새로 받는다.
- 티켓 기준 5 중 4단계(공고 상세·근거)와 `useKeyedRequest` 삭제는 이번 범위가 아니다.

## 왜 필요한가

- 신청 관리·온보딩 저장 뒤 공고 목록의 판정 배지 등을 새로 받게 하려면 목록도 react-query 키 위에 있어야 무효화할 수 있다.
- `useNoticeList`는 쪽 넘김·늦은 응답 버리기·쪽 실패 보존을 직접 구현했다(116줄). react-query `useInfiniteQuery`가 같은 일을 하므로 직접 구현을 줄인다.

## 할 일 — 파일 단위

- `frontend/src/features/announcements/queryKeys.ts`(새 파일): `noticeKeys`
  - `all: ['notices']`
  - `list(statusTab, filters)`
  - `count(statusTab, filters)`
  - `filterOptions()`
- `frontend/src/features/announcements/hooks/useNoticeList.ts`
  - `useInfiniteQuery`로 바꾼다. 첫 쪽 0, 다음 쪽은 받은 응답의 `hasNext`가 true일 때 `page + 1`.
  - 관심 지역을 아직 모르면(`filters` null) 부르지 않는다(`enabled`).
  - 돌려주는 값은 지금과 같은 모양(`NoticeListState`)으로 맞춘다.
    - `items`: 받은 쪽을 이어 붙인 목록
    - `response`: 마지막 쪽 응답
    - `isLoading`: 첫 쪽이나 다음 쪽을 부르는 중
    - `error`: 지금 실패
    - `loadMore`: 다음 쪽이 있고 부르는 중·실패가 아닐 때만
    - `reload`: 첫 쪽 실패면 다시 부르기, 다음 쪽 실패면 그 쪽만 다시
    - `refresh`(새로 더함): 받은 쪽을 첫 쪽만 남기고 다시 부른다. 하단 탭 다시 누름에 쓴다.
  - 앱 복귀 재조회는 1단계의 `useAppStateFocus`(react-query 포커스)가 그대로 맡는다. 탭 복귀 재조회(`useRefetchOnFocus`)는 걸지 않는다.
  - 다음 쪽 번호를 정하는 함수를 따로 내보내 테스트한다.
- `frontend/src/app/(tabs)/_layout.tsx`: 직접 만든 하단 탭(`BottomNavigation`)이 React Navigation 기본 탭 바처럼 `tabPress` 이벤트를 보내게 한다. 지금은 보내지 않아서 화면이 "이미 보고 있는 탭을 또 눌렀다"를 알 수 없다. 이동할 때는 탭이 가진 파라미터를 그대로 넘긴다(구현 중 추가: develop의 -332 홈 결함 수정으로 공고 목록의 상태 탭이 주소 파라미터 `status`로 옮겨져, 주소만으로 이동하면 다른 탭에서 돌아올 때 접수 중으로 돌아갔다).
- `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx`: 목록(`FlatList`)에 `useScrollToTop`(expo-router 제공)을 걸어 다시 누르면 맨 위로 올리고, 같은 `tabPress`에서 `refresh`를 부른다. 그 밖의 화면 코드는 바꾸지 않는다.
- `frontend/src/features/announcements/hooks/useNoticeCount.ts`: `useQuery`로. 고르는 중인 조건마다 키가 바뀌어 다시 부르고, 받기 전에는 `data`가 없다(지금과 같음).
- `frontend/src/features/announcements/hooks/useNoticeFilterOptions.ts`: `useQuery`로. 시트를 다시 열면 이전 선택지를 먼저 보이고 새로 받는다.
- `frontend/src/features/announcements/noticePages.test.ts`(새 파일): 다음 쪽 번호 함수와 쪽 이어 붙이기를 확인한다.
- `frontend/src/stores/README.md`: 「지금 react-query를 쓰는 곳」에 공고 목록을 더하고 남은 곳을 공고 상세·근거로 고친다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`가 통과한다.
- mock 웹(`EXPO_PUBLIC_USE_MOCK=true` 임시)
  - 접수 중·접수 전·접수 마감 탭마다 카드와 건수가 나온다.
  - 목록 끝까지 내리면 다음 쪽(mock `PAGING_NOTICES`)이 붙는다.
  - 탭·필터·관심 지역을 바꾸면 첫 쪽부터 새로 나온다.
  - 필터 시트에서 고를 때마다 「공고 n건 보기」가 바뀐다. 선택지가 나온다.
  - 홈에 갔다 돌아오면 목록·스크롤이 그대로다. 공고 탭에서 「공고」를 다시 누르면 맨 위로 올라가고 첫 쪽부터 다시 받는다.
- 에뮬레이터 실서버(요청 기록용 로컬 프록시, 453 1단계와 같은 방법) → 목록·필터 시트가 오류 없이 나온다. 탭 복귀 때는 `/notices` 요청이 없고, 앱 복귀·「공고」 다시 누름 때는 `/notices`가 다시 나간다.

## 하지 않을 것

- 공고 상세·근거 훅(4단계), `useKeyedRequest` 삭제.
- 위 「다시 부르는 때」 밖의 목록 화면·필터 시트 화면 코드 변경.
- 홈·다른 탭의 「다시 누름」 동작(이번에는 공고 탭만. `tabPress` 이벤트는 모든 탭에 보내지만 받아서 쓰는 곳은 공고 목록뿐).
- 검색 화면, 판정 결과 필터 등 -327의 남은 기능.

## 열린 질문

없음. 다시 부르는 때는 사용자가 정했다(탭 복귀는 그대로, 앱 복귀·「공고」 다시 누름은 새로). 판정이 바뀌는 저장(프로필 저장 등)은 그 저장 화면에서 `noticeKeys.all`을 무효화한다.
