# S15P31A303-709 — [FE][NTC] 최근 검색어를 한 줄씩 쌓이는 목록으로 바꾸기

## 1. 머리말

- 티켓: [S15P31A303-709](https://ssafy.atlassian.net/browse/S15P31A303-709)
- 브랜치: `feat/S15P31A303-709-recent-searches` (`origin/develop` 6180f55에서 분리)
- 계획서: [S15P31A303-709-recent-searches.md](../../plan/frontend/S15P31A303-709-recent-searches.md)
- 한 줄 요약: 공고 검색 입력 전 최근 검색어가 칩에서 한 줄씩 쌓이는 목록이 됐고, 뒤로 가기 아이콘을 Lucide Chevron Left로 바꿨어요(공고 목록 11/12 새 버전 6개 중 5번).

## 2. 구조

- `frontend/src/features/announcements/screens/NoticeSearchScreen.tsx`: `RecentSearches` 목록 모양, 뒤로 가기 아이콘
- `frontend/src/components/Icon.tsx`: `IconSize`에 18
- `frontend/src/theme/spacing.ts`: `recentSearchChipHeight` → `recentSearchRemoveWidth: 40`
- `frontend/assets/icons/recent-search-remove.svg`, `frontend/assets/icons/arrow-left.svg`: 쓰는 곳이 없어 삭제

## 3. 코드

- **줄.** 위아래 12 + 검색어 Body/16 Regular(줄 높이 25) = 49(열린 질문 1 추천안, Figma와 같음). 구분선·바탕 없음. 긴 검색어는 한 줄로 줄여요(…).
- **누르기.** 줄(검색어 자리)을 누르면 그 검색어로 검색하고, 오른쪽 X는 그 줄만 지워요. 웹에서 버튼 안에 버튼이 들어가지 않도록 둘을 형제 버튼으로 뒀어요. X는 Lucide X 18 `textMuted`(`#98A0AA`)이고, 누르는 자리는 40 × 줄 높이예요. 접근성 이름은 「○○ 지우기」.
- **머리 줄.** 「최근 검색어 · 전체 삭제」 그대로, 머리 줄 → 목록 간격 12 → 8(Figma).
- **개수 상한.** `recentSearches.ts`가 이미 10개·새 검색어 맨 위·같은 검색어는 위로 올려요(기존 테스트). 바꾸지 않았어요.
- **뒤로 가기.** `arrow-left.svg`(화살표) → 공용 `Icon` `chevron-left` 24. 머리 줄 높이는 그대로예요(열린 질문 2 추천안).

## 4. 검증 결과

| 명령·확인 방법                               | 결과                                                                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                          | 성공                                                                                                                                               |
| `npm run lint`                               | 성공(경고·오류 없음)                                                                                                                               |
| `npm run format:check`                       | 성공                                                                                                                                               |
| `npm test -- --ci`                           | 성공. 74개 묶음, 893개 테스트                                                                                                                      |
| 웹 mock(`frontend-web-mock`, 375×812) — 모양 | Figma와 같은 검색어 3개(행복주택·다산역·수원 매입임대). 줄 높이 49, 글자 16px Regular `#303844` x 20, X 18×18이 x 337·줄 위에서 16, 머리 줄→목록 8 |
| 웹 mock — 지우기                             | 「다산역」 X → 그 줄만 빠짐(저장값도 두 개)                                                                                                        |
| 웹 mock — 줄 누르기                          | 「수원 매입임대」 줄 → 검색창에 들어가 검색, 그 검색어가 맨 위로                                                                                   |
| 웹 mock — 상한·긴 검색어                     | 10개 상태에서 새 검색어 → 새 검색어가 맨 위, 가장 오래된 것이 빠져 10개. 긴 검색어는 한 줄 말줄임                                                  |
| 웹 mock — 뒤로 가기                          | Lucide `chevron-left.svg` 24×24                                                                                                                    |
| Figma 03-1(`2057:1790`) 대조                 | 줄 안 위치·크기는 같음. 목록 전체가 Figma보다 4px 아래 — 머리 줄 높이(웹 60, Figma 56) 차이(열린 질문 2, 그대로 둠)                                |

- 생략·실행 불가 항목과 이유
  - Figma와 웹 화면 나란히 캡처는 남기지 못했어요. Browser 창이 375 폭보다 좁아 화면 일부만 찍혀서, 화면 요소 좌표와 글꼴 값으로 비교했어요.
  - 「전체 삭제」는 코드를 바꾸지 않아 다시 보지 않았어요.
  - Android는 확인하지 않았어요. adb에 사용자 실제 폰이 연결돼 있어요(-711).
- 확인 뒤 mock의 최근 검색어 저장값을 원래대로 되돌렸어요.
- 최신 기준 브랜치 반영 여부: `origin/develop` 6180f55에서 분리했어요. 커밋 뒤 다시 확인해요.

## 5. 남은 것·위험

- 미충족 완료 기준: 「Figma 03-1과 웹 mock 나란히 캡처」는 위 이유로 좌표 비교로 남겼어요. 줄 높이는 티켓 48 대신 Figma와 같은 49예요.
- 남은 작업·위험
  - 검색 머리 줄 높이(웹 60, Figma 56)는 그대로예요. 맞추려면 검색 화면에서만 검색창을 48로 바꾸는 별도 작업이 필요해요
- 전달 상태: 커밋·push·MR 전이에요. 커밋 승인이 필요해요.
