# S15P31A303-328 — 임대조건 금액 칸 「없음」 표시 바로잡기

## 1. 머리말

- 티켓: [S15P31A303-328](https://ssafy.atlassian.net/browse/S15P31A303-328) (진행 중, 후속 수정)
- 브랜치: `fix/S15P31A303-328-rent-amount-display` (develop `9288a8a`에서 분리)
- 계획서: [S15P31A303-328 금액 칸 표시 계획](../../plan/frontend/S15P31A303-328-rent-amount-display.md)
- 한 줄 요약: 값이 있다는데 금액이 빈 칸을 모두 「없음」으로 그리던 규칙을 바꿨다. 이제 전세 월세만 「없음」이고, 시세 비율이 있으면 그 표기를, 그 밖은 「확인 중」과 안내 줄을 보인다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/labels.ts` | `getRentAmountText(row, field)`: 행의 `rentStructure`·`marketRateRatio`로 빈 금액 칸을 표시. `listRentRowNotes(row)`: 안내 줄 조립(미확인 안내, 칸에 안 보인 시세 비율, 금액 기준 단서) |
| `frontend/src/features/announcementDetail/components/housing/HouseTypeCard.tsx` | 위 두 함수 사용. 안내 줄 조립을 `labels.ts`로 옮김 |
| `frontend/src/features/announcementDetail/labels.test.ts` | 금액 칸·안내 줄 테스트(행 생성 도우미 `createRentRow`) |

## 3. 코드

- **빈 금액 칸 규칙**: 값 상태가 `PRESENT`인데 금액이 null일 때만 바뀐다. 값 상태가 따로 있으면(공고 미기재 등) 지금처럼 상태 문구를 보인다.
  - 전세(`rentStructure: JEONSE`)의 월 임대료 → 「없음」(구조상 없음)
  - 시세 비율(`marketRateRatio.sourceText`)이 있으면 → 그 원문 표기. 예: 「시중 시세의 40%」(명세 A17 「호별형에서 금액 대신」)
  - 그 밖 → 「확인 중」 + 「금액을 확인하지 못했어요. 공고문에서 확인해 주세요.」(`UNVERIFIED`와 같은 표시)
- **안내 줄**: 시세 비율을 금액 칸에 보였으면 안내 줄에서 빼서 두 번 나오지 않게 했다. 금액 칸에 안 보였으면(금액이 다 있는 행) 지금처럼 안내 줄에 둔다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` (`frontend/`) | 통과 |
| `npx expo lint --no-cache` (`frontend/`) | 통과 |
| `npm run format:check` (`frontend/`) | 통과 |
| `npm test` (`frontend/`) | 54개 통과(새 테스트 포함) |
| 에뮬레이터 실서버 · 제주 청년 매입임대(호별형) 주택 상세 | 1순위 「100만 원 / 시중 시세의 40%」, 2·3순위 「200만 원 / 시중 시세의 50%」. 원문 「시중 시세 40%~50% 수준」과 같음 |
| 같은 환경 · N-282 매입임대(호별형, 금액 모두 null) | 보증금·월 임대료 「확인 중」 + 미확인 안내 + 「첨부 공급가능주택 목록 참조」 단서 |
| 같은 환경 · 청년 전세임대(물색형) 수도권 | 두 번째 행 「100만 원 / 확인 중」 + 미확인 안내 + 이자 설명. 첫 행 「공고 미기재」는 그대로 |
| 같은 환경 · 공주시 국민임대(단지형) | 35·41·42형 금액이 이전과 같음(523만 7,000원 / 9만 1,780원 등) |
| 웹 mock 모드 · 다산역 행복주택 주택 상세 | 이전과 같음(26A·36A 금액, 44B 「공고 미기재」와 안내 줄) |

- 실서버 응답은 확인용 임시 로그(`console.log`)로 받아 보고 지웠다. 커밋에 들어가지 않는다.
- 확인용 설정: 로컬 `frontend/.env`(실서버, 커밋 안 함)를 mock 확인 때만 잠시 `EXPO_PUBLIC_USE_MOCK=true`로 바꿨다가 되돌렸다.
- 최신 기준 브랜치 반영 여부: develop `9288a8a`에서 분리. origin/develop이 `682616c`로 바뀌어 push 전에 rebase한다.

## 5. 남은 것·위험

- 328 완료까지 남은 것:
  - 공주시 국민임대(단지형) 금액을 공고 PDF와 원 단위로 대조. LH 페이지 표는 「공고문 확인」만 보인다.
  - 단지형 면적·모집호수: 실서버 응답의 `exclusiveAreaM2`·`units`가 모두 null이다. 원문은 35.856㎡·40.896㎡·42.54㎡, 금회 공급 100·20·50세대다. BE 데이터가 채워지면 확인한다.
- BE·데이터 쪽에 요청할 것(이번 수정 범위 밖):
  - 금액이 비었는데 `PRESENT`로 보낸다. 명세상 `UNVERIFIED` 등이어야 한다.
  - 물색형 전세임대가 `SUPPORT_LIMIT` 행 하나와 `lookupTables` 구조로 오지 않는다.
  - `amountBasisNote`에 「이 입력에 없음」 같은 추출 메모가 섞여 사용자에게 보인다.
- FE 남은 범위: 물색형 지원 한도 카드(`lookupTables` 표)는 328에서 범위 밖으로 남긴 부분이다.
- 전달 상태: 커밋·push·MR 전. Jira 328 진행 중.
