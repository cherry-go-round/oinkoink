# S15P31A303-778 — 공고 목록 카드와 공고 상세에 스크랩 버튼 넣기

## 티켓·완료 기준

- 티켓: [S15P31A303-778](https://ssafy.atlassian.net/browse/S15P31A303-778)
- 브랜치: `feat/S15P31A303-778-notice-bookmark`
- 시안: Figma 04 공고 목록 「NTC-01·02 공고 목록·필터 · 확정 (11/12 새 버전)」(`2055:494`)
  - 카드 `2047:545`
  - 공고 상세 상단 바: 「↳ 05-1 내 분석」 확정 `Top App Bar`(`760:1117`). 오른쪽 「공유」 다음에 `Scrap Button`(사이 4)
  - Components `Scrap Button`(`359:121`, State=Off·On)
- API: 공고 북마크(BE -738, 완료)
  - `PUT /api/me/notices/{noticeId}/bookmark`
  - `DELETE /api/me/notices/{noticeId}/bookmark`
  - A11 카드·A14 공고 요약의 `bookmarked`
- 완료 기준(사용자 요청으로 공고 상세 상단을 더함):
  - [ ] 공고 카드 오른쪽 아래, 공고 상세 상단 오른쪽(공유 옆)에 스크랩 버튼(누르는 영역 40, Lucide 북마크 아이콘 24)
    - 저장 안 함: 회색 선
    - 저장함: 남색 채움
  - [ ] 누르면 바로 바뀌고 저장·해제 API를 부른다. 실패하면 되돌리고 안내한다
  - [ ] 공고 목록·검색·상세 어디서 바꿔도 다른 화면에 같은 상태(목록·상세 캐시 함께 갱신)
  - [ ] Jira 제목·완료 기준에 공고 상세를 더한다
  - [ ] mock 응답·단위 테스트, 웹 mock·실서버 확인

## 왜 필요한가

- 공고 카드 시안에는 스크랩 버튼이 있지만, 코드는 「BE API가 생기기 전」이라 그리지 않았다(`NoticeCard` 주석).
- BE -738로 저장·해제 API와 카드의 `bookmarked`가 생겼다.

## 할 일 — 파일 단위

- `frontend/assets/icons/lucide/bookmark.svg`, `bookmark-filled.svg` + `frontend/src/components/Icon.tsx`
  - Lucide `bookmark`(lucide-static 1.72.0, 다른 아이콘과 같은 `stroke="#000000"` 형식)를 더한다.
  - 채운 모양은 같은 경로에 `fill`을 더한 파일이다. 아이콘은 색을 입혀 그리므로, 선과 채움이 같은 색이 된다.
- `frontend/src/features/notice/types.ts`: `NoticeListItem.bookmarked: boolean`
- `frontend/src/features/notice/api.ts`: `saveNoticeBookmark(noticeId)`(PUT), `removeNoticeBookmark(noticeId)`(DELETE)
- `frontend/src/components/ScrapButton.tsx`(새로 만듦)
  - Figma `Scrap Button` 한 개를 공고 카드와 상세 상단 바가 같이 쓴다.
  - 누르는 영역 40, 아이콘 24, 저장 안 함 `textMuted` 선, 저장함 `textAccent` 채움
  - 읽어 주는 이름: 「스크랩」, 상태 `selected`
- `frontend/src/features/notice/hooks/useNoticeBookmark.ts`(새로 만듦)
  - 누르면 그 공고의 `bookmarked`를 먼저 바꾼다.
    - 저장된 목록·검색 쪽(`noticeKeys.all` 아래 A11 응답)
    - 공고 상세 요약(`noticeDetailKeys.summary`, A14)
  - 그다음 API를 부른다. 실패하면 이전 값으로 되돌리고 실패 안내를 넘긴다.
  - 같은 카드를 빠르게 여러 번 누르면 마지막 상태만 남게, 요청 중에는 다시 누를 수 없게 한다.
- `frontend/src/features/notice/components/NoticeCard.tsx`
  - 오른쪽 아래에 스크랩 버튼을 둔다. Figma처럼 카드 오른쪽 안쪽 8·아래 16, 40×40이다.
  - 아이콘 24는 `textMuted`(#98A0AA) 선과 `textAccent` 채움이다.
  - 버튼을 누르면 카드 이동(상세)은 일어나지 않는다.
  - 공급주체·접수일 줄은 버튼과 겹치지 않게 오른쪽을 비운다(Figma 259/303).
  - 읽어 주는 이름: 「스크랩」 / 「스크랩 해제」, 상태 `selected`
  - 「스크랩은 BE API가 생기기 전이라…」 주석을 고친다.
- `frontend/src/features/notice/screens/NoticeListScreen.tsx`, `NoticeSearchScreen.tsx`
  - 카드에 스크랩 동작을 넘기고, 실패 안내를 토스트(`Toast`)로 띄운다.
- 공고 상세(`frontend/src/features/noticeDetail/`)
  - `types.ts`: A14 공고 요약에 `bookmarked: boolean`
  - `components/DetailTopBar.tsx`: 오른쪽을 「공유 · 스크랩」 묶음으로(사이 4)
    - 요약을 받기 전에는 둘 다 그리지 않는다(지금 공유와 같음).
  - `screens/NoticeDetailScreen.tsx`: 같은 훅으로 저장·해제, 실패는 기존 토스트로 알린다
  - mock 공고 요약에 `bookmarked`
- `frontend/src/features/notice/mocks.ts` + `frontend/src/api/mocks/index.ts`
  - mock 카드에 `bookmarked`(일부 `true`)를 둔다.
  - `PUT`·`DELETE /me/notices/:noticeId/bookmark` mock은 앱이 켜져 있는 동안 기억한다.
- 테스트
  - `NoticeCard` 버튼 상태·누르기, 카드 이동이 안 일어남
  - `useNoticeBookmark` 캐시 갱신·실패 되돌리기
- 결과 문서: `docs/result/frontend/S15P31A303-778-notice-bookmark.md`

## 검증 — 단계 → 확인 방법

- 로컬 검사(frontend): `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`
- 웹 mock(8085 임시, 375×812)
  - 공고 목록 카드를 Figma 카드와 대조한다.
  - 스크랩 누르기 → 남색 채움, 다시 누르기 → 회색 선
  - 상세 갔다 와도 유지되는지, 검색 화면도 같은지 본다.
- 실서버(배포 뒤): 저장·해제가 새로고침 뒤에도 유지되는지 본다.

## 하지 않을 것

- 스크랩한 공고 목록 화면(`GET /api/me/notice-bookmarks`)과 「스크랩만 보기」(API 문서상 넣지 않음)
- 홈 공고 카드
- 저장했을 때 토스트·진동(시안에 없음). 아이콘이 바뀌는 것만으로 알린다

## 결정

1. **상단 바 공유·스크랩 맞추기(11/13 사용자 요청, Figma 먼저 고침)**
   - 처음 시안은 카드용 `Scrap Button`(40, 아이콘 24, 연회색)을 상단 바에 그대로 두었다. 그래서 공유(36, 아이콘 22, 기본 글자색)와 크기·색이 달랐다.
   - 공유 아이콘은 Lucide가 아니라 직접 그린 컴포넌트(`.Building Blocks/Icon/Share`)였다.
   - 바꾼 것
     - Figma에 Lucide `share`(`Icon/Lucide/Share` `2299:4025`)를 추가하고, 직접 그린 공유 213곳을 모두 바꿨다.
     - `Scrap Button`에 `Size=Card / Top bar`를 더했다.
       - Top bar: 누르는 영역 36, 아이콘 22, 저장 안 함 `color/text/primary`, 저장함 남색 채움
       - 상단 바 207곳을 Top bar로 바꿨다.
       - Card는 그대로다. 카드 안의 보조 동작이라 연회색으로 흐리게 둔다.
     - 코드: `ScrapButton`에 `size="topBar"`, 공유는 `Icon name="share"`(lucide-static 1.72.0)이다. 쓰지 않게 된 `assets/icons/share.svg`는 지운다.

## 열린 질문

- 없음
