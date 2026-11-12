# S15P31A303-736 — 보증금이 없는 주택에서 찜이 눌리지 않음

## 티켓·완료 기준

- 티켓: [S15P31A303-736](https://ssafy.atlassian.net/browse/S15P31A303-736)
- 브랜치: `fix/S15P31A303-736-house-like-no-allocation`
- 완료 기준:
  - [ ] 보증금이 없는 주택에서 찜이 막히는 원인을 이 계획서에 적는다
  - [ ] 찜(F2)이 받는 주택이면 A15 `houseTypes`에도 내려와 하트로 찜할 수 있다(실패하던 경우를 시험으로 재현)
  - [ ] 해당 파트 검사 통과

## 왜 필요한가

앱의 하트(`HouseLikeButton`)는 보증금을 보지 않는다. 하트를 누르면 A15 `units[].houseTypes`로 주택형 목록을 만들고, 목록이 비면 F2를 부르지 않고 「찜할 수 있는 주택형이 없어요」를 띄운다(`frontend/src/features/houseLike/components/HouseLikeButton.tsx:71`). FE 요청 모양·BE F2 검증에는 보증금 조건이 없다.

`houseTypes`는 BE에서 **모집단위가 있는 공급 배정**의 주택형으로만 만든다(`NoticeDetailService.toUnit`). 그래서 다음 두 경우에 빈 목록이 되어 하트가 막힌다.

1. **물색형(전세임대 등, `supplyFrame = SEARCH`)**: 배정이 공고 단위(모집단위 없음)라 `houseTypes = []`다. 카드에 보증금 대신 「지원 한도」가 보인다(`showsAmounts = false`). QA가 본 「보증금이 없는 주택」은 이 경우일 가능성이 가장 크다. 다만 지금 명세·시험은 이것을 **의도한 동작**으로 둔다(명세 A15 `houseTypes`: 「공고 단위 배정(물색형)뿐이면 `[]`」, `NoticeDetailServiceTest.unitAndSearchFramesFillTheirOwnFields`). F2도 공고 단위 배정을 찜할 주택으로 보지 않는다(`CurrentHousesService`). 화면은 하트를 그대로 보여 주어 눌리지 않는 버튼처럼 보인다.
2. **공급 배정이 하나도 없는 공고(-685)**: F2는 -685부터 임대조건 행의 (모집단위, 주택형)을 찜할 주택으로 받는데(`CurrentHousesService.findRentHouses`), A15 `houseTypes`는 여전히 배정만 봐서 `[]`다. 받을 수 있는 찜을 화면이 막는 **BE 계약 빈틈**이다. 이런 공고는 추출이 배정을 못 읽은 공고라 금액도 비어 있는 일이 많다.

실서버 데이터는 로그인 없이 볼 수 없어(A15 401) QA가 본 공고가 1·2 중 어느 쪽인지 확인하지 못했다.

## 할 일 — 파일 단위

2번(확정 버그, BE):

- `backend/src/main/java/com/oinkoink/domain/notice/detail/application/NoticeDetailService.java`: `toUnit`에서 공고에 배정이 하나도 없으면 `houseTypes`를 그 모집단위의 임대조건 행(모집단위가 그 단위이고 주택형이 있는 행, 같은 `trackId` 거르기)의 주택형으로 채운다(행 순서, 중복 없음). F2 `findRentHouses`와 같은 기준이다.
- `backend/src/test/java/com/oinkoink/domain/notice/detail/application/NoticeDetailServiceTest.java`: 배정 없는 공고에서 `houseTypes`가 임대조건 주택형으로 내려오는 시험을 먼저 써서 실패를 확인하고 고친다. 물색형 `[]` 시험은 그대로 둔다.
- `docs/api/notice-analysis-api.md`: A15 `houseTypes` 설명에 「배정이 없는 공고는 임대조건 행의 주택형」을 더한다.

1번(물색형, 11/12 결정: 하트를 숨긴다. 단지 카드는 목록에 남긴다):

- `frontend/src/features/houseLike/components/HouseLikeButton.tsx`: `houseTypes`가 비면 하트를 그리지 않는다. 주택 탭 카드와 주택 상세가 같은 컴포넌트를 쓴다.
- `frontend/src/features/houseLike/components/HouseLikeButton.test.tsx`: 하트가 보이는 경우·숨는 경우 시험.
- `frontend/package.json`: jest `moduleNameMapper`에 `@/assets/` → `assets/`를 더한다. jest-expo가 tsconfig의 `@/*`(`src/`)만 매핑해서, 아이콘을 `require`하는 컴포넌트를 시험에서 그릴 수 없었다.

## 검증 — 단계 → 확인 방법

- 새 시험 먼저 → `cd backend && ./gradlew test --tests '*NoticeDetailServiceTest'`가 실패하는지 본다
- 고친 뒤 → CI와 같은 `./gradlew checkstyleMain checkstyleTest`, `./gradlew test`
- FE를 고치면 → `cd frontend && npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`

## 하지 않을 것

- 서버 DB·env 쓰기, 재시작, 실서버 로그인 확인
- 찜 저장 구조(`house_like`)·F2 검증 규칙 변경(물색형을 찜할 수 있게 하는 안을 고르지 않는 한)

## 열린 질문

- 없음. 물색형은 「BE 수정 + 하트 숨김」으로 정했다(11/12). 찜할 수 없는 단지를 목록에서 숨기는 안은 물색형 공고의 주택 탭이 통째로 비어 지역·지원 한도 정보를 잃으므로 고르지 않았다.
