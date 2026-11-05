# S15P31A303-327 — 공고 검색 화면

## 1. 머리말

- 티켓: [S15P31A303-327](https://ssafy.atlassian.net/browse/S15P31A303-327) (진행 중)
- 브랜치: `feat/S15P31A303-327-notice-search` (develop `36af8ae`에서 분리)
- 계획서: [S15P31A303-327 공고 검색 화면 계획](../../plan/frontend/S15P31A303-327-notice-search.md)
- 디자인: Figma 「06 최종 Wireframes」 › 공고 목록 모음 맨 아랫줄(공고 검색 · 입력 전·결과·결과 0건·조회 실패), 컴포넌트 `Search Field`
- 한 줄 요약: 공고 목록·홈 상단 돋보기로 여는 검색 화면을 만들었다. 키보드 「검색」을 누르면 접수 전·중·마감을 모두 찾아 상태 탭(건수 포함)으로 나눠 보이고, 최근 검색어를 기기에 저장한다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/app/announcements/search.tsx` | 새 라우트 `/announcements/search` |
| `frontend/src/app/_layout.tsx` | 로그인한 Stack에 검색 화면 등록 |
| `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx` | 상단 돋보기 → 검색 화면(TODO 자리) |
| `frontend/src/features/home/components/HomeTopBar.tsx` | 홈 상단 돋보기 → 검색 화면(TODO 자리, 구현 중 사용자 요청으로 추가) |
| `frontend/src/features/announcements/screens/NoticeSearchScreen.tsx` | 새 화면. 검색창, 최근 검색어, 상태 탭·결과·0건·실패 |
| `frontend/src/components/SearchField.tsx` | 새 공통 컴포넌트(Figma `Search Field`). 연회색 바탕·테두리 없음·48px |
| `frontend/src/features/announcements/api.ts` | `searchNotices`·`countSearchedNotices`: 접수 상태 + `q`만 보낸다(필터·지역 없음) |
| `frontend/src/features/announcements/queryKeys.ts` | `noticeKeys.search`·`searchCount`(`noticeKeys.all` 아래) |
| `frontend/src/features/announcements/hooks/useNoticeSearch.ts` | 새 훅. 탭 하나의 검색 결과(`useInfiniteQuery`)와 세 탭 건수(`useQueries`) |
| `frontend/src/features/announcements/hooks/useRecentSearches.ts` | 새 훅. 최근 검색어 읽기·추가·삭제·전체 삭제 |
| `frontend/src/features/announcements/recentSearches.ts`(+테스트) | 최근 검색어 순수 함수(공백 제거·중복은 맨 앞으로·최대 10개·깨진 값은 빈 목록) |
| `frontend/src/features/announcements/recentSearchStorage.ts`·`.web.ts` | 기기 저장(앱 SecureStore, 웹 localStorage). 관심 지역 저장과 같은 방식 |
| `frontend/src/features/announcements/noticeSearch.ts`(+테스트) | 처음 열 탭 고르기, 세 탭 모두 0건인지 |
| `frontend/src/features/announcements/keywordHighlight.ts`(+테스트) | 제목을 검색어와 일치하는 조각으로 나누기 |
| `frontend/src/features/announcements/components/AnnouncementCard.tsx` | 선택 속성 `highlightKeyword`(하늘색 바탕 강조)·`isBorderless`. 목록은 그대로 |
| `frontend/src/features/announcements/components/StatusTabs.tsx` | 선택 속성 `counts`(탭 이름 옆 건수). 목록은 그대로 |
| `frontend/src/features/announcements/api.search.test.ts` | 검색 쿼리(접수 상태·공백 뺀 `q`, 필터·지역 없음) 테스트 |
| `frontend/assets/icons/` | 새 SVG 4개(긴 화살표, 회색 돋보기, 회색 지우기, 최근 검색어 ×) |
| `frontend/src/theme/colors.ts`·`spacing.ts` | `iconInactive`(Figma `color/icon/inactive`), 검색창·칩 크기 |

## 3. 코드

- **검색 시점**: 키보드 「검색」(제출)을 누를 때만 부른다. 제출 전에는 검색어가 null이라 요청하지 않는다.
- **처음 열 탭**:
  - 접수 중을 먼저 연다.
  - 건수(A13)가 와서 접수 중이 0건이면 건수가 있는 첫 탭(접수 전 → 접수 마감)으로 바꾼다.
  - 사용자가 탭을 고르면 그 탭을 지킨다.
  - 탭을 state로 바꾸지 않고 건수에서 계산해서, 렌더 중 state 변경 없이 동작한다.
- **0건·실패**:
  - 세 탭이 모두 0건이면 탭 없이 「‘검색어’에 맞는 공고가 없어요.」를 보인다.
  - 받은 카드 없이 실패하면 공통 `ErrorState`를 보이고, 다시 시도는 건수와 목록을 함께 다시 부른다.
  - 다음 쪽 실패는 목록처럼 아래에 작게 띄운다.
- **최근 검색어**:
  - 편의 기능이라 읽기·저장 실패를 알리지 않는다.
  - 화면을 열 때 한 번 읽고, 읽는 동안 더한 검색어는 앞에 둔다.
- **강조**: 제목에서 검색어를 하늘색(`bgInfo`) 바탕·남색 글자로 바꾼다. Figma에서는 글자 배경을 줄 수 없어 화면에서만 보인다.
- **Android 입력창**: `TextInput`에 줄 높이를 주면 안내 문구 윗부분이 잘려서(실기기에서 발견), `InterestRegionSheet`·`AmountField`처럼 줄 높이를 뺐다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| `npm test` (`frontend/`) | 132개 통과(새 테스트 18개) |
| mock 웹 · 목록 돋보기 | 검색 화면이 열리고 입력창에 바로 포커스 |
| mock 웹 · 「행복주택」 검색 | 탭 「접수 전 2 · 접수 중 1 · 접수 마감 21」, 「1건의 검색 결과」, 연회색 바탕의 테두리 없는 카드, 제목의 검색어 강조 |
| mock 웹 · 접수 마감 탭 | 20건 뒤 끝까지 내리면 21번째가 붙음 |
| mock 웹 · 상세에 갔다 돌아옴 | 접수 마감 탭·스크롤 위치·받은 21건·검색어 그대로 |
| mock 웹 · 「하남」(접수 전·중 0건) | 접수 마감 탭이 바로 열림 |
| mock 웹 · 결과 없는 검색어 | 「‘없는공고’에 맞는 공고가 없어요.」와 안내 |
| mock 웹 · 최근 검색어 | 지우기(×) 뒤 최근 검색어 표시, 누르면 다시 검색, 하나 지우기·전체 삭제, 새로고침 뒤 유지(localStorage) |
| 에뮬레이터 실서버 · 「2026」 검색(요청 기록용 로컬 프록시) | A13 세 번(접수 전 0·중 1·마감 1)과 A11 `receiptStatus=OPEN&q=2026` 1건. 화면의 건수·카드가 응답과 같음 |
| 에뮬레이터 실서버 · 접수 마감 탭 | A11 `receiptStatus=CLOSED&q=2026` 1건([전북지역본부] 2026년 일반 매입임대), 화면과 같음 |
| 에뮬레이터 실서버 · 결과 없는 검색어(zzzq) | 세 탭 0건, 탭 없이 안내만 표시 |
| 에뮬레이터 실서버 · 최근 검색어 | 기기 저장(SecureStore) 칩 표시, 누르면 같은 요청으로 다시 검색 |
| 에뮬레이터 실서버 · 상세에 갔다 돌아옴 | 요청 없음, 검색어·탭·결과 그대로 |
| 에뮬레이터 실서버 · 홈 돋보기 | 같은 검색 화면이 열리고 기기에 저장한 최근 검색어가 보임 |
| 에뮬레이터 실서버 · 안내 문구 | 처음에 윗부분이 잘려 보여 고쳤고, 고친 뒤 가운데에 바르게 표시 |

- 확인용 설정
  - 로컬 `frontend/.env`(커밋 안 함)를 mock 확인 때 `EXPO_PUBLIC_USE_MOCK=true`로, 실서버 확인 때 `EXPO_PUBLIC_API_URL`을 프록시 주소로 잠시 바꿨다가 되돌렸다.
  - 실서버 확인은 로컬 기록용 프록시(응답의 건수·제목만 요약해 기록, 헤더는 기록하지 않음)와 `adb reverse`로 했고, 확인 뒤 모두 껐다.
  - 임시 실행 설정(`.claude/launch.json`, 커밋 안 함)도 지웠다.
- 에뮬레이터는 adb로 한글을 입력할 수 없어 실서버 검색어는 「2026」·「zzzq」로 했다. 한글 검색은 mock에서만 확인했다.
- 처음 검색할 때는 건수가 오기 전에 접수 중 목록을 먼저 부른다. 접수 중이 0건이면 다른 탭 목록을 한 번 더 부른다(요청 1회 더).
- 최신 기준 브랜치 반영 여부: develop `36af8ae`에서 분리. push 전에 최신 develop을 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준(-327 전체):
  - 판정 배지·결과 필터·판정 실패 안내: Figma 보류
  - 상세로 필터 컨텍스트 넘기기: A1에 받을 칸이 없음
  - 둘 다 이번 범위가 아니다. -327은 진행 중으로 둔다.
- 남은 작업·위험:
  - 화면 렌더 테스트 도구가 없어 화면 흐름은 자동 테스트가 없다(순수 함수와 API 쿼리만 단위 테스트).
  - 공통 코드 변경: `components/SearchField.tsx`(새 컴포넌트), `theme/colors.ts`·`spacing.ts`, `app/_layout.tsx`. FE 파트장 확인이 필요하다.
  - Figma `Search Field` 컴포넌트를 디자인 시스템에 새로 넣었다. 팀에 공유가 필요하다.
- 전달 상태: 미커밋·미push. 커밋 승인 대기.
