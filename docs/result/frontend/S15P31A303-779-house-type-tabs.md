# S15P31A303-779 — 주택 상세 주택형 칩·탭을 배정 주택형으로 맞추고 찜 시트 금액 찾기

## 1. 머리말

- 티켓: [S15P31A303-779](https://ssafy.atlassian.net/browse/S15P31A303-779)
- 브랜치: `fix/S15P31A303-779-house-type-tabs`
- 계획서: [S15P31A303-779-house-type-tabs.md](../../plan/frontend/S15P31A303-779-house-type-tabs.md)
- 한 줄 요약: 주택 상세의 칩·탭을 그 신청 구분의 배정 주택형마다 하나로 만들고, 배정 이름과 임대조건 이름이 달라도(17 ↔ 17A1) 앞 숫자로 행을 찾아 탭·찜 시트에 금액이 나오게 했다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/noticeDetail/housingTypes.ts` | 새 함수 `listRowsForHouseType`, `pickRow`가 이 신청 구분 행을 먼저 고름, `listHouseTypeGroups`가 배정 기준 탭을 먼저 만듦, 탭에 `likeHouseType` 칸, `findGroupConversion`이 보이는 행을 먼저 찾음 |
| `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx` | 탭 옆 작은 하트를 탭의 `likeHouseType`으로 그림 |
| `frontend/src/features/houseLike/likeEntry.ts` | 찜 시트 `listHouseTypeOptions`가 `listRowsForHouseType`·`pickRow`로 행·금액을 찾음 |
| `housingTypes.test.ts`, `likeEntry.test.ts` | 새 테스트 7개, 기존 테스트 2개 기대 변경 |

## 3. 코드

- **행 찾기(`listRowsForHouseType`)**: 묶음 키가 같은 행이 있으면 그 행들을 쓴다. 없으면 행 이름을 공백·`/`·쉼표로 나눈 조각의 앞 정수가 배정 주택형의 앞 정수와 같은 행들을 쓴다. 공고 37의 `17` ↔ `17A1`·`용인 17A1`, `18` ↔ `18A`·`18A1 18A2`, `059.0000A` ↔ `59`를 맞춘다. 서버에 주택형 공통 키가 없어 이름으로 맞춘다.
- **탭(`listHouseTypeGroups`)**: A15 `houseTypes`가 있으면 그 주택형마다 탭 하나(키 = 배정 주택형, 이름 = 보일 행의 이름)다. 칩 「주택형 n개」도 이 탭 수라 하트가 쓰는 주택형 수와 같아진다. 배정 주택형 하나라도 맞는 행이 없으면 그 단지는 이전처럼 행 기준 탭으로 둔다(탭이 사라지거나 금액 없는 탭이 생기지 않게). 배정이 없는 공고는 A15 `houseTypes`가 임대조건 이름에서 오므로 결과가 같다.
- **보일 행(`pickRow`)**: 이 신청 구분 행(`trackId` 있음)을 공통 행보다 먼저 본다. 평택 고덕 18형은 대학생 행 `18A`(1,983.7만 원)가 보인다. 이전에는 공통 행 `18A1 18A2`(2,100.3만 원)가 보였다.
- **찜 하트(`likeHouseType`)**: 처음엔 `findLikeHouseType`에서 배정 기준을 처리하려 했지만, 행 기준의 「여럿이 맞으면 null」 테스트와 부딪혀 탭을 만들 때 함께 정하도록 바꿨다.
- **보증금 전환(`findGroupConversion`)**: 한 탭에 행 이름이 여럿 묶이면 금액 상자에 보이는 행의 전환을 먼저 찾는다.
- **찜 시트**: 주택형 행을 같은 함수로 찾고, 금액은 그 가운데 이 신청 구분 행을 먼저 쓴다. 기존 테스트의 「배정 `29S`, A17 `29`면 금액 없이」는 금액을 찾도록 바꿨다(11/13 결정: 금액은 무조건 찾는다).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 새 테스트를 고치기 전 코드로 실행(`npx jest housingTypes likeEntry`) | 6개 실패. 재현 확인 |
| `npx jest`(frontend) | 95 suites, 1036 passed |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| 서버 DB 읽기(공고 37 차수 3, 모집단위 1087·1088의 `supply_allocation`·`rental_terms`) | 테스트 모양을 실제 값으로 만듦(배정 18 / 17·26, 행 이름과 신청 구분) |

- 생략·실행 불가 항목과 이유: 웹 목·실기기 화면 확인. 목 데이터에 배정·임대조건 이름이 다른 단지가 없고, 실데이터 화면은 배포 뒤에 볼 수 있다
- 최신 기준 브랜치 반영 여부: `origin/develop` `3ac81e6a`에서 땄다. 검사 시점 `origin/develop`은 `f78e4c4f`이고, 바뀐 파일이 `features/noticeDetail`·`features/houseLike`와 겹치지 않는다

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge, 배포 뒤 평택 고덕·용인 죽전 화면 확인
- 남은 작업·위험
  - 앞 숫자가 같은 다른 주택형(예: 배정 `26A`인데 행은 `26B`만)은 숫자로 맞아 그 행 금액을 보인다. 이름이 같은 행이 있으면 그쪽이 먼저라, 이름이 같은 행이 없을 때만 일어난다
  - 화면의 「전환 기준을 확인하지 못했어요」(보증금 전환)는 이 티켓 범위 밖이다
