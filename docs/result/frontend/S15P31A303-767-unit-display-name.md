# S15P31A303-767 — 코드뿐인 단지명을 기관 단지명으로 보이기

## 1. 머리말

- 티켓: [S15P31A303-767](https://ssafy.atlassian.net/browse/S15P31A303-767)
- 브랜치: `fix/S15P31A303-767-unit-display-name`
- 계획서: [S15P31A303-767-unit-display-name.md](../../plan/frontend/S15P31A303-767-unit-display-name.md)
- 한 줄 요약: 코드뿐인 모집단위 이름(「B04-1」)을 「기관 단지명 코드」로 보이고, 월드컵 카드 평면도도 기관 단지명으로 한 번 더 찾는다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/src/features/noticeDetail/complexMap.ts` | `getUnitDisplayName` 추가 |
| `frontend/src/features/noticeDetail/components/housing/HousingTab.tsx` | 카드마다 단지를 한 번 찾아 보일 이름·대표 이미지에 같이 쓴다. 하트 읽기 이름도 보일 이름 |
| `frontend/src/features/noticeDetail/components/housing/RecruitUnitCard.tsx` | `displayName` 속성을 받아 이름 칸에 보인다 |
| `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx` | 머리 이름·하트 읽기 이름에 보일 이름 |
| `frontend/src/features/houseLike/worldCup.ts` | `getHouseTitle`이 F1 `complex.name`으로 보일 이름을 쓴다. `findCardFloorPlan`이 `listUnitPlansWithComplex`를 쓴다 |
| `frontend/src/features/noticeDetail/photoSlides.ts` | `listUnitPlansWithComplex`의 단지 인자를 `Pick<NoticeComplex, 'name'>`으로 넓혔다(F1 `complex`도 받게) |
| `complexMap.test.ts`, `worldCup.test.ts` | 이름 규칙 3개, 월드컵 제목 1개, 카드 평면도 1개 시험 추가 |

## 3. 코드

- **원인**: 화면 단지명은 추출의 모집단위 이름이다. 공고문 공급 표가 단지를 코드로만 적으면 그 코드가 이름이 된다(개발 DB 과천지식정보타운 「B04-1」, 기관 단지명 「과천지식정보타운 S12블록 행복주택」). 이름은 모집단위 키(`natural_key` = `이름|시군구`)에도 들어가 재추출로 바꾸면 찜·저장한 주택이 이어지지 않아, 데이터는 두고 보이는 이름만 바꿨다.
- **이름 규칙** (`getUnitDisplayName`): 지명 부분(`getNameCore`)이 없는 이름이고 이어진 기관 단지가 있으면 「기관 단지명(괄호 뗀 것) 코드」. 기관 단지명에 같은 코드나 같은 블록 번호가 이미 있으면 코드를 붙이지 않는다(「A4-1블록」 → 「화성동탄2 A4-1블록 행복주택」). 처음 계획은 「한글이 없으면」이었으나 기존 시험의 「A4-1블록」처럼 「블록」만 한글인 이름이 있어 지명 기준으로 바꿨다.
- **단지 잇기**: 주택 탭·주택 상세는 이미 쓰던 `findComplexForUnit`(A28), 찜 카드는 BE가 F1에서 이어 준 `complex`를 쓴다. 찜·평면도 찾기에는 원래 이름을 그대로 넘긴다.
- **평면도**: 월드컵 카드(`findCardFloorPlan`)는 이름으로만 골라, 코드뿐인 이름이면 지명이 없어 평면도에 단지 이름이 있는 공고에서 빈 목록이었다. 주택 탭·주택 상세와 같은 `listUnitPlansWithComplex`(이름으로 못 고르면 단지 이름이 같은 평면도)로 바꿨다.
- **가독성**: 판단은 `getUnitDisplayName` 한 곳에 두고 화면은 결과만 넘긴다. `HousingTab`은 카드마다 단지를 한 번 찾아 이름과 대표 이미지에 같이 넘기도록 `findCoverImage`의 단지 찾기를 밖으로 뺐다. 한계: 단지가 여럿인 공고에서 이름이 코드뿐이면 어느 단지인지 고를 수 없어 이름·평면도가 그대로다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npx jest src/features/houseLike/worldCup.test.ts src/features/noticeDetail/complexMap.test.ts` (수정 전) | 새 시험 5개 실패(이름 규칙 3, 월드컵 제목 1, 카드 평면도 1) |
| `npm test` | 93개 묶음, 1013개 통과 |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |

- 생략·실행 불가 항목과 이유: 앱 화면으로는 보지 않았다(시험으로 확인). 개발 DB에서 코드뿐인 이름이 몇 건인지는 세지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `ce699251`에서 땄다. MR 전에 다시 확인한다.
- 참고: develop에 새 패키지(`expo-haptics` 등)가 들어와 `npm ci`를 다시 했고, 그 전 결과가 남은 `.expo/cache/eslint`(추적하지 않는 캐시) 때문에 `expo lint`가 패키지를 못 찾는다고 해 캐시를 지우고 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험: 주택 상세는 A28을 받기 전 잠깐 코드 이름이 보이다가 바뀐다. 추출에서 처음부터 이름을 받으려면 화면용 이름 칸을 따로 두는 방식(키는 그대로)이 필요하다.
