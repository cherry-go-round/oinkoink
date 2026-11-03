# S15P31A303-328 — 임대조건 금액 칸 「없음」 표시 바로잡기

## 티켓·완료 기준

- 티켓: [S15P31A303-328](https://ssafy.atlassian.net/browse/S15P31A303-328) (진행 중, 후속 수정)
- 브랜치: `fix/S15P31A303-328-rent-amount-display`
- 완료 기준(이번 범위):
  - [ ] 금액이 비어 있을 때 전세(`JEONSE`)만 「없음」으로 보인다
  - [ ] 호별형처럼 시세 비율(`marketRateRatio`)이 있으면 금액 칸에 「시중 시세의 40%」가 보인다
  - [ ] 그 밖에 금액이 비어 있으면 「확인 중」과 「금액을 확인하지 못했어요. 공고문에서 확인해 주세요.」가 보인다
  - [ ] 금액이 있는 단지형 행(공주시 국민임대)은 지금과 같다

## 왜 필요한가

11/03 실서버 확인에서 제주 청년 매입임대(호별형)와 청년 전세임대(물색형)의 월 임대료가 「없음」으로 보였다. 원문은 「시중 시세의 40~50%」, 「첨부 주택내역 참조」, 「지원금의 연 1.2~2.2% 이자」다.

원인은 두 가지다.

- BE가 금액이 비어 있어도 값 상태를 `PRESENT`로 보낸다.
- FE `getRentAmountText`가 「`PRESENT` + 금액 null」을 전세의 월 임대료로 가정해 「없음」으로 그린다. `rentStructure`·`marketRateRatio`는 보지 않는다.

BE가 값 상태를 고쳐도 FE가 원문과 반대 뜻을 보이지 않도록 FE 규칙을 먼저 바로잡는다. 명세 A17은 「호별형에서 금액 대신 `marketRateRatio`」, 「미확인(주택목록 PDF 등) → 확인 중」으로 정해 두었다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/labels.ts`
  - `getRentAmountText(row, amount)`로 바꾼다. 행의 `valueStatus`·`rentStructure`·`marketRateRatio`를 본다.
  - 금액이 null인 `PRESENT` 행의 처리 순서: 전세 → 「없음」, 시세 비율 있음 → 원문 표기(`sourceText`), 그 밖 → 「확인 중」.
  - 안내 줄 함수가 같은 경우에 「금액을 확인하지 못했어요. 공고문에서 확인해 주세요.」를 준다.
- `frontend/src/features/announcementDetail/components/housing/HouseTypeCard.tsx`
  - 바뀐 함수를 쓴다.
  - 시세 비율을 금액 칸에 보였으면 안내 줄에서 같은 문구를 빼서 두 번 나오지 않게 한다.
- `frontend/src/features/announcementDetail/labels.test.ts`: 위 세 경우와 기존 경우(금액 있음, 값 상태 문구)의 테스트.
- 결과 문서: `docs/result/frontend/S15P31A303-328-rent-amount-display.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npx expo lint --no-cache`, `npm run format:check`, `npm test`
- 실서버 에뮬레이터 → 제주(시세 40%·50%), N-282 매입임대(확인 중), 공주시 국민임대(금액 그대로)의 주택 상세
- mock 모드 → 기존 주택 상세 화면이 그대로인지

## 하지 않을 것

- 물색형 지원 한도 카드(`lookupTables` 표): 328에서 범위 밖으로 남긴 부분이라 따로 다룬다.
- 단지형 면적·모집호수가 null로 오는 문제, `PRESENT` 값 상태 문제, 추출 메모 노출, 전세임대 일정 분류: BE·데이터 쪽 요청으로 정리한다.
- 공주시 단지형 금액의 공고 PDF 원 단위 대조: 이 수정과 별개로 328 완료 확인 때 한다.

## 열린 질문

- 없음. 규칙은 11/03 「FE 수정 진행」으로 정했다(전세만 「없음」, 시세 비율 표시, 그 밖 「확인 중」).
