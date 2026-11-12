# S15P31A303-739 — [FE][NTC] 주택 사진 자리를 단지 사진·평면도 넘겨보기로 바꾸기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-739 (선행: S15P31A303-737)
- 브랜치: `feat/S15P31A303-739-house-photo-gallery` (`origin/develop` e9b38f9c 기준)
- 크기: 보통(화면 두 곳, 공용 컴포넌트 하나)
- 완료 기준:
  - [ ] 주택 상세 위쪽에서 단지 사진과 평면도를 넘겨 볼 수 있고, 평면도에는 주택형·출처가 적힌다. 둘 다 없으면 지금처럼 집 아이콘이다
  - [ ] 월드컵 카드 사진 자리에서 단지 사진과 그 주택형 평면도를 넘겨 볼 수 있다. 사진이 없는 SH·GH 카드는 평면도만 보인다
  - [ ] (11/12 추가) 공고 상세 주택 탭 카드의 대표 이미지 자리에 단지 사진, 없으면 그 모집단위 첫 평면도가 보인다
  - [ ] FE 테스트·lint·타입 검사가 통과한다

## 왜 필요한가

QA 피드백(11/12)은 「매물 사진 묶음에 평면도도 함께」다. 지금 사진 자리는 두 곳 모두 한 장뿐이다.

- 주택 상세 위쪽은 집 아이콘 자리다(`TODO(S15P31A303-345)`).
- 월드컵 카드는 F1 `complex.photo` 한 장이고, 594 열린 질문 3에서 「평면도로 대신하지 않음」으로 정해 두었다.

평면도는 A30(-628)으로 이미 받는다. 사진 자리를 넘겨보기로 바꾸고 평면도를 함께 넣으면, 사진이 없는 SH·GH 주택도 이미지가 생긴다. 594 열린 질문 3의 결정은 이 티켓에서 바꾼다.

## 할 일 — 파일 단위

- `frontend/src/components/PhotoPager.tsx`(새, 공용): 가로로 한 장씩 넘기는 사진 묶음이다.
  - 받는 값: 장 목록(`{ key, uri, label, caption? }`)과 높이.
  - 넘기기는 `ScrollView horizontal pagingEnabled`로 한다. 너비는 `onLayout`으로 잰다.
  - 오른쪽 아래에 「1/3」 표시를 두고, 캡션(예: 「49A 평면도 · 출처: 마이홈포털」)을 사진 아래쪽에 겹쳐 적는다.
  - 장이 없으면 집 아이콘을 보인다(지금 모양 그대로).
  - 사진은 `cover`, 평면도는 `contain`으로 보인다.
- `frontend/src/features/announcementDetail/types.ts`·`mocks.ts`: `NoticeComplex.photo`(-737 A28 칸)를 더하고, 목 단지 하나에 사진을 넣는다.
- `frontend/src/features/announcementDetail/photoSlides.ts`(새)와 `photoSlides.test.ts`: 단지 사진과 평면도 목록으로 넘길 장을 만든다.
  - 사진을 먼저 놓고 평면도를 그 뒤에 놓는다.
  - `imageUrl`이 없는 평면도는 뺀다.
  - 주택 상세와 월드컵 카드가 같은 함수를 쓴다.
- `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx`
  - 위쪽 집 아이콘을 `PhotoPager`로 바꾼다.
  - 넣는 장: `unitComplex.photo`, 이어서 이미 고른 `unitFloorPlans`(임대 조건 주택형 순서).
  - `TODO(-345)` 주석을 없앤다.
- 월드컵 카드: `frontend/src/features/houseLike/` 아래 파일을 고친다.
  - `worldCup.ts`·`worldCup.test.ts`에 `pickCardFloorPlan`을 둔다. -608 FE 안내 5-1절 순서대로 다음을 차례로 거친다.
    1. `listUnitFloorPlans`
    2. `complex.name`이 같은 것만 남기기
    3. 같은 주택형 첫 장
  - 주택형이 없는 「단지 평면도」는 카드에 쓰지 않는다.
  - `screens/WorldCupScreen.tsx`: 월드컵을 시작할 때 `useFloorPlans(noticeId)`를 한 번 부른다. 실패하면 사진만 보인다.
  - `components/HousePhoto.tsx`: `PhotoPager`로 [complex.photo, 카드 평면도]를 보인다.
    - 대결 카드(04-1)에서는 카드 전체를 누르면 고르기다. 가로로 넘기기만 사진 자리가 받는다.
    - 594 열린 질문 3을 바꿨다는 주석을 단다.
- (11/12 추가, 재현님 요청) 공고 상세 주택 탭 카드 대표 이미지
  - `components/housing/HousingTab.tsx`: A30을 한 번 받고(`useFloorPlans`, 주택 상세와 같은 캐시), 카드마다 대표 이미지 한 장을 고른다.
  - `components/housing/HousingUnitCard.tsx`: 집 아이콘 자리에 대표 이미지. 없으면 집 아이콘.
  - `photoSlides.ts`: `listUnitPlansWithComplex`를 둔다. 이름으로 고른 평면도가 없으면, 모집단위에 이은 A28 단지(`findComplexForUnit`, 단지 하나면 그 단지) 이름과 같은 평면도를 쓴다. 주택 상세도 같은 함수로 바꾼다.
- `frontend/src/theme/spacing.ts`: 주택 상세 사진 높이를 정한다. 지금 hero 높이를 쓰고, 모자라면 값 하나를 더한다.

## 검증 — 단계 → 확인 방법

- 검사 묶음 → `cd frontend && npm run lint && npm run format:check && npm run typecheck && npm test -- --ci`
- 웹 mock 화면 확인(내장 브라우저, 375×812)
  - 주택 상세: 사진, 평면도로 넘기기, 「n/m」, 캡션의 주택형·출처
  - 사진·평면도가 모두 없는 주택은 집 아이콘
  - 월드컵 대결 카드: 넘기기, 카드 누르기로 고르기가 그대로 되는지
- 실서버 확인 → -737 배포 뒤 재현님이 한다. LH 단지 하나 공고는 사진+평면도, SH428은 평면도만 보이는지 본다.

## 하지 않을 것

- 아래 「평면도」 칸 고치기·없애기(열린 질문 1)
- 사진 크게 보기(전체 화면 뷰어). 평면도는 아래 칸에서 이미 크게 볼 수 있다.
- 5분 서명 주소 만료 뒤 다시 받기. 화면에 다시 들어오면 새로 받는다(지금 평면도 칸과 같다).
- 공고 상세 06 「이 공고에 저장한 주택」 상자, 저장됨 카드에 사진 넣기

## 열린 질문

1. 주택 상세 아래쪽 「평면도」 칸을 그대로 둘까요?
   - 추천: 그대로 둡니다. 그 칸에는 주택형별 크게 보기·원문 링크·받지 못한 평면도 링크가 있습니다.
   - 위쪽 묶음은 훑어보기용이라 겹쳐도 역할이 다릅니다.
   - 없애면 위쪽 묶음에 크게 보기와 원문 링크를 옮겨야 해서 범위가 커집니다.
