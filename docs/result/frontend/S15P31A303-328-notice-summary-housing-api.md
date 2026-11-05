# S15P31A303-328 — [FE][NTC] 공고 상세 공통 요약·주택 탭(임대조건 표) API 연동

## 1. 머리말

- 티켓: [S15P31A303-328](https://ssafy.atlassian.net/browse/S15P31A303-328)
- 브랜치: `feat/S15P31A303-328-notice-summary-housing-api` (`origin/develop` ad79894에서 분리)
- 계획서: [S15P31A303-328 계획](../../plan/frontend/S15P31A303-328-notice-summary-housing-api.md)
- 한 줄 요약
  - 연결한 화면: 공고 상세 상단 요약, 주택 탭, 주택 상세
  - 공통 호출 함수(`requestApi`)로 A14·A15·A17을 부르게 했다. 타입도 명세 응답 모양으로 바꿨다.
  - mock 모드에서는 같은 모양의 목 데이터가 오고, 실 API 모드에서는 서버를 부른다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | 임시 타입을 명세 응답 타입으로 바꿈: `AnnouncementSummary` → `NoticeSummaryResponse`(A14), `HousingUnitList`·`HousingUnitSummary` → `RecruitUnitsResponse`·`RecruitUnit`(A15), `HouseTypeCondition`·`RentValue` → `RentConditionRow`·`RentConditionsResponse`(A17). 값 상태 코드를 명세대로(`PRESENT`·`UNVERIFIED`). 주택 상세 화면용 묶음 `HousingUnitDetail`, 전환 목 기준 `DepositConversionMock` |
| `frontend/src/features/announcementDetail/api.ts` | `getAnnouncementSummary`(A14), `listHousingUnits(noticeId, trackId)`(A15), `listRentConditions`(A17, 새 함수), `getHousingUnit`(A14·A15·A17을 함께 부름) |
| `frontend/src/api/mocks/index.ts` | `/notices/:noticeId`, `/recruit-units`, `/rent-conditions` 경로 추가. 쿼리(`trackId`·`recruitUnitId`)로 응답을 고름 |
| `frontend/src/features/announcementDetail/mocks.ts` | 요약·주택 목 데이터를 A14·A15·A17 모양으로 바꿈. 값 상태 5종과 적용 대상 조건(내게 해당·해당 안 됨·모름)이 모두 나오게 행을 나눔 |
| `frontend/src/features/announcementDetail/components/AnnouncementSummarySection.tsx` | `receipt`·`asOf`로 접수 상태·D-day·접수일 줄을 만듦. 취소 공고는 「공고 취소」 |
| `frontend/src/features/announcements/receipt.ts` | `getReceiptBadge`를 export(상세 요약이 같은 D-day 계산을 씀) |
| `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx` | 주택 탭을 `trackId`로 부름. 「공고 원문 보기」는 `noticeFileId`가 없으면 `applyUrl`, 「신청하러 가기」는 A14 `applyUrl` |
| `frontend/src/features/announcementDetail/components/housing/HousingTab.tsx`, `HousingUnitCard.tsx` | 모집 구분별 소제목, 금액이 없을 때 값 상태·공급 틀별 안내 줄, `rentConditional` 안내 |
| `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx`, `components/housing/HouseTypeCard.tsx`, `SupplyInfoCard.tsx`, `DepositConversionCard.tsx` | A17 행 카드(적용 대상·면적·모집호수 줄은 값이 있을 때만), 해당 안 되는 조건 접기, 공급 정보를 응답 값으로 만듦, 전환 카드는 mock 모드에서만 |
| `frontend/src/features/announcementDetail/hooks/useHousingUnits.ts`, `useHousingUnit.ts`, `useAnnouncementDetail.ts` | 키를 `trackId` 기준으로, 타입 이름 변경 |
| `frontend/src/app/announcements/[id]/houses/[unitId].tsx` | 주택 상세로 `trackId`를 넘김(유형 이름용 `applicantType`도 함께) |
| `frontend/src/features/announcementDetail/labels.ts` | 값 상태 문구·안내 줄, 적용 대상 조건 키 표기, 행 이름, 최대 거주기간 문구. 면적은 소수 둘째 자리까지 |

## 3. 코드

- **신청 구분으로 거르기**
  - A15·A17은 신청 유형이 아니라 `trackId`를 받는다. 그래서 보고 있는 경로의 `trackId`로 부른다.
  - 판정이 없으면(실패·미지원·불러오는 중) `trackId`를 빼서 전체를 받는다. 판정 영역이 실패해도 주택 탭은 보인다.
- **주택 상세는 세 API를 함께**
  - A17에는 단지 이름·지역·공고명이 없다.
  - 그래서 `getHousingUnit`이 A14(공고명·공급유형)와 A15(같은 `trackId`로 불러 `recruitUnitId`로 찾은 단지)를 같이 부른다.
  - 화면 하나에 필요한 값을 `HousingUnitDetail`로 묶었다.
- **상단 요약은 목록 카드와 같은 계산**
  - A14 `receipt`는 A11 카드와 같은 모양이다. 그래서 `getReceiptLine`(접수일 줄)과 `getReceiptBadge`(D-day)를 그대로 쓴다.
  - D-day는 기기 시계가 아니라 서버 `asOf` 날짜로 센다.
  - 접수일 줄에서 시각이 빠졌다(예: 「2026.10.27 10:00」 → 「2026.10.27」). 목록 카드와 같은 표기다.
- **값 상태 5종**
  - 금액 칸 문구: 「해당 없음」 / 「공고 미기재」 / 「추후 개별 안내」 / 「확인 중」
  - 안내 줄은 공고 미기재·개별 안내·확인 중일 때만 붙인다.
  - 값이 있는데 금액이 null이면(전세의 월 임대료 등) 「없음」이다. 0원으로 보이지 않게 했다.
- **적용 대상 조건**
  - 키 목록이 확정되지 않았다(A17 추가 확인).
  - 아는 키만 바꾼다: `INCOME=NONE` → 「소득이 없으면」, `RANK=2,3` → 「2·3순위」. 모르는 키는 「조건에 따라 다름」으로 둔다.
  - `appliesToMe = FALSE` 행은 아래에 「내 조건에 해당하지 않는 조건 n개 보기」로 접는다(열린 질문 2 제안대로).
  - 판정 기록이 없으면(`null`) 모든 행이 보인다.
- **빈 값은 줄을 뺀다**: 면적(`exclusiveAreaM2`)·모집호수(`units`)가 null이면 그 줄을 그리지 않는다. 행이 없으면 「임대 조건을 확인하지 못했어요」.
- **보증금 전환 카드**(열린 질문 1 제안대로)
  - 실 API 모드에서는 규칙을 비워 카드를 숨긴다.
  - mock 모드에서는 지금 목 계산을 유지한다. 계산은 -345(A18)에서 바꾼다.
- **계획과 다르게 한 것: 공고문 근거 줄을 mock 모드에서도 뺐다**
  - 계획서에는 "실 API 모드에서만 숨긴다"고 적었다.
  - 그런데 A17 행에는 근거 위치(문서·쪽)가 없고 `evidenceCount`만 있다.
  - 목 데이터에만 근거를 남기면 실제와 다른 화면이 된다. 그래서 두 모드 모두 뺐다.
  - 근거 대상(`RENT_CONDITION`)이 정해지면 다시 붙인다.
- **공급 틀별 카드**: 호별형·물색형 전용 디자인이 없다. 단지형 카드 틀은 그대로 두고, 금액이 없을 때의 안내 줄만 바꾼다.
  - 호별형: 「주택 목록은 계약 시 안내돼요」
  - 물색형: 「지원 한도 최대 ○원」
- **mock 경로 순서**: `/notices/:noticeId`가 `/notices/count`·`/notices/filter-options`를 가리지 않도록 고정 경로를 앞에 둔다(주석으로 남김).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공. 처음에는 `PdfViewer.tsx`의 `react-native-webview` import/no-unresolved 1건이 나왔다. 원인은 코드가 아니라 `expo lint`의 캐시(`.expo/cache/eslint/`)였다. 이 캐시는 `react-native-webview`를 설치하기 전(11/01 22:36)에 만들어졌고, 그때의 '못 찾음' 결과가 남아 있었다. `npx eslint`로 직접 돌리면 통과했고, `expo lint --no-cache`로 캐시를 비운 뒤 `npm run lint`도 통과했다 |
| `npm run format:check` | 성공 |
| 웹 375×812 mock · 공고 상세 상단 | 「접수 중 · 마감 D-7」, 「LH · 매입임대 · 총 23호」, 「접수일 2026.10.27 ~ 2026.11.04」 |
| 웹 mock · 주택 탭(우선공급·청년) | 「신규 공급 2곳」·「재공급 1곳」 소제목 아래 카드 3장. 다산역 카드에 「주택형·조건에 따라 금액이 달라요」, 수원광교 카드에 「임대 조건 확인 중」 |
| 웹 mock · 다산역 주택 상세 | 26A에 적용 대상 「소득이 없으면」. 44B는 「공고 미기재」와 안내 줄. 「내 조건에 해당하지 않는 조건 1개 보기」를 누르면 「1순위」 행이 펼쳐짐. 기준 문구 「내 신청 유형 청년 기준 · 공고일 2026.10.16」 |
| 웹 mock · 구리갈매 주택 상세 | 55A 「추후 개별 안내」와 원문 단서. 59B 「해당 없음」과 적용 대상 「2·3순위」, 모집호수 「전체 10호」만. 공급 정보 「매입임대 · 청년」, 「6년 (자녀가 있으면 최대 10년)」, 「329호」 |
| 웹 · 임시 `.env`(`EXPO_PUBLIC_API_URL=https://oinkoink.kr/api`, `EXPO_PUBLIC_USE_MOCK=false`) | 콘솔에 `GET /api/notices/{id}`, `/api/notices/{id}/recruit-units`(판정 실패로 `trackId` 없음) 요청 주소가 찍힘. 서버가 `localhost:8081` 출처를 CORS로 막아 응답은 받지 못함. 화면은 「인터넷에 연결되지 않았어요 · 다시 시도」로 멈추지 않음. 확인 뒤 `.env`를 지움 |

- 생략·실행 불가 항목과 이유
  - 실제 데이터 대조는 하지 못했다(금액·면적이 원문과 원 단위까지 같은지). 실 API 응답을 받으려면 둘 다 필요하다.
    - 로그인 연동(-322): 모든 경로가 로그인을 요구한다.
    - 서버 CORS 허용: 웹(localhost)에서 부를 때만 필요하다. 시뮬레이터 앱은 CORS를 받지 않는다.
  - iOS 시뮬레이터·Android 확인은 하지 않았다.
- 기존 경고: 웹 콘솔의 「`<button>` cannot contain a nested `<button>`」은 「내 분석」 가점 줄(`ConditionRow` 안 `InputButton`)에서 난다. 이번 변경과 무관하다.
- `npm install`이 바꾼 `package-lock.json`은 이번 변경이 아니라 되돌렸다.
- 최신 기준 브랜치 반영 여부: `origin/develop` ad79894에서 분리했다. 커밋 전 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「상단 공통 요약과 모집 구분·모집단위가 실제 데이터로 보인다」, 「임대조건 표의 금액·면적이 공고 원문과 원 단위까지 같다」: 코드와 mock 확인까지 했다. 실데이터 확인은 로그인 연동(-322) 뒤 -325~-327과 함께 한다(열린 질문 3 제안대로).
  - 「값 상태 5종이 서로 다른 문구로 구분된다」, 「판정 영역 실패와 상관없이 공고 정보 영역이 보인다」: mock으로 확인했다.
- 이번 범위 밖
  - 일정·입주 예정(-346), 공고 정보 탭 유의사항·첨부(-347), 보증금 전환 계산(-345)
  - 근거 열기(A8), 호별형·물색형 전용 카드, 물색형 `lookupTables` 표
- 남은 작업·위험
  - **웹에서 실서버를 부르려면 BE CORS 설정이 필요하다**: 웹 개발 환경(`http://localhost:8081`)에서는 서버가 preflight를 막는다. 앱(iOS·Android)에는 영향이 없지만, 웹으로 확인하려면 BE에 허용 출처 추가를 요청해야 한다.
  - 공고 정보 탭은 아직 목 데이터(`getNoticeInfo`, -347)라서, 같은 공고라도 탭마다 값 출처가 다르다(신청 주소 등).
  - `applies_if_key` 키 목록이 정해지면 `labels.ts`의 표기 표를 채운다.
  - 공용 코드 변경: `src/api/mocks/index.ts`, `features/announcements/receipt.ts`(export 추가). MR에서 확인이 필요하다.
- 전달 상태: 커밋·push·MR 전.
