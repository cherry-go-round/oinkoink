# S15P31A303-793 — 주택 상세에서 같은 주택형의 조건별 금액을 고를 수 있게 하기

## 티켓·완료 기준

- 티켓: [S15P31A303-793](https://ssafy.atlassian.net/browse/S15P31A303-793)
- 브랜치: `fix/S15P31A303-793-condition-rent-rows`
- 완료 기준:
  - [ ] 한 주택형 탭에 조건이 다른 행이 여럿이면 조건을 골라 금액을 볼 수 있다. 내 조건(TRUE) 행이 있으면 그 행이 먼저 골라져 있다
  - [ ] 조건 이름을 읽을 수 있게 보인다(예: `GROUP=GA`·`GROUP=가` → 「가」군). 모르는 키는 값을 그대로 보인다
  - [ ] 보증금 전환이 고른 행의 값으로 나온다(행마다 A18)
  - [ ] 인제서화 32A에서 가군·나군 금액과 전환 범위가 공고와 맞는지 화면으로 확인한다
  - [ ] typecheck·lint·format:check·test, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

- 주택 상세의 주택형 탭은 A17 행을 하나만 보인다(`housingTypes.ts` `pickRow`). 같은 주택형에 조건이 다른 행이 여럿이면, 내 조건 판정이 없을 때(`appliesToMe` null) 첫 행만 보이고 나머지는 화면 어디에도 없다.
- 보증금 전환(A18)도 주택형 이름마다 첫 행 하나로만 부른다(`api.ts` `listDepositConversions`).
- 예: 인제서화 고령자복지주택(`N-LH-2015122300021032`) 32A의 A17 응답
  - 가군(`GROUP=가`): 보증금 310.6만, 월 6.2만, 전환 210.6만~910.6만
  - 나군(`GROUP=나`): 보증금 1,385.9만, 월 13.8만, 전환 485.9만~2,985.9만
  - 화면에는 가군만 보인다. 나군에 해당하는 사람에게 4배 낮은 금액이 보인다.
- 11/14 서버의 공개 차수에서 같은 주택형에 조건이 다른 공통 행이 여럿인 곳은 공고 33건, 주택형 70개다.

| 조건 키 | 주택형 수 |
| --- | ---: |
| `GROUP=GA`·`GROUP=NA` | 31 |
| `INCOME=LE50`·`INCOME=GT50_LE100` | 16 |
| `INCOME=ABSENT`·`INCOME=PRESENT` | 9·8 |
| `TARGET=…`(산단근로자, 청년(소득有) 등) | 4 |
| `BAND=1`~`6`, `CONVERSION=…`, `GROUP=가`·`나`, `INCOME_TIER=…` | 2~3 |

- 조건 키는 추출 지시가 예시만 주는 자유 문자열이다(`RANK=1`, `INCOME=PRESENT`). 그래서 같은 가군도 `GA`와 `가`로 갈린다.

## 핵심 결정

| 항목 | 정한 것 | 근거 |
| --- | --- | --- |
| 조건 고르기 | 주택형 탭 아래, 금액 상자 위에 작은 칩 줄을 둔다. 탭의 행 가운데 조건 키가 둘 이상일 때만 보인다 | 탭(주택형)과 조건은 다른 축이다. 행이 하나뿐인 대부분의 공고는 지금과 같다 |
| 처음 골라진 칩 | 지금 `pickRow`가 고르는 행 | 내 조건(TRUE) 행이 먼저인 779의 순서를 그대로 쓴다 |
| 칩 이름 | 알려진 키는 사람 말로 바꾼다. 모르는 키는 `=` 뒤 값을 보인다 | 키가 자유 문자열이라 모두 맞출 수 없다. 빈 칩보다 원래 값이 낫다 |
| 보증금 전환 | 전환 가능한 행마다 A18을 부르고, 고른 행의 `rentConditionId`로 찾는다 | 지금은 주택형 이름당 하나라 나군 전환이 없다. 호출 수는 행 수만큼 는다(대부분 1~2개, 최대 `BAND` 6개) |
| 탭을 바꾸면 | 그 탭의 처음 칩으로 돌아간다 | 지금 탭을 바꿀 때 보증금 전환이 「기본」으로 돌아가는 것과 같다 |

계획 점검(11/14):

| 확인한 것 | 결과 | 계획에 넣은 것 |
| --- | --- | --- |
| 내 조건이 아닌 행(FALSE) | 찜(`likeEntry.ts`)은 FALSE 행을 뺀다 | 칩에서도 FALSE 행은 뺀다. 빼고 나서 조건이 하나만 남으면 칩 줄을 두지 않는다 |
| 같은 조건 키의 행이 여럿 | 이 신청 구분 행과 공통 행이 같은 키로 있을 수 있다 | 조건 키로 묶고, 키마다 `pickRow`로 한 행을 고른다 |
| 칩을 바꿀 때 | 금액 상자는 탭 키로 다시 그려 보증금 전환을 「기본」으로 돌린다 | 상자 key에 고른 행 id를 넣어, 칩을 바꿔도 「기본」으로 돌아가게 한다 |
| 보증금 전환 목록을 쓰는 곳 | `listDepositConversions`·`findGroupConversion`은 주택 상세만 쓴다 | 바꿔도 다른 화면에 영향이 없다 |
| 찜 시트 | `pickRow`를 같이 쓴다 | `pickRow`는 바꾸지 않는다. 찜 시트 금액은 지금과 같다 |

알려진 키 이름(처음 판):

| 키 | 칩 이름 |
| --- | --- |
| `GROUP=GA`·`GROUP=가` / `NA`·`나` | 「가」군 / 「나」군 |
| `INCOME=PRESENT` / `ABSENT` | 소득 있음 / 소득 없음 |
| `INCOME=LE50` / `GT50_LE100` | 소득 50% 이하 / 소득 50% 초과 100% 이하 |
| `RANK=1` / `RANK=2,3` | 1순위 / 2·3순위 |
| `BAND=n` | n구간 |
| 그 밖 | `=` 뒤 값(밑줄은 띄어쓰기). 쉼표로 이은 조건은 ` · `로 잇는다 |

## 할 일 — 파일 단위

- `frontend/src/features/noticeDetail/labels.ts`: `getRentConditionLabel(key)` — 조건 키를 칩 이름으로 바꾼다.
- `frontend/src/features/noticeDetail/housingTypes.ts`
  - `listConditionRows(group)`: 탭의 행 가운데 조건 키가 다른 행 목록. 키가 하나뿐이면 빈 목록
  - `findGroupConversion`: 고른 행의 `rentConditionId`로 먼저 찾고, 없으면 지금처럼 이름으로 찾는다.
- `frontend/src/features/noticeDetail/api.ts` `listDepositConversions`: 주택형 이름당 첫 행 대신 전환 가능한 행마다 부르고, 옵션에 `rentConditionId`를 담는다.
- `frontend/src/features/noticeDetail/types.ts` `DepositConversionOption`: `rentConditionId` 칸
- `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx`: 고른 조건 행 상태. 칩 줄을 두고, 금액 상자·근거·전환에 고른 행을 넘긴다.
- `frontend/src/features/noticeDetail/components/housing/`의 새 칩 컴포넌트(이름은 기존 칩 컴포넌트 이름을 따른다)
- 테스트: `labels.test.ts`(키 이름), `housingTypes.test.ts`(조건 행 목록·전환 찾기), `api` 테스트가 있으면 행마다 부르는지

## 검증 — 단계 → 확인 방법

- 단위: `frontend/`에서 `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`. 이 맥에는 `node_modules`가 없어 먼저 `npm ci`를 한다(내려받기, 확인받고 진행).
- 화면: 웹(`npm run start -- --web`)을 서버 API에 붙여 인제서화 32A를 연다. 가군·나군 칩, 금액, 전환 최소·최대가 위 A17 값과 맞는지 본다. 칩이 없는 공고(행 하나) 하나도 같이 본다.

## 하지 않을 것

- 판정이 가군·나군 해당 여부를 계산하게 하기(`appliesToMe`를 채우는 일). AI·BE 판정 쪽이다.
- 추출 지시에서 조건 키 이름 맞추기(`GA`·`가`를 하나로)
- 찜 시트(`houseLike/likeEntry.ts`)의 행 고르기. 찜은 주택형 단위라 이번 화면과 따로 본다.
- 주택 탭 카드(목록)의 금액 표시

## 열린 질문

- 칩 줄 모양: 시안이 없다. 주택형 탭보다 작은 회색 칩(선택은 진하게)으로 두려 한다. 예원님 시안이 따로 있어야 하면 알려 달라.
