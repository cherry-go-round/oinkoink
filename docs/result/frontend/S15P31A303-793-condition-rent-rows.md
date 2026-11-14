# S15P31A303-793 — 주택 상세에서 같은 주택형의 조건별 금액을 고를 수 있게 하기

## 1. 머리말

- 티켓: [S15P31A303-793](https://ssafy.atlassian.net/browse/S15P31A303-793)
- 브랜치: `fix/S15P31A303-793-condition-rent-rows`
- 계획서: [S15P31A303-793-condition-rent-rows.md](../../plan/frontend/S15P31A303-793-condition-rent-rows.md)
- 한 줄 요약: 한 주택형에 조건(가군·나군, 소득 구간 등)마다 금액이 다른 행이 여럿이면, 탭 아래 칩으로 골라 금액과 보증금 전환을 본다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `frontend/src/features/noticeDetail/labels.ts` | `getRentConditionLabel`: 조건 키 → 칩 이름 |
| `frontend/src/features/noticeDetail/housingTypes.ts` | `listConditionRows`(탭 안에서 고를 행)<br>`findGroupConversion`이 고른 행 id로 먼저 찾는다 |
| `frontend/src/features/noticeDetail/api.ts`, `types.ts` | `listDepositConversions`가 A17 행마다 A18을 부르고, 옵션에 `rentConditionId`를 담는다 |
| `frontend/src/features/noticeDetail/components/housing/RentConditionChips.tsx` (새 파일) | 조건 칩 줄 |
| `frontend/src/features/noticeDetail/screens/HousingDetailScreen.tsx` | 고른 조건 상태, 칩 줄, 금액 상자·근거·전환에 고른 행을 넘김 |
| `housingTypes.test.ts`, `labels.test.ts` | 조건 행 고르기, 행 id로 전환 찾기, 칩 이름 |

## 3. 코드

- **고를 행**(`listConditionRows`)
  - 탭의 행을 조건 키로 묶고, 키마다 `pickRow`로 한 행을 고른다.
  - 키가 둘 이상일 때만 칩을 둔다. 대부분의 공고(행 하나)는 화면이 그대로다.
  - 내 조건이 아닌 행(FALSE)은 뺀다. 찜(`likeEntry.ts`)과 같은 기준이다.
  - 증액·감액 전환 행(`CONVERSION=…`)은 같은 주택의 전환 상태라 조건으로 나누지 않는다(-345 결정 2).
  - 탭의 대표 행(지금 화면이 보이던 행)이 든 조건은 그 행을 칩으로 쓴다. 그래서 처음 화면은 지금과 같은 금액이고, 그 칩이 골라져 있다.
- **칩 이름**(`getRentConditionLabel`)
  - 조건 키는 추출이 자유롭게 짓는다. 서버에 있는 키 중 많은 것만 사람 말로 바꿨다: `GROUP=GA`·`GROUP=가` → 「가」군, `INCOME=LE50` → 소득 50% 이하, `RANK=2,3` → 2·3순위, `BAND=1` → 1구간.
  - 그 밖은 `=` 뒤 값을 보인다(밑줄은 띄어쓰기). 빈 칩보다 원래 값이 낫다.
- **보증금 전환**: 주택형 이름당 첫 행 하나로 부르던 것을, 행마다 부르게 했다. 고른 행의 `rentConditionId`로 찾고, 못 찾으면 지금처럼 이름으로 찾는다.
- **화면 상태**
  - 고른 칩은 탭 키와 같이 저장한다. 다른 탭으로 가면 그 탭의 대표 행으로 돌아간다.
  - 금액 상자 key에 행 id를 넣어, 칩을 바꿀 때도 보증금 전환이 「기본」으로 돌아간다.
- **React Compiler**
  - 처음에는 `listConditionRows`를 렌더마다 부르게 했다. 그러자 lint의 `react-hooks/preserve-manual-memoization`이 「`hideToastMessage`의 메모이제이션을 지킬 수 없다」며 화면 최적화를 건너뛰었다.
  - `useMemo`로 감싸자 없어졌다. 바꾸기 전 파일에는 이 오류가 없었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `frontend/`에서 `npm ci` | 설치 |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `npx jest` | 99 suites, 1068 tests 통과 |
| 로컬 웹(mock)에서 주택 상세 | 아래 표 |

화면은 로컬 웹에 mock을 붙여 확인했다. 로컬 웹은 서버에 CORS 설정이 없어 실 API를 부를 수 없다(`frontend/.env.example`).

- 인제서화(`N-LH-2015122300021032`)의 실제 A17 응답(11/14 oinkoink.kr에서 받음)을 mock 단지 하나에 임시로 돌려주게 했다.
- 「나」군 A18은 같은 이율·한도로 만들었다.
- 확인한 뒤 mock 수정은 되돌렸다(커밋하지 않음).

| 화면 | 결과 |
| --- | --- |
| 32A 탭 처음 | 칩 「가」군(골라짐)·「나」군. 보증금 310만 6,000원, 월 6만 1,760원, 전환 210만 6,000~910만 6,000 |
| 「나」군을 누름 | 보증금 1,385만 9,000원, 월 13만 7,830원, 전환 485만 9,000~2,985만 9,000. 슬라이더는 「기본」 |
| 행이 하나인 단지(mock 구리갈매 A-1) | 칩 없음. 금액·전환은 지금과 같다 |

- 생략·실행 불가 항목과 이유
  - Android·iOS 앱에서는 보지 않았다. 칩은 기존 칩(`NearbyCategoryChips`)과 같은 RN 기본 요소만 쓴다.
  - 실 API로 본 화면은 배포 뒤 oinkoink.kr에서 확인한다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `e33327ea`에서 브랜치를 땄다. push 전에 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 인제서화 32A를 배포 화면(실 API)으로 확인하기
  - 리뷰와 develop Merge
- 남은 작업·위험
  - 칩 모양은 시안이 없어 임시로 정했다(회색 바탕, 고른 칩 남색). 시안이 나오면 맞춘다.
  - 판정이 가군·나군 해당 여부를 아직 모른다(`appliesToMe` null). 그래서 처음 칩은 A17 순서상 첫 조건이다. 판정이 채워지면 내 조건 칩이 먼저 골라진다.
  - A18 호출이 행 수만큼 는다. 서버에서 가장 많은 경우는 한 단지에 `BAND` 6개다.
  - 같은 가군인데 `GROUP=GA`와 `GROUP=가`로 키가 갈리는 것은 추출 쪽 일이다. 화면은 둘 다 「가」군으로 보인다.
