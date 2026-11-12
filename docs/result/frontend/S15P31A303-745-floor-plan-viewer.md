# S15P31A303-745 — [FE][NTC] 주택 상세 평면도 크게 보기를 전체 화면으로 바꾸기

## 1. 머리말

- 티켓: [S15P31A303-745](https://ssafy.atlassian.net/browse/S15P31A303-745)
- 브랜치: `feat/S15P31A303-745-floor-plan-viewer`
- 계획서: [S15P31A303-745-floor-plan-viewer.md](../../plan/frontend/S15P31A303-745-floor-plan-viewer.md)
- 한 줄 요약: 평면도 크게 보기를 아래에서 올라오는 전체 화면으로 바꾸고, 넘기기·두 손가락 확대·두 번 탭·쓸어 닫기를 넣었다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/components/housing/FloorPlanViewer.tsx`(새 파일) | 전체 화면 크게 보기(머리 「26A 평면도 1 / 2」 + X, 연회색 몸통 가득 평면도). 넘기기·확대·쓸어 닫기 |
| `frontend/src/features/announcementDetail/floorPlanZoom.ts`(새 파일)·`floorPlanZoom.test.ts` | 배율(1~4배)·이동 범위·두 번 탭 배율·쓸어 닫기 판정 |
| `frontend/src/features/announcementDetail/components/housing/FloorPlanSection.tsx` | 안에 있던 페이드 `Modal`(「닫기」 글자·출처 줄) 삭제, 누른 장부터 `FloorPlanViewer`를 연다 |
| `frontend/src/features/announcementDetail/mocks.ts` | 다산역에 이미지 있는 26A 평면도 두 장(웹 mock 확인용), 받지 못한 평면도는 36A로 |
| `frontend/src/theme/spacing.ts` | `viewerCloseButton` 40 |

## 3. 코드

- **열기·닫기:** 투명 `Modal`(`animationType="none"`) 안에서 화면을 아래에서 0.25초 ease-out으로 올리고(④), 닫을 때 0.2초 내린다. X·뒤로 가기·쓸어 닫기가 같은 닫기를 쓴다.
- **넘기기:** 가로 페이지 `ScrollView`. 넘기면 제목(그 장의 주택형)과 장 수가 바뀐다. 확대 중에는 `scrollEnabled={false}`로 넘기기를 막는다.
- **확대:** `react-native-gesture-handler`의 Pinch·Pan·Tap(두 번)과 RN `Animated`(`SheetModal`과 같은 방식, `.runOnJS(true)`). 두 손가락 확대는 1~4배, 손을 떼면 범위 안으로 돌아가고 1배 아래면 원래 크기로. 확대 중에만 한 손가락 끌기로 옮기고, 그림 밖으로 나가지 않게 이동 범위를 막는다. 두 번 탭하면 2배와 원래 크기를 오간다. 다른 장으로 넘어가면 원래 크기.
- **쓸어 닫기(⑩):** 원래 크기일 때만, 한 손가락으로 세로 12px 넘게 끌면 화면이 따라 내려온다. 가로로 12px 넘게 밀면 넘기기에 맡긴다. 손을 떼면 화면 높이 25%를 넘었거나 빠르게 튕겼으면 닫고, 아니면 제자리로.
- **새 라이브러리 없음:** 이미 있는 제스처 라이브러리만 써서 -744 외에 새 빌드가 더 필요하지 않다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx tsc --noEmit` | 추적 중인 파일 오류 없음(로컬 오류는 추적하지 않는 중복 파일과 자동 생성 경로 타입 `/notifications`에서만) |
| `npx eslint --no-cache src/features/announcementDetail src/theme` | 성공 |
| `npx prettier --check src` | 성공 |
| `npx jest` | 88개 묶음, 966개 통과(확대·닫기 계산 4건 추가) |
| 웹 mock(375×812) 다산역 26A 평면도 상자 | 이미지와 「1 / 2」, 누르면 크게 보기가 열림 |
| 웹 mock 크게 보기 | 머리 「26A 평면도 1 / 2」 + X(제목 y 21, Figma와 같음), 연회색 몸통 가득 평면도(원본 비율). 다음 장으로 넘기면 「26A(청년) 평면도 2 / 2」. 두 번 탭하면 2배(이미지 폭 375 → 750) |

- 생략·실행 불가 항목과 이유:
  - 두 손가락 확대·확대 중 이동·쓸어 닫기·올라오는 움직임: 웹 mock에서는 두 손가락을 쓸 수 없고, 마우스 끌기 시험은 같은 미리보기 탭을 사용자도 누르고 있어 결과가 흔들려 기록하지 않았다. 안드로이드 폰(-744 새 빌드)에서 확인해야 한다.
  - 넘기기는 데스크톱 웹에서 마우스로 가로 스크롤이 안 돼 스크롤 위치를 바꿔 장 수가 바뀌는 것만 확인했다.
  - 실서버: 배포 뒤.
- 최신 기준 브랜치 반영 여부: -744 머지 뒤 `origin/develop`(f5d97896)으로 rebase했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「안드로이드 폰에서 확인」(두 손가락 확대·쓸어 닫기 포함). -744의 새 빌드로 확인한다.
- 남은 작업·위험: 크게 보기 제목의 평 단위(8평A)는 -748.
- 전달 상태: 커밋·push·MR 전. 커밋 허락이 필요하다.
