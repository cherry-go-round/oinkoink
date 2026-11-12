# S15P31A303-616 — 공고 상세 공고 정보 탭을 누르면 다른 위치로 이동하는 문제 수정

## 1. 머리말

- 티켓: [S15P31A303-616](https://ssafy.atlassian.net/browse/S15P31A303-616)
- 브랜치: `fix/S15P31A303-616-section-tab-scroll`
- 계획서: [S15P31A303-616-section-tab-scroll.md](../../plan/frontend/S15P31A303-616-section-tab-scroll.md)
- 한 줄 요약: 영역 시작 위치를 `onLayout`의 `y` 대신 영역 높이의 누적으로 계산해, 앞 영역 길이가 바뀐 뒤에도 탭이 해당 영역으로 이동한다.

## 2. 구조

- `frontend/src/features/announcementDetail/sectionScroll.ts`: `SectionHeights` 타입과 `getSectionTops(heights, firstTop, gap)` 추가.
- `frontend/src/features/announcementDetail/sectionScroll.test.ts`: `getSectionTops` 테스트 3건 추가.
- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 영역 높이를 저장하고 시작 위치를 계산. 영역 간격 상수를 스타일과 함께 쓴다.

## 3. 코드

**원인.** 각 영역 `View`의 `onLayout`에서 `y`를 저장했다. react-native-web의 `onLayout`은 `ResizeObserver`로 구현돼 요소 크기가 바뀔 때만 불린다. 앞 영역이 늦게 로드되거나 신청 유형 변경으로 길이가 바뀌면 뒤 영역은 위치만 밀리고 크기는 그대로라 `y`가 다시 오지 않는다. 그래서 저장된 위치가 실제와 어긋났다.

- QA 공고 17(제주 원문 복제): 앞 영역이 나중에 길어져 옛 값이 작음 → 「전체 일정」 근처에서 멈춤.
- mock 재현: 「기타 유형」으로 바꿔 앞 영역이 짧아짐 → 공고 정보 제목(2584)을 지나 맨 아래(2881)로 이동.

**수정.** 높이는 크기 변화라 웹과 앱 모두 다시 잰다. 그래서 `handleSectionLayout`은 `height`만 저장하고, 시작 위치는 렌더할 때마다 `getSectionTops`로 계산한다.

- 첫 영역 시작 = `tabBody` 위 여백(`TAB_BODY_PADDING_TOP` = 24)
- 다음 영역 시작 = 앞 영역 시작 + 앞 영역 높이 + 구분선 간격(`SECTION_GAP` = 8 + 32×2)
- 앞 영역 높이를 아직 재지 못한 영역은 위치에서 뺀다. 탭을 눌러도 이동하지 않는 기존 처리(`top === undefined`)를 그대로 쓴다.
- 간격 상수는 `sectionDivider`·`tabBody` 스타일에도 써서 계산과 화면이 따로 바뀌지 않게 했다.

탭 이동(누른 탭 유지, 관성 멈춤 후 이동)과 보이는 영역 계산(`findVisibleSection`)은 바꾸지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx jest src/features/announcementDetail` | 성공. 5 suites, 134 tests |
| `npx jest` (frontend 전체) | 성공. 46 suites, 615 tests |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공(경고·오류 없음) |
| `npx prettier --check` (변경 파일 3개) | 성공 |
| 웹 mock(800×600), 첫 진입 후 「공고 정보」 | 제목이 고정 탭·유형 바 아래(바 끝 150px, 제목 171px)에 옴 |
| 웹 mock, 「기타 유형」으로 바꾼 뒤 「공고 정보」 | 제목 166px. 수정 전 같은 조건에서는 맨 아래로 지나침 |
| 웹 mock, 유형 변경 뒤 「일정·서류」「주택」 | 각 영역 제목(전체 일정, 내가 신청할 수 있는 주택)이 탭 아래에 옴 |
| 웹 mock, 휠 스크롤 | 공고 정보 제목이 기준선 전이면 「일정·서류」 선택 표시 유지 |

- 생략·실행 불가 항목과 이유:
  - 실서버 QA 공고 17: 이번 확인에서는 접속하지 않았다. 미확인.
  - 안드로이드·iOS 실기기: 실행하지 않았다. 미확인. 앱의 `onLayout`은 높이 변화에도 불리므로 같은 계산을 쓴다.
- 최신 기준 브랜치 반영 여부: 작업 시작 기준은 `origin/develop` 75c2e321. 이후 develop에 -615(BE·문서) 머지가 들어왔다. 커밋 뒤 `origin/develop` 61eec0d6으로 rebase했다. 들어온 변경은 BE·문서뿐이고 frontend는 바뀌지 않아 검사는 다시 돌리지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다만 웹 mock에서만 확인했다. 실서버 QA 공고와 실기기는 미확인이다.
- 남은 작업·위험: 영역 사이에 구분선 말고 다른 요소가 들어오면 `SECTION_GAP` 계산도 함께 고쳐야 한다(같은 상수를 스타일에서 쓰고 있다).
- 전달 상태: 커밋 2개, push 후 MR 생성은 사용자가 한다. 머지 전.
