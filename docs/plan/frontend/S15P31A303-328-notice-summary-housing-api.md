# S15P31A303-328 — [FE][NTC] 공고 상세 공통 요약·주택 탭(임대조건 표) API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-328](https://ssafy.atlassian.net/browse/S15P31A303-328)
- 브랜치: `feat/S15P31A303-328-notice-summary-housing-api` (`origin/develop` ad79894에서 분리)
- 완료 기준(Jira):
  - [ ] 상단 공통 요약과 모집 구분·모집단위가 실제 데이터로 보인다
  - [ ] 임대조건 표의 금액·면적이 공고 원문과 원 단위까지 같다
  - [ ] 값 상태 5종이 서로 다른 문구로 구분된다
  - [ ] 판정 영역 실패와 상관없이 공고 정보 영역이 보인다
- 추가로 지킬 것: lint(기존 `PdfViewer.tsx` 1건 제외)·typecheck·format:check. 일정(-346)·공고 정보 탭(-347)·보증금 전환 계산(-345)은 이 티켓에서 다루지 않는다.

크기: 큼. 공고 상세 요약·주택 탭·주택 상세의 데이터 타입을 API 계약(A14·A15·A17)으로 바꾸고 여러 컴포넌트가 바뀐다.

## 왜 필요한가

공고 상세 상단 요약, 주택 탭, 주택 상세는 아직 TS 목 데이터(`mocks.ts`)를 직접 읽는다. 타입도 API 계약 전에 만든 임시 모양이다(`agencyName`, `receiptStartAt` 문자열, `VALUE`·`UNCONFIRMED` 값 상태 등). BE -299가 끝나 A14·A15·A17이 서버에 배포됐으므로, 다른 연동 티켓(-325~-327)처럼 공통 호출 함수(`requestApi`)를 거쳐 mock ↔ 실 API로 전환되게 만든다.

## 할 일 — 파일 단위

### 1. 타입을 명세 이름으로 (`features/announcementDetail/types.ts`)

- `AnnouncementSummary` → A14 `NoticeSummaryResponse`(`asOf`·`noticeDate`·`title`·`agency`·`displayType`·`supplyTypeName`·`supplyFrame`·`totalUnits`·`receipt`·`canceled`·`corrected`·`applyUrl`·`noticeFileId`)
  - `receipt`는 A11과 같은 모양이라 `features/announcements/types.ts`의 `NoticeReceipt`를 가져다 쓴다.
- `HousingUnitList`·`HousingUnitSummary` → A15 `RecruitUnitsResponse`·`RecruitUnit`
- `HousingUnitDetail`·`HouseTypeCondition`·`RentValue` → A17 `RentConditionsResponse`·`RentConditionRow`
- 값 상태 이름을 명세 코드로 바꾼다: `VALUE` → `PRESENT`, `UNCONFIRMED` → `UNVERIFIED`. 나머지(`NOT_APPLICABLE`·`NOT_STATED`·`INDIVIDUAL_NOTICE`)는 그대로.
- `SupplyFrame = 'COMPLEX' | 'UNIT' | 'SEARCH'`

### 2. 호출 함수 (`features/announcementDetail/api.ts`)

- `getAnnouncementSummary(noticeId)` → `GET /notices/{noticeId}`
- `listHousingUnits(noticeId, trackId | null)` → `GET /notices/{noticeId}/recruit-units?trackId=`
  - 지금은 `applicantType`으로 거르지만 A15는 `trackId`를 받는다. 보는 경로의 `trackId`를 넘기고, 판정이 없으면(실패·미지원) 넘기지 않아 전체를 받는다.
- `listRentConditions(noticeId, recruitUnitId, trackId | null)` → `GET /notices/{noticeId}/rent-conditions?recruitUnitId=&trackId=`
- 주택 상세 화면 머리(단지 이름·주소·공고명)는 A17에 없다. 그래서 A14(공고명·공고일)와 A15(같은 `trackId`로 불러 `recruitUnitId`로 찾은 단지)를 같이 쓴다.

### 3. mock (`src/api/mocks/index.ts` + 목 데이터)

- `/notices/:noticeId`, `/notices/:noticeId/recruit-units`, `/notices/:noticeId/rent-conditions` 세 경로를 mock 표에 더한다.
- 지금 `mocks.ts`의 요약·주택·주택형 목 데이터를 A14·A15·A17 응답 모양으로 바꿔 옮긴다. 값 상태 5종이 모두 보이는 행, 적용 대상 조건(`condition`)이 있는 행을 하나 이상 넣는다.

### 4. 상단 요약 (`components/AnnouncementSummarySection.tsx`)

- 기관·유형·총 n호: `agency`·`supplyTypeName`·`totalUnits`(null이면 생략)
- 접수 상태·마감 문구: `receipt`·`asOf`로 FE가 만든다. 접수일 줄은 목록 카드의 `getReceiptLine`, D-day는 목록 카드 배지와 같은 계산(`features/announcements/receipt.ts`)을 쓴다.
- `canceled`면 상태 자리에 「공고 취소」를 보여 준다.

### 5. 하단 버튼 (`screens/AnnouncementDetailScreen.tsx`)

- 「공고 원문 보기」: `noticeFileId`가 있으면 원문 뷰어로 열고, 없으면 `applyUrl`을 외부 브라우저로 연다(A14 설명).
- 「신청하러 가기」: 지금은 공고 정보 탭 목 데이터(`noticeInfo.applyUrl`)를 쓴다. A14 `applyUrl`로 바꾼다.

### 6. 주택 탭 (`components/housing/HousingTab.tsx`, `HousingUnitCard.tsx`, `hooks/useHousingUnits.ts`)

