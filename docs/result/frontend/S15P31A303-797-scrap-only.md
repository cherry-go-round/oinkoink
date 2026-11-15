# S15P31A303-797 — [FE][NTC] 공고 목록에서 스크랩한 공고만 보기

## 1. 머리말

- 티켓: [S15P31A303-797](https://ssafy.atlassian.net/browse/S15P31A303-797)
- 브랜치: `feat/S15P31A303-797-scrap-only`
- 계획서: [S15P31A303-797-scrap-only.md](../../plan/frontend/S15P31A303-797-scrap-only.md)
- 한 줄 요약: 공고 목록 개수 줄에 「스크랩만 보기」 스위치를 두고, 켜면 목록을 스크랩 목록 API로 갈아 끼운다. 상태 탭·필터는 그대로 듣는다(BE 선행 필요).

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `features/notice/api.ts` | `listBookmarkedNotices` — A11용 `buildNoticeQuery`를 그대로 쓰고 주소만 `/me/notice-bookmarks` |
| `features/notice/queryKeys.ts` | `bookmarkLists`·`bookmarkList(statusTab, filters)` |
| `features/notice/hooks/useNoticeList.ts` | `source`(`all`·`bookmarked`) 하나로 키와 호출만 가른다 |
| `features/notice/components/ScrapOnlyToggle.tsx` (새 파일) | 글자 + 36×20 스위치 |
| `features/notice/labels.ts` | 스위치·개수 줄 문구, 빈 화면을 고르는 `getNoticeEmptyCopy`. `SORT_LABELS` 삭제 |
| `features/notice/bookmark.ts` | `removeNoticeFromPages` — 스크랩을 풀면 스크랩 목록 쪽에서 카드를 빼고 개수도 줄인다 |
| `features/notice/hooks/useNoticeBookmark.ts` | 해제 실패 시 스크랩 목록만 다시 받는다 |
| `features/notice/hooks/useNoticeCount.ts`·`components/FilterSheet.tsx`·`components/FilterGroupSheet.tsx` | 스크랩만 보기 중에는 건수를 세지 않는다 |
| `features/notice/types.ts`·`mocks.ts`·`api/mocks/index.ts` | `bookmarkTotalCount`(선택 필드)와 스크랩 목록 목업 |
| `features/notice/screens/NoticeListScreen.tsx` | 스위치 자리·목록 소스·개수 머리말·빈 화면 |
| `docs/api/notice-analysis-api.md` | 「공고 북마크」 절에 조건 쿼리와 `bookmarkTotalCount` |

커밋 여섯 개(계획서·명세 포함)다.

| 커밋 | 내용 |
| --- | --- |
| `432aaef6` | 계획서 |
| `91d23ba3` | 스크랩한 공고만 부르는 API와 목업 |
| `a5e74009` | 개수 줄에 스크랩만 보기 스위치 |
| `18898d37` | 빈 화면과 스크랩 해제 시 바로 빼기 |
| `022311df` | 전체 스크랩 수로 빈 화면 가르고 필터 시트 건수 끄기 |
| `d05f6f65` | 명세 |

## 3. 코드

### 목록 하나에 소스만 갈아 끼운다

스크랩 목록은 A11과 **같은 카드·페이지 응답**이라 타입을 그대로 쓴다. 그래서 훅을 새로 만들지 않고 `useNoticeList`에 `source`만 더해 키와 호출 함수를 갈랐다. 기존 호출부는 기본값 `'all'`이라 한 글자도 바뀌지 않았다.

### 정렬 안내는 글자였다

계획을 세울 때는 토글이 정렬 버튼을 밀어낸다고 봤는데, 코드를 보니 `SORT_LABELS`는 누를 수 없는 `<Text>`였다. 그 자리를 스위치가 차지해도 없어지는 기능이 없고 「접수 시작 임박순」이라는 안내 한 줄만 사라진다. 확정 시안도 꺼짐·켜짐 모두 그 글자가 없어서 아예 뺐고, 쓰는 곳이 없어진 `SORT_LABELS`도 지웠다. 정렬 순서 자체는 서버가 탭별로 정하는 그대로다.

### 탭·필터를 잠그지 않는다 (11/15 설계 변경)

처음에는 스크랩 목록 API가 `page`·`size`만 받아 켜진 동안 상태 탭·필터를 흐리게 막는 안이었다. 11/15에 **BE가 A11과 같은 조건을 받도록 넓히기로** 하고 잠금을 버렸다. FE는 조건을 그대로 실어 보낸다. 서버가 아직 조건을 안 받으면 거르지 않은 스크랩 목록이 올 뿐 화면은 그대로 그린다.

### 스크랩을 풀면 카드를 바로 뺀다

스크랩 목록에 스크랩 아닌 공고가 남아 있는 쪽이 더 어색해서, 메일 보관·북마크 해제처럼 바로 뺀다. 되돌리기는 두지 않았다 — 공용 `Toast`가 글자만 띄우고 버튼이 없어서, 붙이려면 공용 부품을 고쳐야 한다. 해제가 실패하면 뺀 카드를 되살릴 수 없으므로 스크랩 목록만 다시 받아 맞춘다.

### 빈 화면은 전체 스크랩 수로 가른다

「스크랩이 아예 없다」와 「이 조건에만 없다」는 지금 쪽의 `totalCount`만으로 구분할 수 없다. 문구를 어떻게 써도 한쪽에서 거짓이 되어, 응답에 조건과 무관한 `bookmarkTotalCount`를 받기로 했다. 0이면 설계 5-4의 두 줄 안내, 0이 아니면 「조건에 맞는 스크랩 공고가 없어요.」다. 그 칸이 아직 안 오면 상세 필터 유무로 어림잡는다. 분기는 `getNoticeEmptyCopy`로 묶어 네 갈래 모두 테스트했다.

### 필터 시트 건수를 끈다

스크랩만 보기를 켠 채 필터 시트를 열면 버튼이 「공고 3건 보기」로 **전체 공고 기준** 숫자를 보였다. A13은 스크랩을 모른다. 켜진 동안에는 세지 않고, 이미 있던 「공고 보기」 문구로 떨어지게 했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` | 성공(경고 없음) |
| `npm run format:check` | 성공 |
| `npm run typecheck` | 성공 |
| `npm test -- --ci` | 성공, 103 스위트 1137건(새로 13건) |
| 웹 목 — 스위치 켜고 끄기 | 꺼짐 「접수 중 공고 4건」 → 켜짐 「스크랩한 공고 0건」, 스위치·글자가 남색으로 바뀜 |
| 웹 목 — 탭을 바꿔도 조건이 듣는지 | 켠 채로 접수 전 탭에서 「스크랩한 공고 1건」, 스크랩한 공고만 나옴 |
| 웹 목 — 스크랩 해제 | 카드가 바로 빠지고 1건 → 0건, 「아직 스크랩한 공고가 없어요」 두 줄 |
| 웹 목 — 빈 화면 가르기 | 스크랩 1건(접수 전)을 둔 채 접수 중 탭에서 「조건에 맞는 스크랩 공고가 없어요.」 |
| 웹 목 — 필터 시트 | 켠 상태에서 버튼이 「공고 보기」(건수 없음) |
| 브라우저 콘솔 | 앱 오류 없음 |

- 생략·실행 불가 항목과 이유:
  - **실서버 확인**: 하지 않았다. BE가 조건 쿼리와 `bookmarkTotalCount`를 아직 안 내려 목업으로만 확인했다.
  - **쪽 넘김(21건 이상)**: 목업 스크랩이 적어 두 쪽째를 만들지 못했다. 쪽 넘김은 A11과 같은 `useNoticeList`를 그대로 쓴다.
  - **실기기·시뮬레이터**: 하지 않았다. 스위치 애니메이션은 웹에서만 봤다.
  - `npx expo export --platform android`: push 직전에 돌린다(아직 안 돌림).
- 최신 기준 브랜치 반영 여부: 아직 rebase하지 않았다. 브랜치를 딴 뒤 `origin/develop`이 더 움직였다. push 전에 `git fetch origin` · `git rebase origin/develop` 뒤 다섯 검사를 다시 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없다. 다만 **「켜진 동안에도 상태 탭·필터가 그대로 듣는다」는 BE 작업이 들어가야 실제로 충족된다.** FE는 조건을 보내고 있다.
- 남은 작업·위험:
  - **BE 선행**: `GET /me/notice-bookmarks`가 A11과 같은 조건 쿼리를 받고 `bookmarkTotalCount`를 내려야 한다. 명세는 이 브랜치에 적어 뒀고(`d05f6f65`), 백엔드측에 따로 요청했다. 들어가기 전까지는 필터가 무시되고 빈 화면 문구를 어림잡는다. 화면이 깨지지는 않는다.
  - 되돌리기 토스트가 없어 스크랩을 잘못 풀면 그 공고를 다시 찾아야 한다. 공용 `Toast`에 버튼을 더하면 붙일 수 있다.
  - 검사를 돌리려고 worktree에 본 체크아웃의 `node_modules`를 심볼릭 링크로 걸어 뒀다. 심링크라 `.gitignore`에 안 걸려 `git status`에 미추적으로 뜬다. 커밋에는 넣지 않았고 티켓이 끝나면 지운다.
- 전달 상태: 커밋 여섯 개를 `feat/S15P31A303-797-scrap-only`에 올렸고 **push·MR 전**이다. push와 MR은 따로 허락을 받는다.
