# S15P31A303-822 — 원문 대조에서 찾은 화면 표시 문제 고치기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-822
- 브랜치: `fix/S15P31A303-822-screen-display-fixes` (`origin/develop` 3e4ea3b8에서 땄다)
- 계획서: [S15P31A303-822-screen-display-fixes.md](../../plan/frontend/S15P31A303-822-screen-display-fixes.md)
- 한 줄 요약: -817 화면 문제 항목마다 원인을 가르고(계획서 「원인 가르기」 표), FE 원인 5가지를 고쳤다. 추출·BE 원인은 두었다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/noticeDetail/labels.ts` | 기준 금액이 `null`이면 기준표 이름(없으면 원문 조건), 끝 날짜만 있는 일정은 「…까지」, 원문 한 줄이 코드 둘로 온 일정 합치기(`removeDuplicateScheduleEvents`) |
| `frontend/src/features/noticeDetail/types.ts` | `Comparison.threshold.value`에 `null` 추가 |
| `frontend/src/features/noticeDetail/complexMap.ts` | `findComplexForUnit`에 지역 인자. 하나뿐인 단지로 넘어갈 때 주소에 모집단위 시·군·구가 없으면 고르지 않음(`isInRegion`) |
| `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx` | 이름이 빈 모집단위도 이어진 단지를 찾고 그 이름을 씀, 지역을 넘김 |
| `frontend/src/features/noticeDetail/components/housing/HousingTab.tsx`·`housingTabList.ts` | 지역을 넘김 |
| `labels.test.ts`·`complexMap.test.ts` | 아래 경우 테스트 |

## 3. 코드

- **원인 가르기.** 11/19 배포 사이트에서 로그인한 상태로 API를 읽어(A1·A3·A5·A14~A18·A28) 항목마다 응답을 확인했다. FE로 고칠 5가지는 고치기 전 화면에서도 그대로 보이는 것을 확인했다.
  - 845 신청 자격 「부모 소득」 줄 → 「공고 기준 null 이하」
  - 839 일정 「예비입주 적격자 발표」 → 「날짜 미확인」(응답 끝 날짜 2027-02-24)
  - 20900 일정 「신청접수 및 서류제출 · 현장·방문」 두 줄
  - 20900 김포시 구래동(더럭스나인) 주택 상세 → 포천 주소, 포천 출발 출퇴근 시간
  - 932 주택 상세 → 「주택 정보」, 위치 영역 없음(목록 카드는 단지 이름이 나옴)
- **기준 금액 `null`.** 기준표에서 금액을 찾지 못한 응답이다. 금액 없이 「2025년 도시근로자 가구원수별 월평균 소득 (70%) 이하」처럼 기준 이름을 쓴다. 기준 이름도 없으면 원문 조건을 쓴다.
- **일정 합치기.** 원문 이름이 있고 날짜·상태·원문 날짜·조건·신청 구분·모집 구분·대상이 모두 같을 때만 앞의 것을 남긴다. 원문 이름이 없는 일정은 합치지 않는다.
- **하나뿐인 단지.** 이름이 하나도 안 맞을 때 공고 단지가 하나뿐이면 그 단지를 쓰던 규칙은 둔다. 다만 모집단위 지역의 마지막 이름(「경기도 김포시」 → 「김포시」)이 단지 주소에 없으면 고르지 않는다. 지역이나 주소를 모르면 지금처럼 고른다.
- **빈 이름 모집단위.** 서버가 이은 단지(`complexIndex`)가 있으면 이름이 비어도 그 단지를 찾는다. 화면 이름은 `getUnitDisplayName`이 단지 이름을 돌려준다. 단지도 없으면 지금처럼 「주택 정보」다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 고치기 전 배포 사이트 화면(위 3절) | 5가지 모두 문제 확인 |
| `npx jest src/features/noticeDetail` | 375개 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npm run typecheck` | 통과 |
| `npm test` | 113개 묶음 1284개 통과 |

- 생략·실행 불가 항목과 이유
  - 고친 뒤 화면: 로컬 웹은 CORS로 실 API를 부르지 못한다. develop 배포 뒤 같은 공고(845·839·20900·932)에서 확인해야 한다
  - BE 검사: BE를 바꾸지 않아 돌리지 않았다
- 최신 기준 브랜치 반영 여부: `origin/develop` 3e4ea3b8 위에서 작업·검사한 뒤 514bc311(AI 파일만 바뀜)로 rebase했다

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「고친 항목은 해당 공고 화면에서 원문과 같게 나오는지 확인한다」: 배포 뒤 확인
- 이번에 두는 것(계획서 「원인 가르기」 표)
  - BE 후속: A1 유형 이름 칸(「기타 유형」), A18 `RULE_INCOMPLETE` 원인 확인(보증금 전환 영역 없음)
  - 추출: 모집호수에 건설호수, 843 증액분을 끝점 칸에 넣음, 992 31A 주택형 빈 칸, 992 우선공급 5%, 311962 가점 단계, 932 「소득 ≥ 0」 규칙
  - 의도된 표시: 「부모 소득」 이름
- 위험: 지역 비교는 주소 글자에 시·군·구 이름이 있는지만 본다. 주소가 옛 이름이거나 축약이면 위치를 숨길 수 있다(잘못된 위치를 보이는 것보다 낫다고 봤다)
