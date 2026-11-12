# S15P31A303-479 — 내 분석 순위 단계 조건 줄에 몇 순위 조건인지 표시

## 1. 머리말

- 티켓: [S15P31A303-479](https://ssafy.atlassian.net/browse/S15P31A303-479)
- 브랜치: `fix/S15P31A303-479-rank-condition-label`
- 계획서: [S15P31A303-479-rank-condition-label.md](../../plan/frontend/S15P31A303-479-rank-condition-label.md)
- 한 줄 요약
  - 순위 단계 조건 줄 이름 앞에 '1순위 · '처럼 순위를 붙였다.
  - (11/06 추가) 1~n순위 막대를 없애고 결과 줄과 설명만 남겼다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/labels.ts` | `getRankConditionName(condition)` 추가. `getRankStepCopy`에서 `ladder`·`levelCount`·`RankLadderCellState` 삭제 |
| `frontend/src/features/announcementDetail/components/ranking/RankStep.tsx` | 조건 줄 이름을 `getRankConditionName`으로. `RankLadder`·`levelCount` 삭제 |
| `frontend/src/features/announcementDetail/components/JourneyArea.tsx` | `RankStep`에 `levelCount`를 넘기지 않음 |
| `frontend/src/features/announcementDetail/components/journey/RankLadder.tsx` | 삭제(다른 곳에서 쓰지 않음) |
| `frontend/src/features/announcementDetail/labels.test.ts` | 순위 조건 이름 테스트 1개, `getRankStepCopy` 호출 인자 정리 |
| Figma `06 최종 Wireframes` | 「내 분석」 구역(`721:755`)의 순위 막대 15곳 숨김. 「순위 미확정」 예시(`792:1292`) 조건 줄에 순위. 비교 시안 구역 `1368:5601` |

## 3. 코드

- **조건 줄 이름**
  - 기존 `getConditionName`(항목 코드 → 비교 칸 → 원문 대상)을 그대로 쓰고, A3 `scope.rank`가 있으면 '<n>순위 · '를 앞에 붙인다.
  - API 변경은 없다. 1단계(신청 자격) 조건 줄은 바꾸지 않았다.
- **막대 없애기(11/06 추가)**
  - 칸이 나뉜 막대가 진행도처럼 읽혀, 1순위가 가장 덜 찬 것처럼 보인다는 의견이 나왔다.
  - 칩·세로 목록·숫자 배지·텍스트 한 줄·계단·세그먼트·눈금 마커·순위별 묶기 시안을 비교했다(Figma `1368:5601`). 사용자는 그림 없이 결과 줄('예상 1순위')과 설명만 남기기로 정했다.
  - 몇 순위까지 있는지는 조건 줄의 '<n>순위 · '로 보인다.
  - `RankLadder` 컴포넌트와 칸 상태 계산을 지웠다. 쓰던 색·크기 토큰은 다른 곳에서도 써서 그대로 둔다.
  - 가점 막대(3단계)는 연속 막대라 그대로다.
- **Figma**
  - 「추가 질문 · 항목별 화면 초안」 구역(`1133:3611`)의 순위 막대 10곳은 다른 작업 구역이라 건드리지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test` | 성공. 455개 통과 |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| 에뮬레이터(실서버 QA 공고 7 → '일반공급 · 청년', 막대 삭제 전) | '순위를 아직 몰라요' 아래 조건 줄이 '1순위 · 거주 지역'(서울특별시), '2순위 · 거주 지역'(미충족), '3순위 · 거주 지역'(미충족)으로 구분됨 |
| 웹 mock(공고 `gh-happy-waitlist-extra`, 우선공급 · 청년, 막대 삭제 후) | 순위 단계가 '예상 1순위' · '제주특별자치도에 거주하는 사람으로 1순위예요.' · '1순위 · 거주 지역 / 제주특별자치도'로만 보이고 막대가 없음. 가점 막대는 그대로 |

- 생략·실행 불가 항목과 이유
  - 막대 삭제 뒤 에뮬레이터는 꺼져 있고 Metro도 내려가 있어 웹 mock으로 확인했다.
  - 빌드(EAS)는 하지 않았다.
- 확인 중 바꾼 실서버 데이터: QA 공고 7의 내 신청 유형을 '우선공급 · 신혼부부'에서 '일반공급 · 청년'으로 바꿨다(재현 조건).
- 최신 기준 브랜치 반영 여부: `origin/develop`(`f23279a`)에서 분리했다. 커밋 승인 뒤 최신 develop으로 rebase하고 검사를 다시 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험
  - QA 공고 7에서 1순위 조건이 충족인데 순위가 미정인 것은, 1단계(자산·예술인 여부)가 아직 정해지지 않았기 때문이다(엔진 응답 그대로).
  - 「추가 질문」 Figma 구역의 순위 막대는 그대로라, 그 화면을 작업할 때 맞춰야 한다.
- 전달 상태: 미커밋. 커밋·rebase·push·MR은 각각 승인이 필요하다.
