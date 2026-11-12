# S15P31A303-739 — [FE][NTC] 주택 사진 자리를 단지 사진·평면도 넘겨보기로 바꾸기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-739 (선행: S15P31A303-737)
- 브랜치: `feat/S15P31A303-739-house-photo-gallery`
- 계획서: [S15P31A303-739-house-photo-gallery.md](../../plan/frontend/S15P31A303-739-house-photo-gallery.md)
- 한 줄 요약: 주택 상세 위쪽과 이상형 월드컵 카드의 사진 자리를 단지 사진과 평면도를 넘겨 보는 묶음으로 바꿨다. 공고 상세 주택 탭 카드에는 대표 이미지 한 장(단지 사진 → 평면도)을 넣었다. QA 피드백(11/12)인 「매물 사진 묶음에 평면도도 함께」를 반영했다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/components/PhotoPager.tsx`(새) | 가로로 한 장씩 넘기는 공용 사진 묶음. 「n/m」 표시, 캡션 띠, 장이 없으면 집 아이콘 |
| `frontend/src/features/announcementDetail/photoSlides.ts`(새)·`photoSlides.test.ts`(새) | 단지 사진 + 평면도 → 넘길 장(주소 없는 장 빼기, 캡션 「26A 평면도 · 출처: LH청약플러스」). `listUnitPlansWithComplex`: 이름으로 못 고르면 이은 단지 이름으로 평면도를 고른다 |
| `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx` | 위쪽 집 아이콘을 `PhotoPager`로 바꿨다(A28 `photo` + 이 모집단위 평면도). `TODO(-345)`를 지웠다 |
| `frontend/src/features/announcementDetail/types.ts` | `NoticeComplex.photo`(-737) |
| `frontend/src/features/announcementDetail/components/housing/HousingTab.tsx`·`HousingUnitCard.tsx` | (11/12 추가) 주택 탭 카드 대표 이미지. 단지 사진, 없으면 그 모집단위 첫 평면도, 둘 다 없으면 집 아이콘 |
| `frontend/src/features/houseLike/worldCup.ts`·`worldCup.test.ts` | `findCardFloorPlan`(카드 평면도 한 장)과 테스트 3건 |
| `frontend/src/features/announcementDetail/floorPlans.ts` | `getHouseTypeKey`를 다시 export(-726이 뗀 것, 카드 평면도 고르기가 쓴다) |
| `frontend/src/features/houseLike/components/HousePhoto.tsx` | `PhotoPager`로 [F1 `complex.photo`, 카드 평면도] |
| `frontend/src/features/houseLike/components/WorldCupDuelCard.tsx` | `floorPlan`을 받아 `HousePhoto`에 넘긴다 |
| `frontend/src/features/houseLike/screens/WorldCupScreen.tsx` | 월드컵 시작 때 A30을 한 번 받는다(`useFloorPlans`). 시작·대결·결과 카드에 평면도를 넘긴다 |
| `frontend/src/features/announcementDetail/mocks.ts`·`houseLike/mocks.ts` | 구리갈매 단지에 화면 확인용 단지 사진(공개 샘플 이미지) |

## 3. 코드

- **공용 컴포넌트 하나로 두 화면을 맞췄다.**
  - `PhotoPager`는 props만 받는 순수 UI라 `src/components`에 두었다(`components/README.md` 기준).
  - 사진은 `cover`, 평면도는 잘리지 않게 `contain`으로 보인다.
  - 평면도 캡션에는 주택형과 출처를 적는다(-623의 출처 표기 결정).
- **넘기기**
  - `ScrollView horizontal pagingEnabled`로 넘기고, 너비는 `onLayout`으로 잰다.
  - 「n/m」은 `onScroll`로 바꾼다. 웹(react-native-web)에서는 넘기기 끝 이벤트가 오지 않아 처음 넣은 `onMomentumScrollEnd`로는 숫자가 바뀌지 않았다.
- **주택 상세**
  - 장 순서: A28 `photo`(LH 단지 하나 공고만), 이어서 이미 고른 `unitFloorPlans`(임대 조건 주택형 순서).
  - 아래 「평면도」 칸은 계획서 추천대로 그대로 두었다. 크게 보기와 원문 링크가 그 칸에 있다.
- **월드컵 카드**
  - `findCardFloorPlan`은 -608 FE 안내 5-1절 순서를 따른다.
    1. `listUnitFloorPlans`로 이 모집단위 단지의 평면도를 고른다.
    2. 평면도에 단지 이름이 있으면 F1 `complex.name`과 같은 것만 남긴다.
    3. 주택형이 같은 첫 장을 쓴다.
  - 주택형이 없는 「단지 평면도」와 받지 못한 평면도는 쓰지 않는다.
  - 계획서의 `pickCardFloorPlan`은 네이밍 규칙(로컬 검색은 `find`, 없으면 `undefined`)에 맞춰 `findCardFloorPlan`으로 이름을 바꿨다.
  - 594 열린 질문 3(「평면도로 대신하지 않음」)은 이 티켓에서 바꿨다고 `HousePhoto` 주석에 적었다.
- **주택 탭 카드(11/12 추가)**
  - 카드는 작아서 넘기기 없이 한 장만 보인다. 순서는 `listPhotoSlides`의 첫 장, 곧 단지 사진이 먼저이고 없으면 평면도다.
  - A30은 주택 상세와 같은 react-query 캐시(`useFloorPlans`)라 공고마다 한 번 받는다.
- **모집단위 이름과 단지 이름이 다를 때(11/12 추가)**
  - 「영구임대주택 (서하로194번길 6)」처럼 모집단위 이름에 단지 이름이 없으면, `listUnitFloorPlans`는 단지 이름이 붙은 평면도(「광주 오치1」)를 고르지 못한다.
  - 그래서 `listUnitPlansWithComplex`가 이름으로 못 고르면, 그 모집단위에 이은 A28 단지 이름과 같은 평면도를 쓴다. 공고의 단지가 하나면 `findComplexForUnit`이 그 단지로 잇는다.
  - 주택 상세 사진 묶음과 「평면도」 칸도 같은 함수로 바꿨다.
- **계획서와 다른 것**: `theme/spacing.ts`는 바꾸지 않았다. 지금 hero 높이(`housingHeroHeight` 200)와 아이콘 크기를 그대로 쓴다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd frontend && npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm test -- --ci` | rebase 전 85 suites, 940 tests 통과(새 `photoSlides.test.ts` 3건, `findCardFloorPlan` 3건 포함) |
| 웹 mock(내장 브라우저, 375×812) — 주택 상세 `gh-dasan-happy` / `unit-guri-a1` | 위쪽에 단지 사진(1/3), 다음 장은 「26A(청년) 평면도 · 출처: LH청약플러스」 캡션의 평면도. 넘기면 「3/3」까지 바뀐다 |
| (11/12 추가) `npm run typecheck`·`lint`·`format:check`·`npm test -- --ci` | 통과(85 suites, 941 tests, `listUnitPlansWithComplex` 2건 추가) |
| (11/12 추가) 웹 mock — 공고 상세 주택 탭 | 구리갈매 카드는 단지 사진, 받은 평면도가 없는 다산역·사진 없는 수원광교 카드는 집 아이콘 |
| 웹 mock — 월드컵 시작·결승·결과 | 사진이 없는 수원광교 카드는 집 아이콘. 구리갈매 46A 카드는 사진 + 평면도(1/2 → 2/2, 캡션 있음). 결승 카드를 누르면 그대로 골라져 결과 화면으로 간다 |

