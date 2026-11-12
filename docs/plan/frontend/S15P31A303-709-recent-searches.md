# S15P31A303-709 — [FE][NTC] 최근 검색어를 한 줄씩 쌓이는 목록으로 바꾸기

## 티켓·완료 기준

- 티켓: [S15P31A303-709](https://ssafy.atlassian.net/browse/S15P31A303-709)
- 브랜치: `feat/S15P31A303-709-recent-searches` (`origin/develop` 6180f55에서 분리, 707 머지 포함)
- 완료 기준:
  - [ ] 줄 높이 48(위아래 12), 검색어 Body/16 Regular, 오른쪽 Lucide X 18 회색(`#98A0AA`). 줄을 누르면 그 검색어로 검색, X는 그 줄만 삭제
  - [ ] 「최근 검색어 · 전체 삭제」 머리 줄 유지
  - [ ] 보여주는 개수 상한(제안 10개, 새 검색어가 맨 위)
  - [ ] 검색 뒤로 가기 아이콘이 Lucide Chevron Left인지 확인
  - [ ] Figma 03-1 입력 전과 웹 mock 나란히 캡처

크기: 작음. 검색 화면 한 파일 + 아이콘 크기 하나. 공고 목록 11/12 새 버전 6개 중 5번.

## 왜 필요한가

- 지금 최근 검색어는 연회색 칩이 옆으로 이어지는 모양인데, 11/12 시안(`2057:1790`)은 한 줄에 하나씩 쌓이는 목록이다. 뒤로 가기 아이콘도 지금은 화살표(`arrow-left.svg`)라 시안의 Lucide Chevron Left와 다르다.

## Figma 값(읽어 둔 것, `2057:1790`)

- 본문 위 여백 16, 옆 20. 머리 줄 「최근 검색어」 Body/14 Bold / 「전체 삭제」 Caption/12 Regular `#8B929D`(지금과 같음). 머리 줄 → 목록 8
- 줄: 위아래 12, 검색어 Body/16 Regular(줄 높이 25) `#303844`, 오른쪽 끝 Lucide X 18(선 `#98A0AA`, 두께 2), 양끝 정렬·세로 가운데, 구분선·바탕 없음. 줄 높이는 12 + 25 + 12 = 49
- 뒤로 가기: Lucide Chevron Left 24, 선 `#303844` 두께 2

## 할 일 — 파일 단위

- `frontend/src/features/announcements/screens/NoticeSearchScreen.tsx`
  - `RecentSearches`: 칩 줄 → 세로 목록. 줄 전체가 「그 검색어로 검색」 버튼, 오른쪽 X는 따로 「그 줄 지우기」 버튼(접근성 이름 「○○ 지우기」, 누르는 자리 40×48로 넓힘). 긴 검색어는 한 줄로 줄임(…)
  - 머리 줄 → 목록 간격 12 → 8
  - 뒤로 가기: `arrow-left.svg` → `<Icon name="chevron-left" size={24} />`
- `frontend/src/components/Icon.tsx`: `IconSize`에 18 추가(최근 검색어 지우기)
- `frontend/src/theme/spacing.ts`: 쓰지 않게 되는 `recentSearchChipHeight` 삭제, 필요하면 지우기 버튼 폭 값 추가
- `frontend/assets/icons/recent-search-remove.svg`, `frontend/assets/icons/arrow-left.svg`: 다른 곳에서 쓰지 않아 삭제
- 개수 상한: `recentSearches.ts`가 이미 10개·새 검색어 맨 위·같은 검색어는 위로 올림(테스트 있음). 바꾸지 않는다

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test -- --ci`
- 웹 mock(`frontend-web-mock`, 375×812) → 검색어 몇 개를 넣고 줄 모양·높이(49)·X 크기·색, 줄 누르면 검색, X는 그 줄만 삭제, 「전체 삭제」, 11개째 넣으면 가장 오래된 것이 빠지는지, 뒤로 가기 아이콘
- Figma 03-1 입력 전과 웹 mock 캡처를 나란히 사용자에게 전달(Browser 창이 좁으면 좌표 비교로 대신하고 적는다)
- Android는 실제 폰이 연결돼 있어 하지 않는다(-711)

## 하지 않을 것

- 검색 머리 줄 높이(열린 질문 2)
- 최근 검색어 저장 방식·상한 바꾸기(이미 10개)

## 열린 질문

1. **줄 높이 48 vs 49.** 티켓은 48(위아래 12)이지만 Body/16의 줄 높이가 25라 Figma 줄도 49예요. Figma와 같은 49(위아래 12 + 글자 25)로 두는 안을 추천해요.
2. **검색 머리 줄 높이.** Figma 머리 줄은 56(위아래 10, 검색창 48, 뒤로 가기 24×36)인데 지금은 60(위아래 8, 검색창 44, 뒤로 가기 36×36)이라, 본문이 Figma보다 아래에서 시작해요(707의 「검색 0건 9px 차이」도 같은 이유). 검색창(`SearchField`)은 관심 지역 시트·통근지 추가 시트도 같이 써서 높이 44가 다른 화면 기준이에요. 이번에는 아이콘만 바꾸고 머리 줄 높이는 그대로 두는 안을 추천해요. 맞추려면 검색 화면에서만 검색창 높이를 48로 바꾸는 방법이 있어요.
