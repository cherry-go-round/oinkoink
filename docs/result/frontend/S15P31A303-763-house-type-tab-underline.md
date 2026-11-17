# S15P31A303-763 — 주택형 탭 밑줄을 넓히고 평면도 크게 보기 제목을 탭 이름으로 고정

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-763
- 브랜치: `fix/S15P31A303-763-house-type-tab-underline`
- 계획서: [S15P31A303-763-house-type-tab-underline.md](../../plan/frontend/S15P31A303-763-house-type-tab-underline.md)
- 한 줄 요약: 주택형 탭 밑줄을 글자보다 양쪽 8 길게 하고(Figma A안), 평면도 크게 보기 제목을 사진마다 바뀌지 않게 고른 탭 이름으로 고정했다.

## 2. 구조

- `frontend/src/features/noticeDetail/components/housing/HouseTypeTabs.tsx`: 탭 좌우 여백·탭 사이·줄 왼쪽 여백, 누른 탭으로 스크롤할 때 왼쪽 여유
- `frontend/src/features/noticeDetail/components/housing/FloorPlanViewer.tsx`: 제목 함수 `getFloorPlanViewerTitle`(내보냄)와 `houseTypeLabel` prop
- `frontend/src/features/noticeDetail/components/housing/FloorPlanSection.tsx`: `houseTypeLabel`을 받아 크게 보기로 넘김
- `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx`: 고른 탭 이름을 평면도 섹션에 넘김
- 테스트: `FloorPlanViewer.test.tsx`(새 파일, 제목 규칙), `FloorPlanSection.test.tsx`(새 prop 반영)
- Figma 06 주택 상세 확정 섹션(`2164:5189`): 주택형 탭 7곳에 A안 반영, 비교 보드 「비교 · 주택형 탭 밑줄 길이 (11/13) → A안 확정」(`2246:611`)

## 3. 코드

- **탭 밑줄(A안).** 밑줄은 원래 탭 레이아웃(x·width)을 따라가므로 탭 폭만 넓혔다. 탭 좌우 여백 2 → 8, 탭 사이 20 → 8로 바꿔 글자 사이 간격(24)은 그대로 두고 밑줄만 양쪽 6씩 길어진다. 줄 왼쪽 여백은 20 → 12로 줄여 첫 글자가 위 제목과 같은 20 선에 오고 밑줄만 8 앞으로 나온다. 누른 탭이 왼쪽에 가려질 때 스크롤하는 여유도 줄 왼쪽 여백과 같은 12로 맞췄다(첫 탭을 누르면 0까지 돌아간다).
- **평면도 크게 보기 제목.** 평면도는 탭과 같은 묶음 키(`getHouseTypeGroupKey`)로 골라 오지만 각 평면도의 `houseType`은 공고문 원문 표기라 「21A/A-1 (주거약자)」와 「21A/21A-1 (고령자-주거약자용)」처럼 서로 다를 수 있다. 제목이 이 원문을 쓰고 있어 넘길 때마다 바뀌었다. 이제 화면이 고른 탭 이름(`selectedGroup.label`, 원문 단위)을 넘기고, 제목은 이 이름을 지금 면적 단위로 바꿔 「26A 평면도」·「8평A 평면도」로 쓴다. 주택형이 없는 평면도(한 장에 모든 형)는 지금처럼 「단지 평면도」다. 탭 쪽 행에 주택형이 없으면(공통 행 탭) 이름을 넘기지 않는다. 각 장의 화면 낭독기 이름도 같은 제목을 쓴다.
- 원문 주택형 표기 자체(AI·BE에 공통 키가 없는 문제)는 고치지 않았다(-751 후속 논의).

## 4. 검증 결과

| 명령·확인 방법                                           | 결과                                                                                                                                                                                |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint` (frontend)                                | 통과(경고 없음)                                                                                                                                                                     |
| `npm run typecheck` (frontend)                           | 통과                                                                                                                                                                                |
| `npx jest` (frontend)                                    | 92개 묶음, 1000개 테스트 통과                                                                                                                                                       |
| 웹 mock(8086, 구리갈매역세권 A-1블록 주택 상세, 375×812) | 탭 x 12·글자 x 20(제목과 같은 선), 탭 폭 = 글자 + 16, 탭 사이 8, 밑줄 x 12·폭 48(46A 탭과 같음)                                                                                     |
| 평면도 크게 보기 제목                                    | `FloorPlanViewer.test.tsx`로 확인: 원문이 달라도 「21A 평면도」, 평이면 「8평A 평면도」, 주택형 없으면 「단지 평면도」. mock에는 이미지가 있는 평면도가 없어 화면으로는 보지 못했다 |
| 안드로이드 폰(로컬 release APK, 실서버)                  | 화성 동탄 행복주택 A82블록 주택 상세: 탭 16AS·16A·26AS·26A의 밑줄이 글자보다 양쪽으로 길고 첫 글자가 제목과 같은 선. 평면도 크게 보기 제목 「16AS 평면도」(탭 이름)                 |

- 생략·실행 불가 항목과 이유: 웹 mock에는 이미지가 있는 평면도가 없어 크게 보기를 열 수 없다. 폰에서 연 A82블록 16AS 탭은 평면도가 한 장이라, 원문 표기가 다른 평면도를 넘기는 경우는 단위 테스트로만 확인했다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop`(`a69a1d75`)로 rebase했다. -730에서 `announcementDetail` 폴더가 `noticeDetail`로 옮겨져 새 테스트 파일 위치만 충돌했고 새 경로에 두었다. rebase 뒤 lint·typecheck·테스트(92개 묶음, 1000개)를 다시 실행해 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험: 없음
- 전달 상태: 커밋 2개(브랜치 로컬), 미push·MR 없음