- 생략·실행 불가 항목과 이유:
  - 기존 mock은 구리갈매 임대 조건 주택형(46A~59B)과 평면도 주택형(26A·36A)이 맞지 않는다. 그래서 카드 평면도 확인은 mock 평면도 한 장을 잠시 46A로 바꾸고 찜 초기값에 구리갈매 46A를 넣어 했고, 확인 뒤 되돌렸다.
  - 실기기(Android)에서 카드 버튼 안 가로 넘기기 확인은 하지 못했다. 웹에서는 넘기기와 누르기가 둘 다 됐다.
  - 실서버 확인은 -737 배포 뒤에 한다.
- 최신 기준 브랜치 반영 여부:
  - `origin/develop` 121f6b66(-723·-726 머지 뒤)으로 rebase했다.
  - -726이 `floorPlans.ts`의 `getHouseTypeKey` export를 떼어 냈는데, 이 티켓의 `findCardFloorPlan`이 그 함수를 쓰므로 export를 되살렸다.
  - `WorldCupScreen.tsx`의 import 충돌은 -726의 `useNoticeSummary`를 그대로 두고 `useFloorPlans`·`FloorPlanItem`만 더해 풀었다.
  - rebase 뒤 typecheck·lint·format:check·test(85 suites, 939 tests)를 다시 돌려 모두 통과했다. 테스트 수가 1 준 것은 -726이 테스트를 정리했기 때문이다.
  - 웹 mock 화면 확인은 rebase 전(e9b38f9c)에 했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
  - 주택 상세의 단지 사진은 -737 배포 전까지 실서버에서 비어 있고 평면도만 보인다.
- 남은 작업·위험:
  - 서명 주소는 5분이라, 화면에 오래 머무르면 이미지가 깨질 수 있다. 지금 평면도 칸과 같은 한계다.
  - 단지 사진은 단지가 하나인 LH 공고에만 있다. SH·GH·매입임대는 평면도만, 둘 다 없으면 집 아이콘이다.
