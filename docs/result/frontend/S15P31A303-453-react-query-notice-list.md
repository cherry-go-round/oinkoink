# S15P31A303-453 — 공고 목록 요청을 react-query로 옮기기(3단계)

## 1. 머리말

- 티켓: [S15P31A303-453](https://ssafy.atlassian.net/browse/S15P31A303-453) (진행 중)
- 브랜치: `refactor/S15P31A303-453-react-query-notice-list` (develop `cfe616b`에서 분리, `6e8882b`로 rebase)
- 계획서: [S15P31A303-453 3단계 계획](../../plan/frontend/S15P31A303-453-react-query-notice-list.md)
- 한 줄 요약: 공고 목록 A11·필터 건수 A13·필터 선택지 A12를 react-query로 옮겼다. 목록은 다른 탭에서 돌아오면 그대로 두고, 앱 복귀와 하단 「공고」 다시 누름 때 새로 받는다. 다시 누르면 맨 위로 올라간다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcements/queryKeys.ts` | 새 파일. `noticeKeys`(all·list·count·filterOptions) |
| `frontend/src/features/announcements/noticePages.ts` | 새 파일. 다음 쪽 번호 `getNextNoticePage`, 쪽 이어 붙이기 `joinNoticePages` |
| `frontend/src/features/announcements/noticePages.test.ts` | 새 테스트. 다음 쪽 번호·이어 붙이기 |
| `frontend/src/features/announcements/hooks/useNoticeList.ts` | 직접 구현(116줄) → `useInfiniteQuery`. 돌려주는 값은 그대로(`items`·`response`·`isLoading`·`error`·`loadMore`·`reload`)에 `refresh`를 더함 |
| `frontend/src/features/announcements/hooks/useNoticeCount.ts` | `useQuery`. 받기 전·실패면 `data: null`(지금과 같음) |
| `frontend/src/features/announcements/hooks/useNoticeFilterOptions.ts` | `useQuery` |
| `frontend/src/app/(tabs)/_layout.tsx` | 직접 만든 하단 탭이 누를 때 `tabPress` 이벤트를 보냄(기본 탭 바와 같게). 탭이 파라미터를 가졌으면 그대로 넘겨 이동 |
| `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx` | 목록에 `useScrollToTop`, `tabPress`에서 보고 있는 탭이면 `refresh` |
| `frontend/src/stores/README.md` | react-query 적용 범위에 공고 목록, 화면별 다시 부르는 때 |

## 3. 코드

- **다시 부르는 때(사용자 확인)**
  - 다른 탭에서 돌아옴: 그대로. 하단 탭은 화면을 숨겨 둘 뿐이라 목록·스크롤이 남고, 목록에는 탭 복귀 재조회(`useRefetchOnFocus`)를 걸지 않았다.
  - 앱이 배경에서 돌아옴: 1단계의 `useAppStateFocus`가 react-query에 알려서, 떠 있는 목록이 받은 쪽을 그대로 다시 받는다(스크롤 유지).
  - 하단 「공고」 다시 누름: `useScrollToTop`이 맨 위로 올리고, `refresh`가 받은 쪽을 첫 쪽만 남긴 뒤 다시 받는다. 쪽 목록을 그냥 다시 부르면 받은 쪽을 전부 다시 받기 때문이다.
- **`tabPress`를 직접 보낸 이유**: 하단 탭이 `tabBar`로 직접 만든 컴포넌트라 누르면 주소 이동만 했다. React Navigation 기본 탭 바처럼 `navigation.emit({ type: 'tabPress', target, canPreventDefault: true })`를 보내야 `useScrollToTop`과 화면의 `tabPress` 듣기가 동작한다. 막지 않았으면(`defaultPrevented` 아님) 이동한다.
- **탭 파라미터 유지(rebase 뒤 추가)**: develop의 -332 홈 결함 수정(`6e8882b`)으로 공고 목록의 상태 탭이 주소 파라미터 `status`에 들어갔다. 탭 바가 주소(`/announcements`)로만 이동하면 파라미터가 빠져서, 접수 마감을 보다가 홈에 갔다 돌아오면 접수 중으로 바뀌었다. 탭 라우트에 파라미터가 있으면 `navigation.navigate(route.name, route.params)`로 그대로 넘기고, 없으면(처음 여는 탭) 지금처럼 주소로 이동한다.
- **보이는 상태를 그대로 맞춤**
  - `isLoading`은 첫 쪽이나 다음 쪽을 부르는 중일 때만 true다. 앱 복귀로 뒤에서 다시 받는 동안에는 목록을 그대로 보인다.
  - `error`는 다시 부르는 중이면 null(불러오는 중으로 보임)이다. 다음 쪽 실패는 받은 카드를 남기고 아래에 「다시 시도」가 나온다.
  - `reload`는 다음 쪽 실패면 그 쪽만, 아니면 처음부터 다시 부른다.
- **건수 `null` 유지**: 필터 시트가 `count !== null`로 「공고 n건 보기」를 그려서, react-query의 `undefined`를 그대로 넘기면 「공고 undefined건 보기」가 된다. 훅에서 `data ?? null`로 맞췄다.
- **렌더마다 바뀌지 않게**: 조건 객체는 렌더마다 새로 만들어져서, `refresh`는 키의 내용(`JSON.stringify`)과 켜짐 여부로만 바뀌게 했다. 그렇지 않으면 화면의 `tabPress` 듣기가 렌더마다 다시 걸린다.
- **관심 지역을 모를 때**: `enabled: false`로 부르지 않는다. 키는 있어야 해서 빈 조건을 넣는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npm run lint` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| `npm test` (`frontend/`) | 13개 묶음 107개 통과(새 테스트 2개) |
| mock 웹(임시 확인 코드로 쿼리 캐시 관찰) · 접수 마감 탭 | 첫 쪽 20건(전체 23), 끝까지 내리면 다음 쪽 3건이 붙음(20+3), 마지막 쪽 `hasNext: false` |
| mock 웹 · 홈에 갔다 공고로 돌아옴 | 스크롤 위치(1884)·받은 쪽(20+3) 그대로, 목록 요청 없음 |
| mock 웹 · 공고에서 「공고」 다시 누름 | 받은 쪽이 첫 쪽만 남고 다시 받음(20). 맨 위로 올라가는 것은 브라우저 창이 가려져 그리기 콜백이 멈춰 여기서는 확인하지 못함(아래 에뮬레이터에서 확인) |
| mock 웹 · 필터 시트 | 「공고 23건 보기」, 선택지 표시 |
| 에뮬레이터 실서버 · 요청 기록(로컬 기록용 프록시) | 공고 → 홈: 홈 요청 3개. 홈 → 공고(탭 복귀): 요청 없음. 공고에서 「공고」 다시 누름: `/notices` 1회. 앱을 배경에 뒀다 복귀: `/notices`와 홈 요청 3개 |
| 에뮬레이터 mock · 화면 | 접수 중 목록을 아래로 내린 뒤 「공고」 다시 누름 → 맨 위(필터 줄·「접수 중 공고 4건」)로 올라감. 내린 채 홈에 갔다 돌아오면 내린 위치 그대로 |
| 에뮬레이터 mock · rebase 뒤 탭 파라미터 | 접수 마감 탭을 내린 채 홈에 갔다 「공고」로 돌아옴 → 접수 마감 탭·내린 위치 그대로(수정 전에는 접수 중으로 바뀜). 홈의 「접수 전」 칸 누름 → 접수 전 탭(「접수 전 공고 3건」)이 열리고 하단 「공고」가 켜짐 |

- 확인용 설정: 로컬 `frontend/.env`(커밋 안 함)를 mock 확인 때 `EXPO_PUBLIC_USE_MOCK=true`로, 실서버 요청 기록 때 `EXPO_PUBLIC_API_URL`을 프록시 주소로 잠시 바꿨다가 백업으로 되돌렸다. 쿼리 캐시를 보려고 `queryClient`를 전역에 노출하는 한 줄을 잠시 넣었다가 지웠다(커밋에 없음). 프록시는 끄고 `adb reverse tcp:8787`도 풀었다. Metro는 캐시에 이전 주소가 남지 않게 `--clear`로 띄웠다.
- 앱 복귀 때는 숨겨진 탭의 쿼리도 다시 받는다(공고 탭에 있어도 홈 요청이 나감). 하단 탭이 화면을 숨겨 두기만 해서 react-query가 둘 다 켜진 쿼리로 본다. 명세의 「홈 진입·탭 복귀」와 어긋나지 않아 그대로 두었다.
- 최신 기준 브랜치 반영 여부: develop `6e8882b`(-332 홈 결함 수정 포함)로 rebase(충돌 없음). 위 검사·확인은 rebase 뒤 다시 했다. push 전에 최신 develop을 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(이번 3단계 범위). 티켓 기준 5 중 4단계(공고 상세·근거)와 `useKeyedRequest` 삭제가 남아 453은 진행 중으로 둔다.
- 남은 작업·위험:
  - 화면·훅 렌더 테스트 도구가 없어 쪽 넘김·탭 다시 누름은 자동 테스트가 없다(순수 함수만 단위 테스트).
  - 실서버에는 공고가 적어 쪽 넘김·맨 위로는 mock으로만 확인했다.
  - `tabPress`는 모든 탭에 보내지만 받아서 쓰는 곳은 공고 목록뿐이다. 홈·신청 관리의 「다시 누름」 동작은 정하지 않았다.
- 전달 상태: 커밋 2개(refactor·docs) 완료, 탭 파라미터 유지 수정은 커밋 승인 대기. 미push.
