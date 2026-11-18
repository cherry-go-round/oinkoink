# S15P31A303-818 — 스크랩을 누를 때 진행 중인 목록 다시 받기가 표시를 덮지 않게 하기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-818
- 브랜치: `fix/S15P31A303-818-bookmark-refetch-race` (`origin/develop` deab81de에서 땄다)
- 계획서: [S15P31A303-818-bookmark-refetch-race.md](../../plan/frontend/S15P31A303-818-bookmark-refetch-race.md)
- 한 줄 요약: 스크랩을 누르면 진행 중인 목록·검색·스크랩 목록·상세 요약 다시 받기를 먼저 멈추고, 마지막 스크랩 요청이 끝나면 그 넷을 다시 받게 했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/notice/hooks/useNoticeBookmark.ts` | 스크랩 표시가 든 네 키(`BOOKMARK_QUERY_KEYS`)를 바꾸기 전에 `cancelQueries`, 남은 요청이 없을 때 `invalidateQueries` |
| `frontend/src/features/noticeDetail/queryKeys.ts` | 상세 요약 전체 키 `summaries` 추가 |
| `frontend/src/features/notice/hooks/useNoticeBookmark.test.tsx` | 늦게 온 다시 받기, 성공·실패 뒤 다시 받기 표시, 두 공고 이어 누르기 테스트 4개 |

## 3. 코드

- **재현.** 배포 사이트(https://oinkoink.kr, 공고 탭 「접수 중」)에서 브라우저 안에서만 `GET /api/notices` 응답을 4초 늦추고, 포커스 신호로 목록 다시 받기를 일으켰다. 1초 뒤 첫 카드를 스크랩하자 PUT은 200으로 끝나 아이콘이 채워졌다가, 4.4초에 늦게 온 목록 응답이 덮어 토스트 없이 빈 아이콘으로 돌아갔다. 지연을 끄고 다시 받자 채워진 아이콘이 나와 서버에는 저장돼 있었다. 확인용 스크랩은 바로 풀었다.
  - 탭을 오가는 것만으로는 목록을 다시 받지 않았다(탭 화면이 떠 있음). 다시 받기는 포커스(화면 복귀) 때 일어난다.
  - 서버가 목록 응답을 만들기 전에 스크랩이 저장되면 늦게 온 응답도 새 상태라 덮이지 않는다. 문제는 응답이 이미 만들어진 뒤 도착이 늦을 때 생긴다.
- **멈추고 다시 받기.** TanStack Query의 낙관적 갱신 방식이고, 같은 저장소의 `useDocumentCheckSave`와 같다. 멈춘 다시 받기는 요청이 끝난 뒤 다시 받기로 채운다. 실패 때 스크랩 목록만 다시 받던 처리는 이 다시 받기에 합쳤다.
- **마지막 요청이 끝날 때만 다시 받기.** 공고 A·B를 이어 누를 때 A가 끝나자마자 다시 받으면, 아직 저장 중인 B의 표시가 저장 전 서버 값으로 덮인다. `pendingRef`가 빌 때만 다시 받는다.
- **요약 전체 키.** 위처럼 한 번만 다시 받으므로, 공고별 `summary(noticeId)`로는 먼저 누른 공고의 요약이 빠진다. 그래서 `summaries` 전체 키를 더해 멈추기·다시 받기에 쓴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 배포 사이트 재현(위 3절) | 고치기 전 문제 확인 |
| `npx jest src/features/notice/hooks/useNoticeBookmark.test.tsx` | 7개 통과 |
| 같은 테스트를 고치기 전 훅으로 실행 | 새 테스트 4개 실패, 기존 3개 통과(새 테스트가 문제를 잡음) |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 113개 묶음 1276개 통과 |

- 생략·실행 불가 항목과 이유
  - 고친 뒤 화면 확인: 로컬 웹은 CORS로 실 API를 부르지 못하고 목 응답은 지연을 걸 수 없어, develop 배포 뒤 같은 방법으로 확인해야 한다
  - 로컬 `node_modules`에 `@testing-library/react-native`가 없어 `npm ci`로 lockfile대로 다시 설치한 뒤 실행했다(파일 변경 없음)
- 최신 기준 브랜치 반영 여부: `origin/develop` deab81de 위에서 작업했고, 검사 뒤에도 그대로다

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험
  - 고친 뒤 배포 사이트 화면 확인(배포 뒤)
  - 스크랩을 누를 때마다, 마지막 요청이 끝나면 보고 있는 목록을 받아 둔 쪽 수만큼 다시 받는다
