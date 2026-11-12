# S15P31A303-704 — 하단 탭바를 Figma처럼 위가 둥근 바와 그림자로

## 1. 머리말

- 티켓: [S15P31A303-704](https://ssafy.atlassian.net/browse/S15P31A303-704)
- 브랜치: `feat/S15P31A303-704-tab-bar-shape`
- 계획서: [S15P31A303-704-tab-bar-shape.md](../../plan/frontend/S15P31A303-704-tab-bar-shape.md)
- 한 줄 요약: 하단 탭바를 위 모서리 20·위로 번지는 그림자의 흰 바로 바꾸고 화면 내용 위에 겹쳐 띄웠다. 다섯 탭 화면은 스크롤 끝을 탭바 높이만큼 띄웠다.

## 2. 구조

| 경로                                                                     | 변경                                                                                                                 |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `frontend/src/components/BottomNavigation.tsx`                           | 겹쳐 띄우기(`position: absolute`), 위 모서리 20, 그림자, 위 선 삭제, 여백 Figma값. `useBottomNavigationInset()` 추가 |
| `frontend/src/theme/colors.ts`                                           | `bottomNavigationShadow`                                                                                             |
| `frontend/src/theme/spacing.ts`                                          | `bottomNavigationHeight`(78) 삭제, 위·아래 여백과 칸 높이(42)                                                        |
| `frontend/src/features/home/screens/HomeScreen.tsx`                      | 흰 판 아래 여백 + 탭바 높이                                                                                          |
| `frontend/src/features/announcements/screens/AnnouncementListScreen.tsx` | 목록 아래 여백 + 탭바 높이                                                                                           |
| `frontend/src/features/schedule/screens/ScheduleScreen.tsx`              | 스크롤 아래 여백 + 탭바 높이                                                                                         |
| `frontend/src/features/application/screens/ApplicationListScreen.tsx`    | 스크롤 아래 여백·토스트 위치 + 탭바 높이                                                                             |
| `frontend/src/features/profile/screens/ProfileMenuScreen.tsx`            | 스크롤 아래 여백 + 탭바 높이                                                                                         |

## 3. 코드

- **모양**: Figma `Bottom Navigation · 5탭`(`1659:623`) 값 그대로. 위 10·좌우 8, 칸은 아이콘 22 + 간격 4 + 글자(11, 줄 16). 아래는 Figma 24와 아래 안전 영역(제스처 바) 중 큰 값.
- **높이**: 아래 안전 영역이 없을 때 10 + 42 + 24 = 76이다. Figma 프레임은 74로 고정돼 칸(42)이 2만큼 눌려 그려진 것이라, 패딩·칸 값을 따르고 76으로 뒀다.
- **겹쳐 띄우기**: React Navigation 탭 내비게이터의 직접 만든 탭바를 `position: absolute`로 바꿨다. 둥근 귀퉁이 뒤로 화면 내용(홈의 흰 판, 공고 목록 등)이 보인다.
- **탭 화면 여백**: 탭바 전체 높이를 `useBottomNavigationInset()` 하나로 계산해 다섯 화면의 스크롤 끝 여백에 더했다. 높이 계산이 탭바와 한곳에 있어 값이 바뀌어도 화면이 같이 맞는다. 신청 관리의 토스트도 탭바 위로 올렸다.
- 시트·모달(관심 지역, 상태 확인 등)은 탭바 위에 그대로 덮인다.

## 4. 검증 결과

| 명령·확인 방법                           | 결과                                                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                      | 성공                                                                                                                             |
| `npm run lint`                           | 성공                                                                                                                             |
| `npm run format:check`                   | 성공                                                                                                                             |
| `npm test`                               | 성공. 880개 통과                                                                                                                 |
| 폰(갤럭시 S20+, 로컬 릴리스 APK, 실서버) | 탭바 위 둥근 모서리·그림자, 귀퉁이 뒤로 내용이 보임. 다섯 탭을 맨 아래까지 내렸을 때 마지막 내용이 탭바 위에서 끝남              |
| 웹 mock(375×812)                         | 탭바 계산 스타일: `position: absolute`, 모서리 20px, 그림자 `rgba(26,36,77,0.08) 0 -4px 8px`, 위 선 0, 높이 76, 화면 바닥에 붙음 |

- 생략·실행 불가 항목과 이유
  - iOS: Windows라 기기·시뮬레이터가 없어 안드로이드 폰과 웹 mock으로 바꿔 확인했다(계획서 열린 질문 1).
  - 신청 관리 토스트는 화면에 띄워 보지 못했다(값만 탭바 높이를 더함).
- 최신 기준 브랜치 반영 여부: `origin/develop`(`b7628479`)에서 분리했다.

## 5. 남은 것·위험

- 미충족 완료 기준: iOS 확인(안드로이드·웹으로 대체).
- 남은 작업·위험
  - 탭 화면에 새로 스크롤 화면을 넣을 때는 `useBottomNavigationInset()`을 더해야 마지막 내용이 가리지 않는다.
  - 빈 화면·오류처럼 가운데 맞춤 화면은 가운데가 탭바만큼 살짝 아래로 보일 수 있다(내용이 가리지는 않음).
- 전달 상태: 미커밋. 커밋·push·MR은 각각 승인이 필요하다.
