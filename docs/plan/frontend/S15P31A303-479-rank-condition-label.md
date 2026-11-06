# S15P31A303-479 — 내 분석 순위 단계 조건 줄에 몇 순위 조건인지 표시

## 티켓·완료 기준

- 티켓: [S15P31A303-479](https://ssafy.atlassian.net/browse/S15P31A303-479)
- 브랜치: `fix/S15P31A303-479-rank-condition-label`
- 완료 기준:
  - [ ] 순위 조건 줄마다 몇 순위 조건인지 보인다(예: '1순위 · 거주 지역')
  - [ ] 순위를 모를 때 막대 표시가 명세 A5·Figma와 맞는지 확인하고, 다르면 맞춘다
  - [ ] 단위 테스트와 실서버 QA 공고 7로 확인한다
  - [ ] (11/06 추가) 순위 단계에서 1~n순위 막대를 없애고 결과 줄('예상 n순위'·'순위를 아직 몰라요')과 설명만 남긴다

## 왜 필요한가

- `RankStep`이 순위 조건 줄 이름을 `getConditionName`(항목 이름)으로만 만든다. 순위마다 같은 항목(거주 지역)이 조건이면 '거주 지역 충족 / 거주 지역 정보 필요 / 거주 지역 미충족'처럼 같은 이름 세 줄이 된다.
- 그래서 '충족인데 왜 순위를 모르지?'로 읽힌다. 실서버 QA 공고 7 → '일반공급 · 청년'에서 재현된다.
- 조건마다 순위는 A3 `scope.rank`에 이미 있다.

## 막대 확인 결과

순위를 모를 때(`UNDETERMINED`) 지금은 막대 세 칸이 모두 빈 칸(회색)이다.

- Figma 「히어로 카드·순위·가점 상태 모음」 B(`792:1292`)도 세 칸 모두 회색이다.
- 명세 A5에는 이 상태의 막대 규칙이 따로 없다.

디자인과는 같다. 그런데 칸이 나뉜 막대가 진행도처럼 읽혀, 1순위가 가장 덜 찬 것처럼 보인다는 의견이 나왔다.

- 11/06에 대안 시안을 비교했다. Figma 「내 분석 · 순위 표시 시안 (막대 vs 칩 · 11/06)」 `1368:5601`의 칩·세로 목록·숫자 배지·텍스트 한 줄·계단·세그먼트·눈금 마커·순위별 묶기.
- 사용자는 그림을 모두 빼고 결과 줄과 설명만 남기기로 정했다.
- 순위가 몇 개까지인지는 조건 줄의 '<n>순위 · '로 알 수 있다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/labels.ts`
  - `getRankConditionName(condition)`을 더한다. `scope.rank`가 있으면 '<n>순위 · <조건 이름>', 없으면 조건 이름만.
- `frontend/src/features/announcementDetail/components/ranking/RankStep.tsx`
  - 순위 조건 줄 이름을 `getRankConditionName`으로 바꾼다. [입력하기] 줄과 결과 배지 줄 모두.
- `frontend/src/features/announcementDetail/labels.test.ts`
  - 순위가 있는 조건, 없는 조건.
- Figma `06 최종 Wireframes` · 「히어로 카드·순위·가점 상태 모음」 B(`792:1292`)
  - 조건 줄 이름에 순위를 붙인 모양으로 맞춘다.
- (11/06 추가) 막대 없애기
  - `RankStep.tsx`: `RankLadder`를 그리지 않는다.
  - `journey/RankLadder.tsx`: 다른 곳에서 쓰지 않아 지운다.
  - `labels.ts`: `getRankStepCopy`의 `ladder`와 `RankLadderCellState`, `levelCount` 인자를 지운다. 부르는 곳도 맞춘다.
  - Figma: 순위 막대(`Rank Ladder · 1~3순위`)가 있는 내 분석 화면에서 막대를 숨긴다. 비교 시안 구역 `1368:5601`은 기록으로 남긴다.
- `docs/result/frontend/S15P31A303-479-rank-condition-label.md` — 결과

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`
- 에뮬레이터(실서버) QA 공고 7 → '일반공급 · 청년' → 2단계 순위 → 조건 줄이 '1순위 · 거주 지역 / 2순위 · 거주 지역 / 3순위 · 거주 지역'으로 구분되는지
- 예상 순위가 나오는 공고(가능하면) → 내 순위·확인 중인 더 높은 순위 줄에도 순위가 붙는지

## 하지 않을 것

- 가점 막대(3단계): 연속 막대라 진행도로 읽혀도 맞는 의미라 그대로 둔다.
- 판정 결과(순위 미정 이유) 자체: 엔진 응답 그대로 둔다.
- 신청 자격(1단계) 조건 줄.

## 열린 질문

- 없음
