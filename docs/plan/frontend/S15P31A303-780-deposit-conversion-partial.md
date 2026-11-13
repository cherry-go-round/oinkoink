# S15P31A303-780 — [FE][NTC] 보증금 전환 부분 결과 반영하고 금액 상자 단서 줄 빼기

## 티켓·완료 기준

- 티켓: [S15P31A303-780](https://ssafy.atlassian.net/browse/S15P31A303-780)
- 브랜치: `feat/S15P31A303-780-deposit-conversion-partial` (`origin/develop` f78e4c4f에서 분리)
- 완료 기준:
  - [ ] `DepositConversionResponse.incompleteDirections`, `RentConditionRow.minConversion` 타입 추가. mock에 한 방향만 미확정인 주택형 하나
  - [ ] 계산 가능(AVAILABLE)인데 `incompleteDirections`가 있으면 막대 아래에 「감액(증액) 전환은 공고문에서 확인해 주세요」 한 줄
  - [ ] 기본 보증금이 막대 맨 끝이면 「기본」 글자가 「최소」·「최대」와 겹치지 않음
  - [ ] `listRentRowNotes`가 `amountBasisNote`를 내지 않음. 시세 비율 단서는 그대로
  - [ ] (11/13 구현 중 추가) 금액 아래 값 상태 문장(「공급기관이 금액을 따로 알려 줘요」 등)도 내지 않음. 상태는 금액 칸 상태어로만
  - [ ] (11/13 구현 중 추가) 보증금 전환을 계산할 수 없으면(규정 없음·기준 미확인·기본 금액 없음·불러오는 중·실패) 빈 막대·안내 문장 없이 칸째 뺌
  - [ ] 웹 mock(375)에서 양방향·증액만·전환 불가·단서 줄 없음을 Figma와 대조

크기: 보통. 컴포넌트 2개·라벨 함수·타입·mock, 테스트 보강.

> 11/13 범위 변경: 사용자가 금액 상자 문구가 많다고 지적해, 값 상태 문장 제거와 전환 불가 시 칸 제거를 이 티켓에 더했다. Figma 화성 동탄 16A 시안의 빈 막대 칸도 숨겼다.

## 왜 필요한가

- BE -755가 A18을 방향별로 계산해 한 방향만 확정된 공고도 `AVAILABLE`로 내린다. 지금 화면은 `steps`만 그려서 증액 막대만 보이고, 감액을 확인하지 못했다는 말이 없다. BE 결과 문서가 이 안내를 FE 후속으로 적었다.
- 증액만 있으면 기본 보증금이 막대 맨 왼쪽이라 떠 있는 「기본」 글자가 「최소」와 겹친다(감액만이면 「최대」와).
- A17 행의 `amountBasisNote`(「청년 소득없음」「가군(…) 공급형 26m²」)는 공고 원문 단서라 뜻이 안 통하고 Figma 확정 금액 상자(`2167:5231`)에 없는 줄이다(11/13 사용자 지적).

## Figma(먼저 반영함)

- 06 주택 상세 「NTC-05·06 주택 상세 · 확정」 섹션 오른쪽에 「임대 조건 상자 · 증액만 확정 (시안)」 `2305:485`를 두었다.
  - 기본 눈금·손잡이가 막대 맨 왼쪽. 왼쪽 라벨이 「최소」 대신 「**기본** / 3,120만」(기본은 Bold), 떠 있는 「기본」 없음. 오른쪽은 「최대 / 4,680만」.
  - 라벨 아래 안내 줄 「감액 전환은 공고문에서 확인해 주세요.」(Caption/12 Regular, text/secondary. 기존 안내 줄과 같은 모양).
- 금액 아래 단서 줄은 Figma에 원래 없어 바꿀 것이 없다.

## 할 일 — 파일 단위

- `frontend/src/features/noticeDetail/types.ts`: `DepositConversionResponse.incompleteDirections: DepositConversionDirection['direction'][]`, `RentConditionRow.minConversion: { deposit, monthlyRent } | null`(주석에 -755·-754 뜻).
- `frontend/src/features/noticeDetail/mocks.ts`: 행 변환에 `minConversion`(값은 null, 다산 26A·36A는 감액 끝 값). `MockConversionRule`에 `incomplete?: direction[]`. 다산 36A를 「증액 확정 · 감액 미확정」으로 바꿔 `findMockDepositConversion`이 `incompleteDirections: ['DEPOSIT_DECREASE']`와 증액 단계만 내리게. 그 밖은 `incompleteDirections: []`.
- `frontend/src/features/noticeDetail/labels.ts`:
  - `listRentRowNotes`에서 `row.amountBasisNote` 제거.
  - `getIncompleteDirectionText(conversion)`: `AVAILABLE`이고 `incompleteDirections`에 `DEPOSIT_DECREASE`면 「감액 전환은 공고문에서 확인해 주세요.」, `DEPOSIT_INCREASE`면 「증액 전환은 …」, 없으면 null.
- `frontend/src/features/noticeDetail/components/housing/RentAmountBox.tsx`: 계산 가능할 때 막대 아래에 위 문구를 기존 `note` 스타일로. 계산 불가 안내와 같은 자리.
- `frontend/src/features/noticeDetail/components/housing/DepositSlider.tsx`: `baseIndex`가 0이면 왼쪽 라벨을 「기본(Bold) / 금액」으로, 마지막이면 오른쪽 라벨을 그렇게 하고 떠 있는 「기본」과 눈금은 두지 않는다. 가운데면 지금처럼.
- 테스트: `labels.test.ts`(단서 줄 제거·미확정 방향 문구), `RentAmountBox.test.tsx`(증액만일 때 안내 줄, 「최소」 대신 「기본」), `RentConditionRow` 리터럴을 쓰는 `likeEntry.test.ts`·`housingTypes.test.ts`·`labels.test.ts`·`RentAmountBox.test.tsx`에 `minConversion: null`.
- `docs/result/frontend/S15P31A303-780-deposit-conversion-partial.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `frontend`에서 CI와 같은 순서로 `npm run lint`(환경 문제면 `npx eslint --no-cache src`), `npm run format:check`, `npm run typecheck`, `npm test` 각 1회.
- 화면 → 내장 브라우저 `frontend-web-mock-8085`(375 폭)에서 다산역 행복주택 주택 상세: 26A(양방향, Figma `2167:5231`), 36A(증액만 + 안내 줄, Figma `2305:485`), 구리 46A·51A 등에서 금액 아래 단서 줄이 없는지. 캡처는 결과 문서에 글로 남긴다.
- `--android` 미리 보기는 쓰지 않는다.

## 하지 않을 것

- 방향별 전환율·한도·대상 제한(`restricted`)·산식 원문은 지금 화면 설계(-744)대로 보이지 않는다. 바꾸지 않는다.
- A17 `maxConversion`·`minConversion`을 화면에 보이지 않는다(타입만 맞춘다).
- 「전환 기준을 확인하지 못했어요」(RULE_INCOMPLETE) 등 기존 상태 문구는 그대로.
- 슬라이더 모양·동작(눈금·진동·두 줄 라벨)은 끝 라벨 치환 외에 바꾸지 않는다.

## 열린 질문

- 없음. 안내 문구는 BE 결과 문서의 예시 「감액 전환은 공고문에서 확인」을 존댓말로 썼다.
