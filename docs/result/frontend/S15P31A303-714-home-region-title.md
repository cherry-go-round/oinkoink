# S15P31A303-714 — 홈 관심 지역 제목이 돼지·화살표와 겹치지 않게

## 1. 머리말

- 티켓: [S15P31A303-714](https://ssafy.atlassian.net/browse/S15P31A303-714)
- 브랜치: `fix/S15P31A303-714-home-region-title`
- 계획서: [S15P31A303-714-home-region-title.md](../../plan/frontend/S15P31A303-714-home-region-title.md)
- 한 줄 요약: 홈 관심 지역 제목을 3곳부터 「서울 외 2곳」으로 줄이고, 제목 오른쪽 여백을 돼지 자리에 맞췄다.

## 2. 구조

| 경로                                                 | 변경                                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------------------- |
| `frontend/src/utils/region/region.ts`                | `getRegionTitle` 추가, 시·도 모으기를 `listProvinces`로 묶음            |
| `frontend/src/features/home/components/HomeHero.tsx` | 보이는 제목은 `getRegionTitle`, 낭독 이름표는 `getRegionSummary` 그대로 |
| `frontend/src/theme/spacing.ts`                      | `heroCopyRightInset` 110 → 144                                          |
| `frontend/src/utils/region/region.test.ts`           | 홈 제목 테스트 1개                                                      |

## 3. 코드

- **제목 줄이기**: 시·도를 `getRegionSummary`와 같은 순서(`PROVINCE_ORDER`)로 모아, 2곳까지는 「서울·경기」, 3곳부터 「첫 시·도 외 n곳」. 같은 시·도의 시·군·구 여러 개는 1곳으로 센다. 기준 수는 `TITLE_PROVINCE_LIMIT`(2)로 둔다(사용자 결정 11/12).
- **낭독**: 줄인 제목만 읽으면 어떤 지역인지 모르므로 이름표는 지금처럼 고른 시·도를 모두 읽는다.
- **여백**: 돼지는 화면 오른쪽 끝에서 45~136 자리(이미지 91)라, 여백을 136 + 간격 8 = 144로 했다. 제목은 이미 한 줄 자르기(`numberOfLines={1}`, `flexShrink`)라 넘쳐도 `…`로 잘리고 ⌄와 함께 돼지 앞에서 멈춘다.
- 내 정보 메뉴의 「관심 지역」 줄(`getRegionSummary`)은 바꾸지 않았다.

## 4. 검증 결과

| 명령·확인 방법                   | 결과                                                |
| -------------------------------- | --------------------------------------------------- |
| `npm run typecheck`              | 성공                                                |
| `npm run lint`                   | 성공                                                |
| `npm run format:check`           | 성공                                                |
| `npm test`                       | 성공. 878개 통과                                    |
| 폰(갤럭시 S20+, 로컬 릴리스 APK) | 시·도 5곳에서 「서울 외 4곳 ⌄」, 돼지와 겹치지 않음 |

- 생략·실행 불가 항목과 이유: 폰에서는 5곳 상태만 화면으로 봤다. 1~3곳은 단위 테스트로 확인했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(`68a7a8ca`)에서 분리했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 1·2곳 모양은 바꾸지 않았고 단위 테스트로 확인했다.
- 남은 작업·위험: 「전남광주 외 2곳」처럼 첫 시·도 이름이 길면 `…`로 잘릴 수 있다(겹치지는 않음).
- 전달 상태: 미커밋. 커밋·push·MR은 각각 승인이 필요하다.
