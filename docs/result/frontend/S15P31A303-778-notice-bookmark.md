# S15P31A303-778 — 공고 목록 카드와 공고 상세에 스크랩 버튼 넣기

## 1. 머리말

- 티켓: [S15P31A303-778](https://ssafy.atlassian.net/browse/S15P31A303-778)
- 브랜치: `feat/S15P31A303-778-notice-bookmark`
- 계획서: [S15P31A303-778-notice-bookmark.md](../../plan/frontend/S15P31A303-778-notice-bookmark.md)
- 한 줄 요약
  - 공고 목록·검색 카드 오른쪽 아래와 공고 상세 상단(공유 옆)에 스크랩 버튼을 넣었다.
  - 저장·해제 API(BE -738)를 부르고, 목록·검색·상세가 같은 상태를 보인다.
  - 상단 바 공유 아이콘을 Lucide로 바꾸고 스크랩과 크기·색을 맞췄다(Figma 먼저).

## 2. 구조

| 경로                                                                                                               | 변경                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/src/components/ScrapButton.tsx`                                                                          | 새로 만듦. Figma `Scrap Button` 두 크기: card(40·아이콘 24·저장 안 함 `textMuted`), topBar(36·22·`textPrimary`). 저장함은 `textAccent` 채움     |
| `frontend/src/components/Icon.tsx` + `frontend/assets/icons/lucide/bookmark.svg`·`bookmark-filled.svg`·`share.svg` | Lucide `bookmark`·`share`(lucide-static 1.72.0), 채운 북마크                                                                                    |
| `frontend/assets/icons/share.svg`                                                                                  | 삭제(직접 그린 공유 아이콘, 쓰는 곳 없음)                                                                                                       |
| `frontend/src/theme/spacing.ts`                                                                                    | `sizes.scrapButton`(40)                                                                                                                         |
| `frontend/src/features/notice/api.ts`                                                                              | `saveNoticeBookmark`(PUT)·`removeNoticeBookmark`(DELETE)                                                                                        |
| `frontend/src/features/notice/bookmark.ts`                                                                         | 받아 둔 목록·검색(A11)·상세 요약(A14)의 `bookmarked`를 함께 바꿈                                                                                |
| `frontend/src/features/notice/hooks/useNoticeBookmark.ts`                                                          | 누르면 먼저 바꾸고 API, 실패하면 되돌리고 안내, 요청 중 잠금                                                                                    |
| `frontend/src/features/notice/components/NoticeCard.tsx`                                                           | 오른쪽 아래 스크랩 버튼, 카드 안쪽 오른쪽 8(Figma), 공급주체·접수일 줄은 버튼 자리를 비움                                                       |
| `frontend/src/features/notice/screens/NoticeListScreen.tsx`, `NoticeSearchScreen.tsx`                              | 카드에 스크랩을 넘기고 실패 토스트                                                                                                              |
| `frontend/src/features/notice/types.ts`, `queryKeys.ts`                                                            | `NoticeListItem.bookmarked`, 목록·검색 전체 키                                                                                                  |
| `frontend/src/features/noticeDetail/components/DetailTopBar.tsx`                                                   | 오른쪽 「공유 · 스크랩」(사이 4), Lucide 공유 22, 스크랩 topBar                                                                                 |
| `frontend/src/features/noticeDetail/screens/NoticeDetailScreen.tsx`, `hooks/useDetailToast.ts`, `types.ts`         | 같은 훅으로 저장·해제, 실패 토스트, A14 `bookmarked`                                                                                            |
| mock(`features/notice/mocks.ts`, `features/noticeDetail/mocks.ts`, `api/mocks/index.ts`)                           | 카드·요약 `bookmarked`, PUT·DELETE를 앱이 켜져 있는 동안 기억                                                                                   |
| 테스트                                                                                                             | `bookmark.test.ts`, `hooks/useNoticeBookmark.test.tsx`, `components/NoticeCard.test.tsx`, `kakaoFeedTemplate.test.ts`(요약 모양에 `bookmarked`) |

Figma(코드보다 먼저)

- Lucide `share` 컴포넌트(`Icon/Lucide/Share` `2299:4025`)를 추가했다. 직접 그린 공유(`393:249`) 213곳을 모두 바꿨다.
- `Scrap Button`에 `Size=Card / Top bar`를 더하고, 공고 상세 상단 바 207곳을 Top bar로 바꿨다.
- Card 변형 색은 변수(`color/text/muted`·`color/text/accent`)로 연결했다.

## 3. 코드

- **상태 맞추기**
  - 누르면 `setNoticeBookmarkInCache`가 받아 둔 데이터를 바꾼다.
    - 공고 목록(`['notices','list']` 아래 모든 조건)
    - 검색(`['notices','search']` 아래)
    - 그 공고 상세 요약(`noticeDetailKeys.summary`)
  - 목록에서 바꾸고 상세에 가도, 상세에서 바꾸고 목록에 돌아와도 같다. 쪽을 다시 부르지 않는다.
- **실패**
  - 이전 값으로 되돌리고 토스트를 띄운다.
    - 저장 실패: 「스크랩하지 못했어요. 다시 시도해 주세요」
    - 해제 실패: 「스크랩을 풀지 못했어요. 다시 시도해 주세요」
  - 목록·검색은 새 토스트를, 상세는 기존 상세 토스트(`setScrapMessage`)를 쓴다.
- **잠금**: 같은 공고의 요청이 끝나기 전에는 버튼을 다시 누를 수 없다(`isPending`).
- **카드**
  - 버튼은 카드 안 오른쪽 8·아래 16, 40×40이다.
  - 카드 안쪽을 Figma처럼 위·왼쪽·아래 16, 오른쪽 8로 바꿨다. 글은 오른쪽 8을 더 비워 시안처럼 16에서 끝난다.
  - 공급주체·접수일 줄은 오른쪽 44를 비워 버튼과 겹치지 않는다.
  - 버튼을 눌러도 카드 이동(상세)은 일어나지 않는다.
- **상단 바**
  - 공유와 스크랩이 같은 36·22·기본 글자색이다. 사이 4(아이콘 사이 18)다.
  - 카드는 연회색으로 둔다. 카드 안에서는 제목보다 흐린 보조 동작이라서다.
- **채운 아이콘**: 아이콘은 색을 입혀 그려서(`tintColor`) 선과 채움이 같은 남색이 된다. Figma `State=On`과 같다.

## 4. 검증 결과

| 명령·확인 방법                               | 결과                                                                                                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                               | 성공                                                                                                                          |
| `npm run format:check`                       | 성공                                                                                                                          |
| `npm run typecheck`                          | 성공                                                                                                                          |
| `npx jest`                                   | 성공. 98개 묶음, 1037개 통과                                                                                                  |
| 웹 mock(8085 임시 실행, 375×812) · 공고 목록 | 카드마다 오른쪽 아래 북마크(회색 선). 스크랩한 공고는 남색 채움. 버튼과 접수일 줄이 겹치지 않음. Figma 카드 `2047:545`와 대조 |
| 웹 mock · 공고 상세                          | 상단 오른쪽 Lucide 공유 · 스크랩이 같은 크기·색. 스크랩한 공고는 남색 채움                                                    |
| 웹 mock · 누르기(11/13)                      | 목록 카드 4번, 상세 상단 6번 눌러 켜짐·꺼짐이 번갈아 바뀜. 상세에서 바꾸면 뒤의 목록 카드도 같이 바뀜. 요청 중에는 잠김       |
| 콘솔                                         | 앱 오류 없음(개발 서버가 잠깐 꺼졌을 때의 아이콘 받기 실패만 있음, 아래 참고)                                                 |

- 「스크랩을 풀 수 없다」·「목록에 스크랩이 없다」 확인(11/13)
  - 코드 문제가 아니었다. 웹 mock 개발 서버가 잠깐 꺼진 사이 빈 북마크 아이콘(`bookmark.svg`) 받기가 7번 실패했다(`ERR_CONNECTION_REFUSED`).
  - 그동안 스크랩하지 않은 카드에는 아이콘이 비어 보이고, 스크랩을 풀어도 웹 이미지가 바뀌지 못해 채운 아이콘이 남았다.
  - 다시 불러온 뒤에는 목록·상세 모두 정상이다. 앱(안드로이드)은 아이콘을 앱 안에 넣어 가므로 이 일이 없다.
  - 폰의 개발 서버(8081, `C:\b686`)와 기본 체크아웃(8083)에는 -778 코드가 없어서 스크랩 버튼이 보이지 않는다.
- 생략·실행 불가 항목과 이유
  - 실패하면 되돌아가는 것은 단위 테스트로 확인했다(`useNoticeBookmark.test.tsx`, `bookmark.test.ts`). 버튼을 눌러도 카드 이동이 없는 것도 단위 테스트(`NoticeCard.test.tsx`)로 확인했다.
  - 실서버: 배포 뒤 저장·해제가 새로고침 뒤에도 유지되는지 본다.
  - 안드로이드 폰: 폰이 연결되어 있지 않다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`3ac81e6a`)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 실서버 확인
- 남은 작업·위험
  - 스크랩한 공고 목록 화면(`GET /api/me/notice-bookmarks`)은 없다. 모아 보려면 화면을 따로 만들어야 한다.
  - 홈 공고 카드에는 스크랩 버튼이 없다(시안 확인 필요).
  - Figma의 직접 그린 공유 컴포넌트(`393:249`)는 지우지 않고 「더 이상 쓰지 않음」으로 남겼다.
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 승인이 필요하다.
