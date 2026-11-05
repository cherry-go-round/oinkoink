# S15P31A303-327 — 공고 검색 화면

## 티켓·완료 기준

- 티켓: [S15P31A303-327](https://ssafy.atlassian.net/browse/S15P31A303-327) (진행 중)
- 브랜치: `feat/S15P31A303-327-notice-search`
- 디자인: Figma 「06 최종 Wireframes」 › 공고 목록 모음 맨 아랫줄
  - [공고 검색 · 입력 전](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=1284-5210)
  - 결과·결과 0건·조회 실패
  - 컴포넌트 [Search Field](https://www.figma.com/design/h5Kfz3c9Fo5ddn5BrFaOmN/?node-id=1291-78)
- 이번 작업의 완료 기준(티켓 기준 2의 「검색」 부분):
  - [ ] 목록·홈 상단 돋보기를 누르면 검색 화면이 열리고 키보드가 바로 올라온다.
  - [ ] 키보드의 「검색」을 누르면 A11 `q`로 찾는다. 결과는 접수 상태 탭으로 나눠 보이고, 탭마다 건수(A13)가 붙는다. 20건씩 이어 붙인다.
  - [ ] 검색 결과가 서버 응답과 같다(실서버 요청 기록으로 확인).
  - [ ] 세 탭 모두 0건이면 「‘검색어’에 맞는 공고가 없어요.」, 요청이 실패하면 공통 오류와 다시 시도를 보인다.
  - [ ] 최근 검색어를 기기에 저장한다. 누르면 다시 찾고, 하나씩 지우거나 전체 삭제할 수 있다.
  - [ ] 카드를 누르면 공고 상세로 간다. 상세에서 돌아오면 결과·탭·스크롤이 그대로다.

## 정한 것(사용자 확인)

- 시안 B(목록 그대로)를 쓰고, 검색창은 참고 화면 느낌으로 한다: 연회색 바탕, 테두리 없음, 48px.
- 추천 검색어는 넣지 않는다.
- 검색 범위: 접수 전·접수 중·접수 마감 모두. 필터·관심 지역은 적용하지 않는다.
- 검색 시점: 키보드 「검색」(제출)을 누를 때. 글자를 칠 때마다 부르지 않는다.
- 하단 탭 없이 공고 상세처럼 탭 밖 화면으로 연다.
- 결과 영역은 연회색 바탕 위에 테두리 없는 흰 카드로 둔다. 공고 목록 카드는 바꾸지 않는다.

## 할 일 — 파일 단위

- `frontend/src/app/announcements/search.tsx`(새 파일): 검색 화면 라우트(`/announcements/search`). 정적 경로라 `[id]`보다 먼저 잡힌다.
- `frontend/src/app/_layout.tsx`: 로그인한 Stack에 `announcements/search` 화면을 등록한다.
- `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx`: 상단 돋보기를 눌러 검색 화면으로 간다(TODO 자리).
- `frontend/src/features/home/components/HomeTopBar.tsx`: 홈 상단 돋보기도 같은 검색 화면으로 간다(TODO 자리, 구현 중 사용자 요청으로 추가).
- `frontend/src/features/announcements/screens/NoticeSearchScreen.tsx`(새 파일): 검색 화면
  - 상단: 뒤로 가기(←)와 `SearchField`(자동 포커스, `returnKeyType="search"`).
  - 제출 전: 최근 검색어(칩 + ×, 전체 삭제). 없으면 비워 둔다.
  - 제출 뒤:
    - 상태 탭(건수 포함). 처음에는 접수 중 탭이고, 접수 중이 0건이면 건수가 있는 첫 탭(접수 전 → 접수 마감)을 연다.
    - 「n건의 검색 결과」와 카드 목록(20건씩).
  - 0건·실패: `EmptyState`(빈 결과)와 `ErrorState`(실패). 세 탭이 모두 0건이면 탭 없이 안내만 보인다.
  - 지우기(×)를 누르면 검색어를 비우고 제출 전 화면으로 돌아간다.
- `frontend/src/components/SearchField.tsx`(새 파일): Figma `Search Field`
  - 연회색 바탕(`bgSubtle`), 높이 48, radius 12, 16px 글자
  - 돋보기 아이콘, 지우기 버튼
  - 안내 문구 색은 회색(`textMuted`)
- `frontend/src/features/announcements/api.ts`:
  - `listNotices`·`countNotices`가 검색어(`q`)를 받게 한다(빈 값이면 보내지 않는다).
  - 검색은 필터 없이(`EMPTY_FILTERS`) 부른다.
- `frontend/src/features/announcements/queryKeys.ts`: `noticeKeys.search(statusTab, keyword)`, `noticeKeys.searchCount(statusTab, keyword)`.
  - `noticeKeys.all` 아래라 판정이 바뀌는 저장 뒤 함께 무효화된다.
- `frontend/src/features/announcements/hooks/useNoticeSearch.ts`(새 파일): 탭 하나의 검색 결과(`useInfiniteQuery`, `useNoticeList`와 같은 모양).
  - 검색어가 비면 부르지 않는다.
- 같은 파일의 `useNoticeSearchCounts`: 세 탭의 건수(`useQueries`로 A13 세 번).
- `frontend/src/features/announcements/recentSearches.ts`(새 파일): 최근 검색어 순수 함수.
  - 추가: 앞뒤 공백 제거, 중복은 맨 앞으로, 최대 10개
  - 하나 지우기, 저장값 읽기(깨진 값은 빈 목록)
- `frontend/src/features/announcements/recentSearches.test.ts`(새 파일): 위 함수 테스트.
- `frontend/src/features/announcements/recentSearchStorage.ts`·`.web.ts`(새 파일): 기기 저장.
  - 관심 지역 저장(`hooks/interestRegionStorage`)과 같은 방식이다(앱 SecureStore, 웹 localStorage).
- `frontend/src/features/announcements/hooks/useRecentSearches.ts`(새 파일): 최근 검색어 읽기·추가·삭제.
- `frontend/src/features/announcements/components/StatusTabs.tsx`: 탭 이름 옆에 건수를 붙이는 선택 속성(`counts`)을 더한다. 목록 화면은 지금처럼 건수 없이 쓴다.
- `frontend/src/features/announcements/components/AnnouncementCard.tsx`: 선택 속성 두 개를 더한다. 목록 화면은 지금처럼 쓴다.
  - `highlightKeyword`: 제목에서 검색어를 하늘색(`bgInfo`) 바탕·남색 글자로 강조
  - `isBorderless`: 테두리 없는 흰 카드
- `frontend/assets/icons/`(새 SVG 4개): 긴 화살표(←), 회색 돋보기, 회색 지우기, 최근 검색어 삭제(×). 지금 아이콘은 남색·진회색이라 검색창 색과 다르다.
- `frontend/src/theme/colors.ts`: Figma `color/icon/inactive`(#8B929D)가 앱에 없으면 `iconInactive`로 더한다.
- mock(`api/mocks`, `announcements/mocks.ts`): 이미 `q`로 거른다. 건수(A13)도 `q`를 반영하는지 확인하고, 빠졌으면 같은 거르기를 쓴다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`가 통과한다.
- mock 웹 또는 에뮬레이터 mock(`EXPO_PUBLIC_USE_MOCK=true` 임시)
  - 돋보기 → 검색 화면, 키보드가 올라온다. 제출하면 탭 건수와 카드가 나오고 제목의 검색어가 강조된다.
  - 탭을 바꾸면 그 탭 결과가 나온다. 0건 검색어는 안내가 뜬다.
  - 최근 검색어가 쌓이고, 누르기·지우기·전체 삭제가 된다. 앱을 다시 켜도 남는다.
  - 상세에 갔다 돌아오면 결과·탭·스크롤이 그대로다.
- 에뮬레이터 실서버(요청 기록용 로컬 프록시) → 화면 결과가 A11 응답(`q`·`receiptStatus`)과 같고, 탭 건수가 A13 응답과 같다.

## 하지 않을 것

- 추천·연관·인기 검색어, 자동완성(API 없음).
- 검색 결과에 필터·관심 지역 적용.
- 공고 목록 카드·화면 디자인 변경.
- -327의 남은 기준: 판정 배지·결과 필터(Figma 보류), 상세로 필터 넘기기(A1 칸 없음).

## 열린 질문

없음. 위 「정한 것」은 Figma 시안에서 사용자가 정했다.
