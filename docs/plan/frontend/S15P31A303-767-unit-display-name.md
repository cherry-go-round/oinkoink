# S15P31A303-767 — 코드뿐인 단지명을 기관 단지명으로 보이기

## 티켓·완료 기준

- 티켓: [S15P31A303-767](https://ssafy.atlassian.net/browse/S15P31A303-767)
- 브랜치: `fix/S15P31A303-767-unit-display-name`
- 완료 기준:
  - [ ] 이름이 코드뿐이고 이어지는 기관 단지가 있으면 주택 탭 카드·주택 상세·찜 카드에 기관 단지명이 보인다
  - [ ] 코드뿐인 이름의 찜에도 월드컵 카드 평면도가 나온다(시험으로 재현)
  - [ ] FE 검사 통과

## 왜 필요한가

화면의 단지명은 추출이 정한 모집단위 이름(`recruitment_unit.name`)이다. 공고문 공급 표가 단지를 코드로만 적으면 그 코드가 이름이 된다(개발 DB 과천지식정보타운 공고 「B04-1」, 기관 단지명 「과천지식정보타운 S12블록 행복주택」). 재추출로 이름을 바꾸면 모집단위 키(`natural_key` = `이름|시군구`)가 바뀌어 이미 해 둔 찜·저장한 주택이 이어지지 않으므로, 데이터는 두고 FE에서 보이는 이름만 바꾼다.

평면도: 주택 탭·주택 상세는 이름으로 못 고르면 A28 단지명으로 한 번 더 고른다(`listUnitPlansWithComplex`). 월드컵 카드(`findCardFloorPlan`)에는 이 대체 경로가 없어, 코드뿐인 이름(한글 지명이 없음)이면 평면도에 단지 이름이 있는 공고에서 카드 평면도가 빠진다.

## 할 일 — 파일 단위

- `frontend/src/features/noticeDetail/complexMap.ts`: `getUnitDisplayName(unitName, complexName)` 추가. 이름의 지명 부분(`getNameCore`, 「블록」·「행복주택」 등을 뺀 한글)이 없고 이어진 기관 단지명이 있으면 「기관 단지명(괄호 뗀 것, `getComplexDisplayName`) 코드」(예: 「과천지식정보타운 S12블록 행복주택 B04-1」), 그 밖에는 원래 이름. 「A4-1블록」처럼 「블록」만 한글인 이름도 코드로 보고, 기관 단지명에 같은 블록 번호가 이미 있으면 코드를 다시 붙이지 않는다(11/13 구현 중 조정: 처음 계획은 「한글이 없으면」).
- `frontend/src/features/noticeDetail/components/housing/RecruitUnitCard.tsx`·`HousingTab.tsx`: 카드 이름과 하트 읽기 이름에 위 이름. 단지는 이미 찾는 `findComplexForUnit` 결과를 쓴다.
- `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx`: 머리 이름·하트 읽기 이름에 위 이름(이미 있는 `unitComplex`).
- `frontend/src/features/houseLike/worldCup.ts`: `getHouseTitle`이 F1 `complex.name`으로 같은 이름을 쓴다(월드컵 카드·결과·저장 확인·저장한 주택 상자가 모두 이 함수). `findCardFloorPlan`은 이름으로 못 고르면 `complex.name`으로 한 번 더 고른다(`listUnitPlansWithComplex`와 같은 규칙, 그 함수의 단지 인자를 `{ name }`만 받게 넓혀 재사용).
- 시험: `complexMap.test.ts`(이름 규칙), `worldCup.test.ts`(제목·카드 평면도). 평면도 시험을 먼저 써서 실패를 확인한다.

## 검증 — 단계 → 확인 방법

- 실패 시험 먼저 → `npx jest worldCup complexMap`
- 고친 뒤 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`

## 하지 않을 것

- 추출 지시 수정·재추출, BE 응답 변경
- 단지가 여럿인데 이름이 코드뿐인 공고: 어느 단지인지 고를 수 없어 지금 이름 그대로 둔다(잘못된 단지명을 보이지 않는다)
- F6 저장한 주택 카드: 단지명이 아니라 공고 제목을 보여 대상이 아니다

## 열린 질문

- 없음. 코드는 기관 단지명 뒤에 남긴다(11/13 결정). 같은 단지에 코드만 다른 모집단위가 여럿이면 기관 단지명만으로는 카드끼리 구별이 안 된다.
