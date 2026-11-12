# S15P31A303-714 — 홈 관심 지역 제목이 돼지·화살표와 겹치지 않게

## 티켓·완료 기준

- 티켓: [S15P31A303-714](https://ssafy.atlassian.net/browse/S15P31A303-714)
- 브랜치: `fix/S15P31A303-714-home-region-title`
- 완료 기준:
  - [ ] 시·도 2곳까지는 지금처럼 「서울·경기」, 3곳부터는 「서울 외 2곳」으로 보인다
  - [ ] 제목·화살표가 어떤 길이에서도 돼지와 겹치지 않는다
  - [ ] 화면 낭독기 이름표에는 고른 시·도가 모두 읽힌다
  - [ ] 단위 테스트와 폰(로컬 APK)으로 확인한다

## 왜 필요한가

- 홈 히어로 제목은 고른 시·도를 모두 이어 쓴다(`getRegionSummary(regions, '·')`). 3곳 이상이면 28 굵은 글자가 옆으로 길어진다.
- 제목은 한 줄로 자르게 돼 있지만, 오른쪽 여백 `heroCopyRightInset`(110)이 돼지 자리(화면 오른쪽 끝에서 45~136)보다 좁다. 그래서 글자와 ⌄가 돼지 밑으로 26쯤 들어간다.
- 사용자 결정(11/12): 2곳까지는 그대로, 3곳부터 「첫 시·도 외 n곳」.

## 할 일 — 파일 단위

- `frontend/src/utils/region/region.ts`
  - `getRegionTitle(regions)`를 더한다. 시·도를 `getRegionSummary`와 같은 순서(서울 → 경기 → …)로 모아 2곳까지는 「서울·경기」, 3곳부터 「서울 외 2곳」. 0곳은 「지역 선택」, 전국은 「전국」.
  - `getRegionSummary`는 그대로 둔다(내 정보 메뉴 「관심 지역」 줄이 쓴다).
- `frontend/src/features/home/components/HomeHero.tsx`
  - 제목 글자는 `getRegionTitle`, 낭독 이름표는 지금처럼 전체 `getRegionSummary`.
- `frontend/src/theme/spacing.ts`
  - `heroCopyRightInset` 110 → 144(돼지 자리 136 + 간격 8). 짧은 제목은 모양이 바뀌지 않는다. 그래도 넘치면(예: 「전남광주 외 2곳」) 지금처럼 `…`로 잘린다.
- `frontend/src/utils/region/region.test.ts`
  - 1·2·3·4곳, 같은 시·도의 시·군·구 여러 개(1곳으로 셈), 전국, 0곳.
- 결과 문서: `docs/result/frontend/S15P31A303-714-home-region-title.md`

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 폰(로컬 릴리스 APK, 최신 develop + 이 변경) → 관심 지역 1·2·3·5곳으로 바꿔 제목·⌄가 돼지와 안 겹치는지

## 하지 않을 것

- 글자 자동 축소, 두 줄 허용, 히어로 높이 변경.
- 내 정보 메뉴 「관심 지역」 줄 문구.

## 열린 질문

- 없음