- 카드: `name`·`regionLabel`·`houseCount`·`areaRange`·`depositRange`·`monthlyRentRange`
- 금액이 없으면 `rentStatus` 문구(값 상태 5종). `rentConditional`이 `true`면 「주택형·신청 조건에 따라 달라요 · 주택 상세에서 확인」
- 모집 구분: `recruitGroup`이 있는 단지가 있으면 모집 구분 이름별로 묶어 소제목을 단다(예: 「재공급」). 모두 `null`이면 지금처럼 한 목록.
- 호별형(`UNIT`)은 `houseListPublic === false`면 「주택 목록은 계약 시 안내돼요」, 물색형(`SEARCH`)은 지역 이름과 `supportLimitMax`(「지원 한도 최대 ○원」)만 보여 준다. 두 공급 틀의 전용 카드 디자인은 아직 없다(A15 추가 확인). 단지형 카드 틀에서 빈 칸을 빼는 방식으로 둔다.

### 7. 주택 상세 (`screens/HousingDetailScreen.tsx`, `components/housing/HouseTypeCard.tsx`, `SupplyInfoCard.tsx`, `hooks/useHousingUnit.ts`, `app/announcements/[id]/houses/[unitId].tsx`)

- 경로 이동 때 `applicantType` 대신 `trackId`를 넘긴다(유형 이름은 화면에서 쓰던 그대로 함께 넘긴다).
- 주택형 카드(A17 `rows[]` 한 줄):
  - `houseType`, `exclusiveAreaM2`(null이면 면적 줄 생략)
  - `units.track`·`units.total`(null이면 생략)
  - `deposit`·`monthlyRent`, 값 상태 문구
  - `condition`이 있으면 적용 대상 조건 한 줄. 아는 키(`RANK=1`, `RANK=2,3`, `INCOME=NONE` 등)는 「1순위」·「소득이 없으면」처럼 바꾸고, 모르는 키는 「조건에 따라 다름」
- 정렬은 서버 순서를 그대로 쓴다. `appliesToMe === 'FALSE'`인 행은 아래에 「내 조건에 해당하지 않는 행 n개」로 접어 둔다(열린 질문 2).
- 기준 문구: 「내 신청 유형 ○○ 기준 · 공고일 YYYY.MM.DD」. `noticeDate`가 null이면 「공고문 기준」
- 공급 정보: 「최대 거주기간」= `leaseTerm`, 「전체 모집호수」= A15 `houseCount`. 「입주 예정」은 A16 일정이라 -346에서 붙인다.
- 「공고문 근거」 줄: 근거를 여는 방법이 정해지지 않았다(A17 추가 확인 1행). 실 API 모드에서는 숨기고, 근거 수만 받아 둔다.
- 보증금 전환 카드: 전환 계산은 -345(A18, 아직 미배포)다. 이 티켓에서는 실 API 모드일 때 카드를 숨기고, mock 모드에서는 지금 목 계산을 유지한다(열린 질문 1).

### 8. 라벨 (`labels.ts`)

- 값 상태 문구를 명세 코드 기준으로 바꾼다.
- 적용 대상 조건 키 표기 함수를 더한다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`
- 웹(375×812) mock 모드
  - 상단 요약: 기관·유형·총 n호·접수일·D-day가 A14 목 데이터대로 나온다. 취소 공고는 「공고 취소」로 나온다.
  - 주택 탭: 신청 유형을 바꾸면 그 `trackId`로 다시 불러 목록이 바뀐다. 모집 구분 소제목이 나온다.
  - 주택 상세: 값 상태 5종이 서로 다른 문구로 나온다. 적용 대상 조건 줄이 나온다. 면적·모집호수가 없는 행은 그 줄이 빠진다.
  - 판정 실패 시나리오에서도 요약·주택 탭이 보인다.
- 실 API 전환 → `EXPO_PUBLIC_USE_MOCK=false`로 띄워 A14·A15·A17 요청이 명세 경로·쿼리로 나가는지 네트워크 탭에서 확인한다. 로그인 연동(-322) 전이라 서버는 401을 준다. 401일 때 앱이 멈추지 않고 요약 영역에 「다시 시도」가 뜨는 데까지만 확인한다.
- 실제 데이터 확인(금액·면적이 원문과 원 단위까지 같은지)은 로그인 연동 뒤에 한다. 이번에 못 하면 결과 문서에 미충족으로 남긴다.

## 하지 않을 것

- 일정·서류 탭(-346), 공고 정보 탭 유의사항·첨부(-347), 보증금 전환 계산 API(-345)
- 근거 열기(A8, `RENT_CONDITION` 대상 추가는 BE 결정 필요)
- 호별형·물색형 전용 카드 디자인, 물색형 `lookupTables` 표(디자인 없음)
- 지도·평면도
- 로그인·토큰(-322)

## 열린 질문

1. **보증금 전환 카드**: 실 API 모드에서는 -345 전까지 숨기고, mock 모드에서는 지금 목 계산을 남길까요? (제안: 그렇게 한다. -345에서 A18로 바꾼다.)
2. **해당 안 되는 조건 행**: `appliesToMe = FALSE` 행을 아래에 접어 두는 방식(「내 조건에 해당하지 않는 행 n개 보기」)으로 할까요? Figma에 이 모양이 없어 기존 펼침 줄 모양을 빌려 씁니다.
3. **실제 데이터 확인**: 로그인(-322) 전에는 원 단위 대조를 할 수 없습니다. 코드와 mock 확인까지 끝내고 MR을 올린 뒤, 실데이터 확인은 -325~-327과 같이 할까요? 아니면 실데이터 확인까지 이 티켓을 열어 둘까요?
