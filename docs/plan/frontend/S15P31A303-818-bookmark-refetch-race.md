# S15P31A303-818 — 스크랩을 누를 때 진행 중인 목록 다시 받기가 표시를 덮지 않게 하기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-818
- 브랜치: `fix/S15P31A303-818-bookmark-refetch-race` (`origin/develop` deab81de에서 땄다)
- 완료 기준:
  - [ ] 누르기 전에 나간 목록 다시 받기가 늦게 와도 누른 스크랩 표시가 유지된다(테스트)
  - [ ] 요청이 끝나면(성공·실패) 목록·검색·스크랩 목록·상세 요약을 다시 받게 표시한다(테스트)
  - [ ] 기존 스크랩 테스트와 lint·typecheck·test가 통과한다

## 왜 필요한가

`useNoticeBookmark`(-778)는 누르면 받아 둔 응답의 `bookmarked`를 먼저 바꾸고 API를 부른다. 누르기 전에 나간 목록 다시 받기(화면 진입·복귀, staleTime 0)가 그 뒤에 도착하면 누르기 전 값으로 덮인다. 그러면 저장은 성공했는데도 토스트 없이 「스크랩 안 함」으로 보인다. TanStack Query의 낙관적 갱신 방식(바꾸기 전 `cancelQueries`, 끝난 뒤 `invalidateQueries`)을 따른다. 같은 저장소의 `useDocumentCheckSave`도 이 방식을 쓴다.

## 할 일 — 파일 단위

- `frontend/src/features/notice/hooks/useNoticeBookmark.ts`
  - 캐시를 바꾸기 전에 `await queryClient.cancelQueries`를 네 키에 부른다. 대상은 `noticeKeys.lists`·`noticeKeys.searches`·`noticeKeys.bookmarkLists`·`noticeDetailKeys.summaries`이다. 잠금(`setPending`)은 지금처럼 그보다 먼저 건다.
  - 상세 요약은 공고별 키가 아니라 요약 전체 키로 묶는다. 두 공고를 이어 누르면 마지막 요청이 끝날 때 한 번만 다시 받는데, 공고별 키로는 먼저 누른 공고의 요약이 빠지기 때문이다.
  - `finally`에서 잠금을 푼 뒤, 다른 스크랩 요청이 남아 있지 않을 때만(`pendingRef`가 빔) 네 키를 `invalidateQueries`한다. 다른 공고의 요청이 아직 진행 중일 때 다시 받으면, 그 공고의 바뀐 표시가 저장 전 서버 값으로 덮이기 때문이다. 마지막 요청이 끝날 때 한꺼번에 다시 받는다.
  - 실패 경로의 `bookmarkLists` 무효화는 위 `finally` 무효화에 합친다. 실패 시 되돌리기와 안내 문구는 그대로 둔다.
- `frontend/src/features/noticeDetail/queryKeys.ts`: 요약 전체 키 `summaries: ['noticeDetail', 'summary']`를 더한다. 기존 `summary(noticeId)`는 그대로 둔다.
- `frontend/src/features/notice/hooks/useNoticeBookmark.test.tsx`
  - 누르기 전에 시작한 목록 다시 받기가 늦게 끝나도 표시가 `true`로 남는지 본다. 지연 `queryFn`으로 `fetchQuery`/`refetchQueries`를 걸어 둔 뒤 누른다.
  - 성공·실패 뒤 네 키가 무효화(`isInvalidated`)되는지 본다.
  - 두 공고를 이어 누를 때 첫 요청이 끝나도 아직 무효화하지 않고, 둘 다 끝난 뒤 무효화하는지 본다.

## 검증 — 단계 → 확인 방법

- 고치기 전 화면 재현 → 배포 사이트(https://oinkoink.kr)에서 브라우저 안에서만 `GET /api/notices` 응답을 4초 늦추고, 포커스로 목록 다시 받기를 일으킨 1초 뒤 스크랩을 눌러 표시가 되돌아가는지 본다
- 고친 뒤 화면 → 로컬 웹은 CORS로 실 API를 못 부르므로, develop 배포 뒤 같은 방법으로 확인한다
- 새 테스트가 문제를 잡는지 → 고치기 전 훅으로 바꿔 돌려 새 테스트가 실패하는지 본다
- 훅 테스트 → `frontend`에서 `npx jest src/features/notice/hooks/useNoticeBookmark.test.tsx`
- 로컬 검사 4종 → `frontend`에서 `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`

## 하지 않을 것

- 요청 중 잠금 방식, 화면별 토스트, 요청 시간 제한 바꾸기(티켓 범위 밖)
- `useMutation`으로 옮기기, `setNoticeBookmarkInCache`·기존 쿼리 키 바꾸기
- 실기기 확인(배포 사이트 재현과 훅 테스트로 확인한다)

## 열린 질문

없음. 다시 받기는 TanStack 기본값(보고 있는 화면의 쿼리만 바로 다시 받음)을 쓴다.
