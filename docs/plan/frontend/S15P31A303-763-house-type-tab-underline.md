# S15P31A303-763 — 주택형 탭 밑줄을 넓히고 평면도 크게 보기 제목을 탭 이름으로 고정

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-763
- 브랜치: `fix/S15P31A303-763-house-type-tab-underline`
- 완료 기준:
  - [ ] 주택형 탭: 탭 = 글자 + 양쪽 8, 탭 사이 8, 줄 왼쪽 여백 12(첫 글자는 제목과 같은 20 선). 밑줄은 탭 폭 그대로
  - [ ] 평면도 크게 보기 제목은 사진을 넘겨도 「(탭 이름) 평면도」로 같고, 평 단위로 바꾸면 같이 바뀐다
  - [ ] lint·typecheck·test 통과, 웹 mock과 안드로이드 폰에서 확인

## 왜 필요한가

- 주택형 탭 밑줄이 「글자 폭 + 양쪽 2」라 「26A」처럼 짧은 이름에서 너무 짧다. 11/13 Figma 비교에서 A안(양쪽 8, 탭 사이 8)을 골랐고, 확정 시안(`2164:5189`)에 반영했다. 글자 사이 간격(24)은 그대로다.
- 평면도 크게 보기 제목이 사진마다 그 평면도의 원문 주택형(「21A/A-1 (주거약자)」·「21A/21A-1 (고령자-주거약자용)」)을 써서, 같은 탭인데 넘길 때마다 제목이 바뀐다. 탭은 이미 묶음 키로 같은 주택형으로 묶었으므로 제목도 탭 이름을 쓴다.

## 할 일 — 파일 단위

- `frontend/src/features/noticeDetail/components/housing/HouseTypeTabs.tsx`: `tab.paddingHorizontal` 2 → 8, `tabs.gap` 20 → 8, `tabs.paddingLeft` 20 → 12. 밑줄은 지금처럼 탭 레이아웃(x·width)을 따른다.
- `frontend/src/features/noticeDetail/components/housing/FloorPlanViewer.tsx`: `houseTypeLabel`(탭 이름 원문)을 받아 제목을 `getHouseTypeAreaLabel(houseTypeLabel, 단위, 전용면적) + ' 평면도'`로 만든다. 그 장에 주택형이 없으면(단지 평면도만 있는 탭) 지금처럼 「단지 평면도」.
- `frontend/src/features/noticeDetail/components/housing/FloorPlanSection.tsx`: `houseTypeLabel`을 받아 크게 보기로 넘긴다.
- `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx`: `FloorPlanSection`에 `selectedGroup.label`을 넘긴다.
- 테스트: 제목 규칙을 확인하는 단위 테스트(기존 `FloorPlanSection.test.tsx` 또는 제목 함수 테스트)를 더한다.

## 검증 — 단계 → 확인 방법

- `npm run lint`, `npm run typecheck`, `npm test`(frontend) → 통과
- 웹 mock(주택 상세, 주택형 여러 개) → 탭 밑줄이 글자보다 양쪽 8 길고 첫 글자가 제목과 같은 선. 평면도 크게 보기를 넘겨도 제목이 같고, 「평」으로 바꾸면 「8평A 평면도」처럼 바뀐다
- 안드로이드 폰(로컬 release APK) → 같은 내용 확인

## 하지 않을 것

- 평면도·임대 조건의 주택형 원문 표기 정리(AI·BE 공통 키 문제, -751에서 후속 논의)
- 평면도 상자(`FloorPlanSection`) 안 이름표·접근성 문구 변경
- 찜이 하나만 저장되는 문제·하트가 안 뜨는 문제(서버 쪽 확인 중, 별도)

## 열린 질문

- 없음
