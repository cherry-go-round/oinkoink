# S15P31A303-704 — 하단 탭바를 Figma처럼 위가 둥근 바와 그림자로

## 티켓·완료 기준

- 티켓: [S15P31A303-704](https://ssafy.atlassian.net/browse/S15P31A303-704)
- 브랜치: `feat/S15P31A303-704-tab-bar-shape`
- 완료 기준:
  - [ ] 탭바 위 모서리 20, 그림자(0 -4 8, 남색 8%), 위 회색 선 제거
  - [ ] 높이·여백을 Figma(높이 74, 위 10·아래 24, 아이콘과 글자 사이 4)에 맞추고 아래 안전 영역을 반영한다
  - [ ] 탭바를 내용 위에 겹쳐 둥근 귀퉁이 뒤로 화면 내용이 보이게 한다
  - [ ] 다섯 탭 화면(홈·공고·일정·신청 관리·내 정보)의 스크롤 끝 내용이 탭바에 가리지 않는다
  - [ ] 웹 mock과 iOS에서 다섯 화면을 확인한다 → iOS 기기가 없어 **안드로이드 폰(로컬 APK)**으로 바꿔 확인한다(열린 질문 1)

## 왜 필요한가

- 지금 탭바는 위가 각지고 회색 선 1px이다. Figma `Bottom Navigation · 5탭`(`1659:623`)은 위 모서리 20의 흰 바와 위로 번지는 그림자다.
- 모서리만 둥글게 하면 탭바 뒤 바탕(화면 밖 빈 곳)이 귀퉁이로 보인다. 그래서 탭바를 화면 내용 위에 겹쳐 띄우고, 각 탭 화면의 아래 여백을 탭바 높이만큼 늘린다.
- 사용자 결정(11/12): 홈 공고 일정의 둥근 흰 판과 함께 써도 Figma대로 간다.

## 할 일 — 파일 단위

- `frontend/src/components/BottomNavigation.tsx`
  - 바: `position: 'absolute'`(아래·양옆 0), 위 모서리 20, 그림자 `0 -4 8 rgba(26,36,77,0.08)`(색 토큰으로), 위 회색 선 삭제.
  - 여백: 위 10, 좌우 8, 아래 `max(24, 아래 안전 영역)`. 칸은 아이콘 22 + 간격 4 + 글자(11, 줄 16), 칸 위 여백(지금 5)은 없앤다.
  - `useBottomNavigationInset()`을 같이 내보낸다: 탭 화면이 아래 여백에 더할 탭바 전체 높이(위 10 + 칸 42 + 아래 여백).
- `frontend/src/theme/spacing.ts`, `frontend/src/theme/colors.ts`
  - `bottomNavigationHeight` 78 → 74, 칸 높이 정리. 그림자 값은 `colors.ts`의 다른 그림자처럼 이름 붙여 둔다.
- 다섯 탭 화면: 스크롤 끝 여백에 `useBottomNavigationInset()`을 더한다.
  - `features/home/screens/HomeScreen.tsx`(흰 판 `surface`의 아래 여백)
  - `features/announcements/screens/AnnouncementListScreen.tsx`(`FlatList` `listBody`)
  - `features/schedule/screens/ScheduleScreen.tsx`(`scrollContent`)
  - `features/application/screens/ApplicationListScreen.tsx`(`scrollContent`, `Toast` `bottomOffset`도 탭바 위로)
  - `features/profile/screens/ProfileMenuScreen.tsx`(`content`)
  - 각 화면의 빈 화면·오류·로딩 상태도 가운데 맞춤이 탭바에 가리지 않는지 본다.
- 결과 문서: `docs/result/frontend/S15P31A303-704-tab-bar-shape.md`

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 웹 mock(`frontend-web-mock`, 8083) → 다섯 탭에서 탭바 모양(둥근 귀퉁이·그림자)과 맨 아래까지 스크롤했을 때 마지막 내용이 탭바 위에 보이는지
- 폰(갤럭시 S20+, 로컬 릴리스 APK) → 같은 확인 + 제스처 바 영역에서 아래 여백, 신청 관리 토스트 위치

## 하지 않을 것

- 탭 아이콘·글자 색(-702에서 맞춤).
- 탭 밖 화면(공고 상세 등)의 아래 버튼 줄.
- 탭바 숨김·스크롤 시 접기 같은 동작.

## 열린 질문

1. 티켓의 「iOS에서 확인」은 Windows라 iOS 기기·시뮬레이터가 없다. 안드로이드 폰과 웹 mock으로 바꿔도 될까요?
