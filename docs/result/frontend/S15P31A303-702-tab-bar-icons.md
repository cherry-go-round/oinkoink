# S15P31A303-702 — [FE][COM] 하단 탭바 아이콘을 Figma 꽉 찬 아이콘으로 맞추기

## 1. 머리말

- 티켓: [S15P31A303-702](https://ssafy.atlassian.net/browse/S15P31A303-702)
- 브랜치: `refactor/S15P31A303-702-tab-bar-icons`
- 계획서: [S15P31A303-702-tab-bar-icons.md](../../plan/frontend/S15P31A303-702-tab-bar-icons.md)
- 한 줄 요약: 하단 탭 아이콘 다섯 개를 Figma의 꽉 찬 아이콘(22px)으로 바꾸고, 신청 관리·내 정보도 선택하면 남색이 되게 했다.

## 2. 구조

- `frontend/assets/icons/tab-{home,announcement,schedule,application,profile}.svg`: 기본(연회색 `#C3C8D0`) 꽉 찬 아이콘.
- `frontend/assets/icons/tab-{home,announcement,schedule}-active.svg`: 선택(남색 `#19244D`) 아이콘으로 교체.
- `frontend/assets/icons/tab-application-active.svg`·`tab-profile-active.svg`(새 파일): 지금까지 없던 선택 아이콘.
- `frontend/src/components/BottomNavigation.tsx`: 신청 관리·내 정보도 선택·기본 두 벌을 쓴다. 「아직 받지 않은 활성 아이콘」 주석을 Figma 출처 주석으로 바꿨다.
- `frontend/src/theme/spacing.ts`: `tabIcon` 21 → 22.

## 3. 코드

- **아이콘 원본:** 홈·신청 관리·내 정보는 Figma `Bottom Navigation · 5탭`(`1659:623`)에서 내보낸 SVG의 경로를 그대로 썼다(내보내기에 붙는 `preserveAspectRatio`·`style`·그룹 이름만 뺐다). 공고(점 4×4 + 막대 12×4 세 줄)와 일정(달력)은 Figma가 사각형 조합이라 같은 좌표·모서리로 SVG를 썼다.
- **회색(11/12 결정):** 아이콘은 Figma 값 `#C3C8D0`를 SVG에 넣고, 라벨은 `colors.textMuted`(`#98A0AA`, Figma `#99A1AB`와 RGB 1 차이)를 그대로 둔다. 색 토큰은 새로 만들지 않았다.
- 라벨 글자·여백·탭바 높이는 바꾸지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run lint` (`frontend/`) | 성공(경고 0) |
| `npx tsc --noEmit` (`frontend/`) | 추적 중인 파일 오류 없음(오류는 추적하지 않는 `* 2.ts`·`* 3.ts`·`components 3/` 중복 파일에서만) |
| `npm test` (`frontend/`) | 72개 스위트, 876개 테스트 통과 |
| 웹 mock(375×812) 탭 5개 | 내 정보·신청 관리·일정·공고를 차례로 누르면 그 탭만 남색 채움 + 굵은 남색 라벨, 나머지는 연회색 채움. 홈은 지난 일정 확인 시트에 가려 화면으로는 못 보고, 그려진 아이콘이 `tab-home-active.svg`임을 확인. 다섯 아이콘 모두 22×22 |

- 생략·실행 불가 항목과 이유:
  - iOS·Android는 확인하지 않았다(웹 mock만).
- 최신 기준 브랜치 반영 여부: `origin/develop`(76066556)에서 땄고 그 뒤 앞선 커밋이 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험: 탭바 모양(Figma는 위가 둥근 바 + 그림자, 코드는 위 테두리)은 S15P31A303-704에서 한다(11/12 결정). 공용 컴포넌트라 코드 오너 승인이 필요하다.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
