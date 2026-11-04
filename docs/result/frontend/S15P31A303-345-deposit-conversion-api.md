# S15P31A303-345 — 보증금 전환 계산 API(A18) 연동

## 1. 머리말

- 티켓: [S15P31A303-345](https://ssafy.atlassian.net/browse/S15P31A303-345)
- 브랜치: `feat/S15P31A303-345-deposit-conversion-api` (develop `7eba126`에서 분리)
- 계획서: [S15P31A303-345 계획](../../plan/frontend/S15P31A303-345-deposit-conversion-api.md)
- 한 줄 요약: 보증금 전환 계산기를 FE 산식에서 A18 응답(서버가 준 단계 `steps`)으로 바꿨다. 실서버 모드에서도 계산기가 보이고, 상태 4종·대상 제한·공고일 기준·근거 열기를 붙였다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | A18 응답 타입(`DepositConversionResponse`·`Direction`·`State`·`Option`). 목 계산 타입(`DepositConversionRule`·`Mock`) 삭제 |
| `frontend/src/features/announcementDetail/api.ts` | `getDepositConversion`(A18), `listDepositConversions`(주택형마다 첫 행으로 A18). 주택 상세 본문에서 목 전환 기준을 뺐다 |
| `frontend/src/features/announcementDetail/components/housing/DepositConversionCard.tsx` | A18 응답으로 다시 그림. 상태별 안내, 방향별 전환율, 대상 제한 안내, 공고일 기준·예상 금액 고지, 한도 끝 문구, 근거 열기 |
| `frontend/src/features/announcementDetail/components/housing/DepositSlider.tsx` | 값·단위 대신 서버 단계(번호) 위를 움직인다. 한도 끝점도 고를 수 있게 금액 비율로 놓음 |
| `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx` | 전환 가능한 행이 있을 때만 A18을 따로 부름(실패하면 그 자리만 다시 시도). 근거는 A8 `CONVERSION_RULE` |
| `frontend/src/features/announcementDetail/labels.ts` | FE 산식(`calculateConvertedRent`·`getRentChangePerStep`) 삭제. 전환율·기준·상태·변화 문구 함수 |
| `frontend/src/features/announcementDetail/labels.test.ts` | 전환 문구 테스트 3개 |
| `frontend/src/features/announcementDetail/mocks.ts` | 목 전환 기준을 A18 응답 모양으로. 구리 단지에 상태 확인용 행 2개(51A 기준 미확인, 59A 조건 없음)를 더함 |
| `frontend/src/api/mocks/index.ts`(공용) | mock 경로 `GET /notices/:noticeId/rent-conditions/:rentConditionId/conversion` |
| `frontend/src/features/evidence/types.ts`·`routeParams.ts`·`mocks.ts` | 공고 근거 대상에 `CONVERSION_RULE` 추가 |

## 3. 코드

- **계산은 BE**: 명세 A18대로 FE에는 산식이 없다. 「기본보다 월 ○원 줄었어요」, 「100만 원 올리면 월 5,000원 줄어요」는 `steps`와 `base`의 차로 만든다.
- **상태 문구**
  - `NO_RULE`: 「○○는 공고문에 전환 조건이 없어요.」
  - `RULE_INCOMPLETE`: 「확인 중」 + 「전환 기준을 확인하지 못했어요. 공고문에서 확인해 주세요.」
  - `NO_BASE_AMOUNT`: 「공고 미기재 · 공급기관에 확인해 주세요.」
- **한도**: 첫·끝 단계에서 「공고 한도 끝이에요」(결정 1). 슬라이더라 범위 밖 입력이 없어, 티켓의 「범위 밖(끝점 고정)·공고 한도 초과」 예외를 이 문구 하나로 충족한다.
- **대상 제한**: 「보증금 감액 전환은 일부 대상만 할 수 있어요」 안내만 한다. 나에게 해당하는지는 판단하지 않는다(명세 1차, 판정 엔진에 `CONVERSION_RULE` 없음).
- **같은 주택형의 여러 행**: 첫 행으로 부른다(결정 2). 실서버 공주시 국민임대 4개 행을 모두 불러 보니 같은 주택형의 두 행은 결과가 같았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npx expo lint --no-cache` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| `npm test` (`frontend/`) | 57개 통과(새 테스트 3개) |
| 에뮬레이터 실서버 · 공주시 국민임대 덕성그린시티빌(35·41형) | 계산기 칩 35·41, 「확인 중 · 전환 기준을 확인하지 못했어요」. A18 응답이 4개 행 모두 `RULE_INCOMPLETE`(임시 로그로 확인 후 삭제) |
| 같은 환경 · 제주 청년 매입임대 | 「공고 미기재 · 공급기관에 확인해 주세요.」(A18 `NO_BASE_AMOUNT`) |
| 같은 환경 · 청년 전세임대 | 전환 가능한 행이 없어 계산기 없음(완료 기준 3) |
| 웹 mock · 다산 26A | 기본 3,120만 원 / 12만 원, 「100만 원 올리면 월 5,000원 줄어요」, 「증액 연 6.0% · 감액 연 3.5% · 100만 원 단위」, 「공고일 2026.10.16 기준」 |
| 같은 환경 · 슬라이더 3,420만 원(300만 원 증액) | 10만 5,000원, 「기본보다 월 1만 5,000원 줄었어요」(완료 기준 1의 매입 기준을 mock으로 확인) |
| 같은 환경 · 슬라이더 끝(4,680만 원) | 4만 2,000원(명세 예 「최대 전환 시」와 같음) + 「공고 한도 끝이에요」 |
| 같은 환경 · 44B / 구리 51A·59A | 「공고 미기재 · …」 / 「확인 중 · 전환 기준을 확인하지 못했어요…」 / 「59A는 공고문에 전환 조건이 없어요.」 |
| 같은 환경 · 구리 46A | 「보증금 감액 전환은 일부 대상만 할 수 있어요」, 「공고문에서 보기」 → 근거 시트 「보증금 전환 · 46A」 |

- 생략·실행 불가 항목과 이유:
  - **실서버로 계산 화면을 보지 못했다.** 실서버 공고 중 A18이 `AVAILABLE`인 행이 없다(공주시 `RULE_INCOMPLETE`, 매입 `NO_BASE_AMOUNT`). 완료 기준 1(매입 300만 원 → 1만 5,000원)은 mock과 BE 테스트(-381)로만 확인했다(결정 3).
  - 공주시 끝점과 공고 표의 원 단위 대조: 위 이유로 하지 못했다.
- 확인용 설정: 로컬 `frontend/.env`(실서버, 커밋 안 함)를 mock 확인 때만 잠시 `EXPO_PUBLIC_USE_MOCK=true`로 바꿨다가 되돌렸다. 실서버 A18 응답은 임시 `console.log`로 받고 지웠다.
- 최신 기준 브랜치 반영 여부: develop `7eba126`에서 분리, 11/04 fetch 기준 develop 변화 없음.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「매입 300만 원 증액 → 월 15,000원 감소가 **실제 API로**」: 실서버에 계산 가능한 공고가 없다. BE가 아래 불일치를 고치거나 계산 가능한 공고가 들어오면 확인한다.
- BE 확인 필요(-381 홍석호님)
  - A17 `conversionAvailable: true`인데 A18이 `RULE_INCOMPLETE`·`NO_BASE_AMOUNT`다.
    - 공주시: 공고 표에 「최대 전환 시」와 이율(6%·3.5%)이 있는데 기준 미확인이다.
    - 제주: 월 임대료가 null인데 A17은 전환 가능이다.
  - 명세상 `conversionAvailable`은 「전환 기준이 있고 기본 금액이 `PRESENT`일 때 true」라 두 API가 어긋난다.
- mock 변경: 다산 감액 이율이 6%에서 3.5%로 바뀌어, 기본보다 낮은 보증금의 월 임대료가 이전 화면과 다르다(명세 예와 맞춤). 구리 단지 임대 조건 표에 51A·59A 행이 늘었다.
- 공용 코드(`api/mocks/index.ts`)와 근거 쪽(`features/evidence`, -321 은진님 범위)을 바꿨다.
- 전달 상태: 커밋·push·MR 전. Jira 345 진행 중.
