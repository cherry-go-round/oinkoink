# S15P31A303-345 — 보증금 전환 계산 API(A18) 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-345](https://ssafy.atlassian.net/browse/S15P31A303-345)
- 브랜치: `feat/S15P31A303-345-deposit-conversion-api`
- 완료 기준(티켓):
  - [ ] 매입: 보증금 300만 원 증액 → 월 15,000원 감소가 실제 API로 계산된다
  - [ ] 예외 5종이 각각 맞는 문구로 보인다(전환 기준 미확인 / 전환 대상 아님 / 범위 밖(끝점 고정) / 공고 한도 초과 / 대상 제한 방향)
  - [ ] 전환 기준이 없는 공고에는 계산기가 없다

## 왜 필요한가

198의 보증금 전환 계산기는 목 기준으로 FE가 계산하고, 실 API 모드에서는 숨겨져 있다(`api.ts` `conversion: isMockApi ? … : { rules: [] }`). 11/03 -381로 A18이 머지·배포됐다. 명세는 「계산은 BE, FE에 산식 없음」으로 정했다. 서버가 고를 수 있는 보증금 단계와 그때 월 임대료(`steps`)를 한 번에 주고, FE는 고른 단계를 보여 준다.

## 할 일 — 파일 단위

- `frontend/src/features/announcementDetail/types.ts`
  - A18 응답 타입 `DepositConversionResponse`를 추가한다(`state`, `base`, `directions[]`, `steps[]`, `noticeDate`).
  - 목 계산용 `DepositConversionRule`·`DepositConversionMock`을 지운다.
- `frontend/src/features/announcementDetail/api.ts`
  - `getDepositConversion(noticeId, rentConditionId)`를 추가한다.
  - 주택 상세 화면은 A17 행 중 `conversionAvailable`인 행이 하나라도 있으면, 주택형마다(첫 행) A18을 부른다. 주택 상세 본문과 따로 불러서, A18이 실패해도 임대 조건 표는 보인다.
  - (11/04 구현 중 수정) 처음에는 `conversionAvailable`인 주택형만 부르려 했다. 그러면 전환 조건 없는 주택형의 칩·안내(「44B는 … 없어요」)를 A18 상태로 보일 수 없어, 주택형마다 부르게 바꿨다.
- `frontend/src/features/announcementDetail/components/housing/DepositConversionCard.tsx`: A18 응답으로 다시 그린다.
  - 슬라이더는 `steps` 위를 움직인다. 첫 단계·끝 단계가 최소·최대이고, 기본 단계에서 시작한다. 단위로 나뉘지 않는 끝점도 고를 수 있다.
  - 월 임대료는 고른 단계 값을 쓴다. 「기본보다 월 ○원 줄었어요·늘었어요」는 `base`와의 차로 만든다.
  - 전환율은 방향별로 보인다. 예: 「증액 연 6% · 감액 연 3.5% · 100만 원 단위」.
  - `formulaText`가 있으면 그대로 보인다. 「예상 금액이며 실제 금액과 몇십 원 차이 날 수 있어요」 고지를 붙인다.
  - 「공고일(YYYY.MM.DD) 기준」을 보인다.
  - 끝 단계에서는 「공고 한도 끝이에요」를 보인다(범위 밖·한도 초과 대신, 열린 질문 1).
  - `restricted` 방향에는 「일부 대상은 이 방향으로 전환할 수 없어요」 안내와 근거 열기를 붙인다. 나에게 해당하는지는 판단하지 않는다(명세 1차).
  - `state`가 `AVAILABLE`이 아니면 계산 없이 문구만 보인다.
    - `NO_RULE`: 「{주택형}은 공고문에 전환 조건이 없어요」
    - `RULE_INCOMPLETE`: 「전환 기준을 확인하지 못했어요」
    - `NO_BASE_AMOUNT`: 「공고 미기재 · 공급기관에 확인해 주세요」
- `frontend/src/features/announcementDetail/components/housing/DepositSlider.tsx`: 값 대신 단계 번호로 움직이게 바꾼다.
- `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx`
  - 전환 가능한 행이 하나도 없으면 계산기를 숨긴다.
  - 근거 열기는 A8 `CONVERSION_RULE`로 연다.
- `frontend/src/features/evidence/types.ts`(+ `routeParams.ts`): 공고 근거 대상에 `CONVERSION_RULE`을 더한다. A8은 이미 받는다.
- `frontend/src/features/announcementDetail/labels.ts`: FE 산식(`calculateConvertedRent`·`getRentChangePerStep`)을 지운다. 단계 차이·전환율 표기 함수를 둔다.
- `frontend/src/features/announcementDetail/mocks.ts`, `frontend/src/api/mocks/index.ts`(공용)
  - 목 기준을 A18 응답 모양으로 바꾸고, mock 경로 `GET /notices/:noticeId/rent-conditions/:rentConditionId/conversion`을 추가한다.
  - mock 모드 화면 값은 지금과 같게 둔다. 상태 4종 시나리오를 둔다.
- 단위 테스트(`labels.test.ts`): 단계 차이·전환율 표기·상태 문구.
- 결과 문서: `docs/result/frontend/S15P31A303-345-deposit-conversion-api.md`.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npx expo lint --no-cache`, `npm run format:check`, `npm test`
- 실서버 에뮬레이터 → 공주시 국민임대(단지형) 35·41·42형 주택 상세
  - 계산기가 보이는지
  - 끝 단계 월 임대료가 A17 「최대 전환 시」(예: 35형 증액 1,023만 7,000원 → 6만 6,780원)와 원 단위까지 같은지
- 실서버 → 금액이 없는 호별형(제주·N-282): 계산기가 없거나 「공고 미기재」인지
- mock 모드 → 다산 26A(증액 300만 원 → 월 1만 5,000원 감소)와 상태 4종 시나리오 문구

## 하지 않을 것

- 보증금 직접 입력 칸(열린 질문 1).
- 「대상 제한」이 나에게 해당하는지 판단: 명세 1차는 안내만이다(판정 엔진에 `CONVERSION_RULE` 미포함).
- 전세임대 예상 금액(A19)은 별도 티켓이다.

## 열린 질문

→ 11/04 결정: 1·2·3 모두 추천안대로.

1. **직접 입력**: 명세에는 「직접 입력 → 가장 가까운 단계, 범위 밖이면 끝 단계 고정 + 『공고 한도를 넘어요』」가 있다. 지금 화면(198, Figma `432:513`)은 슬라이더만 있다.
   - 추천: 이번에는 슬라이더만 두고, 끝 단계에서 「공고 한도 끝이에요」를 보인다.
   - 이 경우 티켓의 「범위 밖(끝점 고정)·공고 한도 초과」는 이 한 문구로 충족한다고 결과 문서에 적는다.
   - 직접 입력이 필요하면 범위에 넣는다.
2. **같은 주택형의 여러 행**: 공주시 국민임대는 주택형마다 A17 행이 2개(증액 전환 행·감액 전환 행)다.
   - 추천: 주택형마다 `conversionAvailable`인 첫 행으로 A18을 부른다.
   - 구현 중 실제 응답을 보고, 행마다 결과가 다르면 다시 묻는다.
3. **실서버 매입 기준(300만 원 → 1만 5,000원)**: 지금 실서버 매입 공고(제주·N-282)는 기본 금액이 없어 `NO_BASE_AMOUNT`가 될 것으로 보인다.
   - 추천: 이 기준은 mock과 BE 테스트(-381)로 확인한다.
   - 실서버에서는 공주시(건설) 끝점이 공고 표와 같은지로 대신 확인하고, 결과 문서에 적는다.
