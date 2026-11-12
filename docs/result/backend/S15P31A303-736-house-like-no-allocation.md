# S15P31A303-736 — 보증금이 없는 주택에서 찜이 눌리지 않음

## 1. 머리말

- 티켓: [S15P31A303-736](https://ssafy.atlassian.net/browse/S15P31A303-736)
- 브랜치: `fix/S15P31A303-736-house-like-no-allocation`
- 계획서: [S15P31A303-736-house-like-no-allocation.md](../../plan/backend/S15P31A303-736-house-like-no-allocation.md)
- 한 줄 요약: 공급 배정이 없는 공고도 A15 `houseTypes`를 내려 찜할 수 있게 했다. 찜할 주택형이 없는 단지(물색형)는 하트를 숨긴다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `backend/.../notice/detail/application/NoticeDetailService.java` | `toUnit`의 `houseTypes`를 `houseTypes(...)` 메서드로 분리. 공고에 배정이 하나도 없으면 그 모집단위 임대조건 행의 주택형을 쓴다 |
| `backend/.../notice/detail/application/NoticeDetailServiceTest.java` | 배정 없는 공고의 `houseTypes` 시험 추가(전체 `29, 29S`, 청년 일반 `29`) |
| `frontend/src/features/houseLike/components/HouseLikeButton.tsx` | `houseTypes`가 비면 하트를 그리지 않는다 |
| `frontend/src/features/houseLike/components/HouseLikeButton.test.tsx` | 하트가 보이는 경우·숨는 경우 시험(새 파일) |
| `frontend/package.json` | jest `moduleNameMapper`에 `^@/assets/(.*)$` → `<rootDir>/assets/$1` |
| `docs/api/notice-analysis-api.md` | A15 `houseTypes` 설명, 찜 화면 흐름 01, 변경 이력 「11/12 배정 없는 공고의 찜 주택형 (-736)」 |

## 3. 코드

- **원인**: 앱 하트는 A15 `houseTypes`로만 찜할 주택형을 고르고, 목록이 비면 F2를 부르지 않고 「찜할 수 있는 주택형이 없어요」를 띄운다. `houseTypes`는 모집단위가 있는 공급 배정에서만 만들어져 두 경우에 비었다.
  1. 물색형(전세임대 등): 배정이 공고 단위라 늘 `[]`. 카드에 보증금 대신 지원 한도가 보인다. 설계상 찜 대상이 아니지만 하트가 보여 눌리지 않는 버튼이 됐다.
  2. 배정이 없는 공고: F2는 -685부터 임대조건 (모집단위, 주택형)을 찜으로 받는데 A15는 `[]`라 화면이 막았다.
- **BE**: 새 `houseTypes`는 F2의 `CurrentHousesService.findRentHouses`와 같은 기준이다. 공고 단위 행(모집단위 없음)을 빼고, 주택형이 있는 행만, `toUnit`이 이미 거른 `trackId` 기준 그대로 쓴다. 배정이 있는 공고는 예전과 같다(배정 주택형, 배정 순서).
- **FE**: 판단을 `HouseLikeButton` 한 곳에 둬서 주택 탭 카드와 주택 상세에 함께 적용된다. Hook 호출 뒤에 `return null`을 둬 Hook 순서를 지킨다. 단지 카드는 목록에 남긴다. 찜할 수 없는 단지를 목록에서 숨기면 물색형 공고의 주택 탭이 통째로 비어 지역·지원 한도 정보를 잃기 때문이다.
- **jest 매핑**: jest-expo가 tsconfig `@/*`(`src/`)만 매핑해 `@/assets/...` 아이콘을 `require`하는 컴포넌트를 시험에서 그릴 수 없었다. tsconfig `paths`의 `@/assets/*`와 같은 매핑을 더했다.
- **가독성**: 배정·임대조건 중 무엇으로 주택형을 정하는지와 F2와 맞춰야 하는 이유를 `houseTypes` Javadoc에 모았다. `toUnit`의 인자 줄은 메서드 호출 하나로 줄었다. 한계: F2 쪽(`wishlist` 모듈)과 같은 기준을 두 곳에서 따로 구현한다. 모듈 순서(`notice`가 `housingapplication`보다 앞)상 A15가 F2 부품을 부를 수 없어 공통화하지 않았고, 시험(이 시험과 `HouseLikeIntegrationTest`의 -685 시험)으로 맞춘다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests '*NoticeDetailServiceTest'` (수정 전) | 새 시험이 109행 `houseTypes` 단언에서 실패(22개 중 1개) |
| `./gradlew checkstyleMain checkstyleTest test` (수정 후, JDK 21로 Gradle 실행, Docker 켬) | BUILD SUCCESSFUL |
| `npx jest src/features/houseLike/components/HouseLikeButton.test.tsx` (수정 전) | 「숨긴다」 1개 실패, 「보인다」 1개 통과 |
| `npm test` | 85개 묶음, 936개 통과 |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |

- 생략·실행 불가 항목과 이유: 실서버 A15는 로그인이 필요하고(401) 로그인 정보를 넣지 않으므로, QA가 본 공고가 물색형인지 배정 없는 공고인지는 확인하지 못했다. 앱 화면으로는 보지 않았다(시험으로 확인).
- 최신 기준 브랜치 반영 여부: `origin/develop` `e9b38f9c`에서 땄다. 그 뒤 develop에 커밋 8개가 더 들어왔다. 바꾼 파일과 겹치지 않으며(`houseLike`에서는 `likeEntry.ts`·`worldCup.ts`·`WorldCupScreen.tsx`만 바뀜), MR 전에 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험: 배포 전 서버에서는 배정 없는 공고의 A15가 아직 `[]`라 하트가 숨는다(FE만 먼저 나가면 그런 공고는 하트가 보이지 않음). 물색형을 찜할 수 있게 하려면 찜 키를 새로 정해야 해 이번 범위에 넣지 않았다.
