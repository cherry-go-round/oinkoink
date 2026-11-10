# S15P31A303-536 — 찜·저장됨·주택 바로보기를 여러 공고(LH·SH·GH)로 통합 테스트

## 1. 머리말

- 티켓: [S15P31A303-536](https://ssafy.atlassian.net/browse/S15P31A303-536)
- 브랜치: `feat/S15P31A303-536-multi-notice-house-flow` (develop 92ae024)
- 계획서: [S15P31A303-536-multi-notice-house-flow.md](../../plan/backend/S15P31A303-536-multi-notice-house-flow.md) (11/10 D1~D4 추천안, 구현 중 D5 A안 확정)
- 한 줄 요약: 찜(F1~F3)·저장한 주택(F4~F6)·신청 관리 카드의 주택(B10 → B2·B3 `house`)이 공고 여러 개, 공급 틀 셋(호별형·단지형·물색형), 단지형 LH, 정정·재추출·분석 전 새 버전·신청 구분별 접수 일정에서 맞게 도는 것을 통합 테스트 12개로 확인했다. 개발 서버에서 SH·LH·GH 공고 하나씩 실제로 불러 흐름이 맞는 것도 확인했다. 그 과정에서 찾은 **F1 카드 금액 버그**(특정 신청 구분에 붙은 「전체」 임대조건 행을 누구에게나 해당한다고 봄)를 고쳤다(3.6). 개발 DB 시연 후보 17건에서는 추출 결과 때문에 카드 이름·지역·금액이 비거나 이상하게 보일 공고가 있어 표와 후속 제안으로 남긴다.

## 2. 구조

| 파일 | 무엇 |
| --- | --- |
| `backend/src/main/java/com/oinkoink/domain/housingapplication/domain/HouseRentRule.java` | `decideApplies`: 신청 구분에 붙은 임대조건 행의 해당 여부(D5) |
| `backend/src/main/java/com/oinkoink/domain/housingapplication/application/HouseLikeService.java` | 금액 행을 바꿀 때 요청한 `trackId`를 넘겨 `decideApplies`를 쓴다(D5) |
| `backend/src/test/java/com/oinkoink/domain/housingapplication/domain/HouseRentRuleTest.java` | `decideApplies` 값 테스트 2개 |
| `backend/src/test/resources/housingapplication/house-like-lh-complex.sql` (새) | 단지형 LH 공고 픽스처 N-LH-S12. 개발 DB 과천지식정보타운 S12블록 행복주택을 손으로 줄였다(D1). 주거급여수급자 「전체」 임대조건 행 포함(D5) |
| `backend/src/test/resources/housingapplication/house-like-lh-complex-reextract.sql` (새) | 위 공고의 재추출 차수 1(모집단위 id 끝 `-r1`, 이름표 그대로) |
| `backend/src/test/resources/housingapplication/saved-house-track-apply.sql` (새) | N-SH428 차수 1. 공통 접수 일정을 빼고 신청 구분별 접수 일정 두 줄만 둔다 |
| `backend/src/test/java/com/oinkoink/domain/housingapplication/application/MultiNoticeHouseFlowIntegrationTest.java` (새) | 여러 공고 흐름 통합 테스트 12개(D2, D5 1개 포함) |
| `backend/src/test/java/com/oinkoink/domain/housingapplication/presentation/HouseLikeControllerTest.java` | 공백·괄호가 있는 주택형의 경로 인코딩 테스트 1개 |
| `docs/api/notice-analysis-api.md` | F6 `items[]` 순서 설명에 「다시 고르면 그 공고가 맨 뒤로 간다」, F1 「금액 고르기」에 신청 구분 행 규칙, 변경 기록 「11/10 … (-536)」 |
| `docs/plan/backend/S15P31A303-536-multi-notice-house-flow.md` | 확정 내용, 「두 공고」 문구, 개발 DB 표 정정(아래 3.4), D5 |

`sample-notices.sql`(공용 픽스처)은 바꾸지 않았다. API 응답 모양(칸·상태 코드)도 그대로다.

## 3. 코드

### 3.1 픽스처를 손으로 줄인 이유와 모양

공용 `sample-notices.sql`은 AI 적재 코드가 만드는 파일이라 손으로 고치지 않고, 단지형 LH 공고가 없다. 개발 DB 행을 그대로 옮기면 근거·규칙 행까지 수백 줄이 되므로, 이번 흐름에 필요한 표만 넣었다.

| 표 | 넣은 것 | LH 실제 모양을 그대로 둔 부분 |
| --- | --- | --- |
| `notice`·`notice_version`·`notice_revision` | 공고 910001, 버전 1, 차수 0. 공급 유형은 시드의 `LH\|HAPPY\|행복주택`(단지형) | |
| `housing_application_category` | 청년·신혼부부 일반공급 | |
| `recruitment_unit` | 모집단위 1개 | 이름이 블록 코드 「B04-1」, 이름표 `B04-1\|-`(지역 칸 `-`), payload에 경기도 과천시 |
| `supply_allocation` | 26A(청년), 36A(청년·신혼부부) | 한 주택형에 신청 구분 여러 개 |
| `rental_terms` | 26A 청년 소득 무·유 두 줄, 36A 신혼부부 한 줄 | 임대조건이 모집단위가 아니라 공고 단위(`attach_kind: NOTICE`, `recruit_unit_id` 없음) |
| `notice_schedule` | 공고·공통 접수(11/10~11/12)·당첨자 발표 | |
| `notice_complex` | 기관 단지 1곳(좌표, 지하철역 0·버스 6) | |

- 공개한 차수의 추출 행은 DB 트리거(`guard_extracted_row`)가 막으므로 공개(`activate_notice_revision`) 전에 넣는다. 재추출·일정 픽스처는 차수 0을 복사해 새 차수를 만들어 공개한다(기존 `house-like-reextract.sql`과 같은 방식).
- 처음에 `INSERT … OVERRIDING SYSTEM VALUE (열 목록)` 순서로 써서 문법 오류가 났다. PostgreSQL은 열 목록 뒤에 `OVERRIDING SYSTEM VALUE`를 둔다.

### 3.2 통합 테스트 12개와 완료 기준

| 테스트 | 완료 기준 | 본 것 |
| --- | --- | --- |
| `savedHousesOfTwoNoticesAreListedOnePerNoticeInTheOrderTheyWereLastSaved` | 두 공고 F6 | N-SH428·N-M08 저장 → F6 두 줄, 공고마다 하나. 다시 고르면 그 공고가 뒤로 간다 |
| `choosingAgainClearingOrUnlikingInOneNoticeKeepsTheOtherNoticeSaved` | 다른 공고를 건드리지 않음 | N-SH428에서 F4·F5·F3을 해도 N-M08의 `saved_at`이 그대로이고 F1 `saved: true` |
| `recordOnOneNoticeHidesOnlyItsSavedCardAndEveryRecordShowsItsOwnHouse` | 한 공고에만 B10, 종료 기록 | 기록이 생긴 공고만 F6에서 빠진다. 종료 기록(`NOT_SELECTED`)도 같다. B2·B3 `house`가 기록마다 자기 공고의 주택 |
| `manualRecordHasNoHouse` | B11 `house` null | 직접 입력 기록의 B2·B3 `house`가 null이고, 저장한 주택 카드는 그대로 남는다 |
| `purchaseNoticeWithOneHouseGroupGoesThroughTheWholeFlow` | 매입임대 한 바퀴 | 「제주시 · 전체(주택내역 참조)」 카드, `complex: null`, F6 접수 10/15, B10 `actual_target_json` 이름표 `제주시\|제주시` |
| `lhComplexNoticeGoesThroughTheWholeFlowWithItsAgencyComplex` | 단지형 LH 한 바퀴 | 이름 「B04-1」, 지역 과천시. 36A는 공고 단위 임대조건 한 줄로 15,080만 / 60.32만. 단지는 이름이 블록 코드뿐이어도 하나라 이어진다. 신혼부부로 거르면 36A만. F6 접수 11/12, B10 이름표 `B04-1\|-` |
| `rentRowOfAnotherTrackIsNotChosenAsTheMembersRent` | (D5) F1 금액 | 26A: 거르지 않으면 범위 8,250만~9,900만(`rentConditional`), 청년으로 거르면 9,350만~9,900만, 주거급여수급자로 거르면 8,250만 / 33만 하나. 고치기 전 코드로는 실패하는 것을 먼저 확인했다 |
| `reextractedLhComplexNoticeShowsLikesSavedHouseAndRecordHouseUnderNewIds` | LH 재추출 | 차수 1 공개 뒤 F1·F6·B3이 모두 새 id(`…-r1`) |
| `searchFrameNoticeHasNoHouseToLikeOrSave` | N-YJ26 | F1 빈 목록, F2·F4 `HouseNotFoundException`(HTTP 404 `HOUSE_NOT_FOUND`는 기존 Controller 테스트가 본다) |
| `correctedNoticeIsMarkedOnTheSavedCardAndTheRecordCard` | 정정 공고 | `is_revision` 공고만 F6·B2 `corrected: true` |
| `newVersionNotAnalyzedYetHasNoHouseAndHidesTheSavedCardButKeepsTheRows` | 분석 차수 없음 | 분석 전 버전 2를 현재 버전으로 하면 F1 빈 목록, F4 404, F6에서 빠진다. 찜·저장 행은 지우지 않는다 |
| `noticeWithOnlyTrackApplySchedulesShowsTheEarliestOnTheSavedCard` | 신청 구분별 접수 일정만 | F6 `nextSchedule` = 가장 이른 고령자 일반 9/13 마감 |

- `SavedHouseService`는 기존 테스트처럼 9/1 고정 시계로 직접 만든다. 이때 세 공고 모두 접수 전이다.
- Controller 테스트 `houseTypeWithSpaceAndParenthesesIsDecodedFromThePath`: 브라우저 `encodeURIComponent`와 같게(공백 `%20`, 괄호 그대로) 만든 경로로 「전체(주택내역 참조)」·「37B 주거약자용」을 보내면 서비스에 원래 값이 간다.

### 3.3 가독성 검토

- 테스트 이름은 「무엇이 어떻게 된다」 문장으로 짓고, 완료 기준과 1:1로 대응시켰다(위 표).
- 상수는 공고(`HAPPY`·`PURCHASE`·`JEONSE`·`LH_COMPLEX`)와 주택(`GANGDONG_29S` 등)으로 나눠 이름만으로 어느 공고의 어느 주택인지 보이게 했다.
- 반복되는 준비(`likeAndSave`·`createRecord`·`savedItems`)만 메서드로 뺐다. 회원 만들기·`saved_at` 읽기는 기존 두 테스트와 같은 SQL을 다시 썼다. 테스트 클래스끼리 공통 도우미를 만들 만큼 반복이 많지 않다.
- 남은 한계: 픽스처 SQL은 손으로 쓴 것이라 적재 코드가 열을 바꾸면 따라 고쳐야 한다(열 목록을 적어 두어 실패 위치는 바로 보인다).

### 3.4 개발 DB 시연 후보 공고(11/10, 읽기만)

분석 차수가 있는 공고 중 찜할 주택이 있는 17건(QA 3건 포함)이다. 카드 칸은 F1이 그대로 내리는 값이다.

| 기관 | 공고 | 틀 | 찜할 주택 | 카드 이름 | 카드 지역 | 주택형 표기 | 단지·사진 | 금액 행 | 접수 마감 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SH | N-SH428 2026년 2차 행복주택 | 단지형 | 35 | 단지 28곳 | 구 있음 | 16~59 | 없음(-636) | 45 | 9/11 지남 |
| SH | N-SH-311965 강북구 신혼부부 잔여세대 | 호별형 | 4 | 주소 3곳 | 강북구 | 42.24 등 | 없음 | 8 | 11/12 |
| SH | N-SH-311962 구로구 도전숙 잔여세대 | 호별형 | 1 | 주소 | 구로구 | 전체 | 없음 | 24 | 11/12 |
| LH | 과천지식정보타운 S12블록 행복주택 (…0960) | 단지형 | 7 | **「B04-1」(블록 코드)** | 과천시 | 16A~36C | 단지 1·사진 1 | 16 | 11/12 |
| LH | 도청이전신도시 RH10-2BL 국민임대 (…0932) | 단지형 | 4 | **빈 칸** | 홍성군 | 29A~46A | 단지 1 | 6 | 11/11 |
| LH | 정선사북 행복주택 추가모집 (…0995) | 단지형 | 2 | **「31A」「44A」(주택형)** | **없음** | 31A·44A | 단지 1 | 3 | 11/27 |
| LH | 여수미평1 영구임대 (…0897) | 단지형 | 1 | 미평주공1단지 | 여수시 | **「31.32」** | 단지 1 | 4 | 11/12 |
| LH | [정정] 평택·안성 10년 공공임대 리츠 (N-LH-0000061206) | 단지형 | 13 | 「고덕 A-1」 등 5곳 | **없음** | **「059.0000A」「74.9400A」** | 단지 4/5(고덕 A-10 못 이음) | 13 | 접수 일정 없음 |
| LH | 부산 2차 일반 매입임대 (…0972) | 호별형 | 1 | 부산, 울산 소재 다가구 등 주택 | **없음** | 전체 | 없음 | 53 | 12/09 |
| LH | 경남 거창 다자녀 매입임대 (…0933) | 호별형 | 1 | 주소 | 거창군 | **「전용 84㎡」** | 없음 | **0** | 11/13 |
| LH | 전북 일반 매입임대 (N-282-LH01) | 호별형 | 1 | 전북 소재 다가구 등 주택 | **없음** | 전체 | 없음 | **0** | 11/04 지남 |
| LH | 제주 청년 매입임대 (N-M08) | 호별형 | 1 | 제주시 | 제주시 | 전체(주택내역 참조) | 없음 | 2 | 10/15 지남 |
| GH | 경기행복주택 예비입주자 추가모집 (N-GH-839) | 단지형 | 44 | 단지 22곳 | **22곳 모두 없음** | **「26A1 26A2 26B1 26B2」처럼 한 값에 여러 개** | 없음(-636) | 112 | 10/28 지남 |
| GH | 안성공도 참아름 2단지 국민임대 (N-GH-843) | 단지형 | 3 | 안성공도 참아름 2단지 | 안성시 | 39형·49형·59형 | 없음(-636) | 3 | 11/26 |
| LH | N-QA07·N-QA13·N-QA17 (QA) | | 1~3 | | | | QA07·13 단지 2 | 2~4 | 11/20 |

정리:

- **주택이 1개인 공고 6건**(도전숙·여수·부산·거창·전북·제주): 월드컵 없이 「저장하기」만 된다.
- **카드에 보증금·월세가 비는 주택**: F1은 그 모집단위(또는 공고 단위)의 같은 주택형 임대조건 행으로 금액을 고르는데, 맞는 행이 없는 주택이 많다. 대결 카드 항목(-538 11/10 결정)이 빈다.

  | 공고 | 찜할 주택 | 금액이 비는 주택 | 원인 |
  | --- | --- | --- | --- |
  | GH 안성공도 참아름 2단지 (N-GH-843) | 3 | 3 | 공급 배정은 「안성공도 참아름 2단지」, 임대조건은 다른 이름의 모집단위 「안성공도 참아름」에 붙었다(같은 단지가 모집단위 여러 개로 추출됨). 개발 서버 실제 호출에서도 `rent`·`rentRange` 모두 null |
  | LH [정정] 평택·안성 리츠 (N-LH-0000061206) | 13 | 13 | 같은 원인으로 보인다(공급 배정과 임대조건이 서로 다른 이름의 모집단위에 붙음) |
  | GH 경기행복주택 (N-GH-839) | 44 | 38 | 주택형 표기·모집단위가 임대조건과 어긋난다 |
  | SH 구로구 도전숙 (N-SH-311962) | 1 | 1 | 공급 배정 주택형 「전체」, 임대조건은 호실별 주택형 |
  | SH N-SH428 | 35 | 3 | |
  | LH 거창 다자녀·전북 매입 | 1·1 | 1·1 | 금액 행이 아예 없다 |

  (개발 DB SELECT로 센 근사치: 같은 모집단위 또는 공고 단위, 같은 주택형 또는 주택형 없는 PRESENT 행이 있는지. 나머지 공고는 0)
- **이름 문제 3건**: 빈 칸(도청이전), 주택형을 이름으로 씀(정선사북), 블록 코드(과천). 도청이전·과천은 단지가 하나라 F1 `complex.name`은 붙는다.
- **카드 지역이 비는 공고**: payload에 시·군·구가 없는 모집단위(GH 경기행복주택 22곳 전부, 리츠 5곳, 정선사북, 부산·전북 매입).
- **주택형 표기**: 리츠의 소수점 면적, 「전용 84㎡」, 「31.32」, GH 경기행복주택의 「26A1 26A2 26B1 26B2」. 카드 제목 「단지 · 주택형」에 그대로 보인다.
- **단지 생활환경·사진**: 기관 단지 목록이 있는 LH 단지형만 채워진다. 사진은 과천 S12뿐이다. SH·GH는 -636.
- **신청 구분별 접수 일정**: 0건. F6의 그 규칙은 지금은 테스트로만 탄다.
- 계획서에 처음 적은 「리츠·GH 안성공도는 같은 단지가 이름 여러 벌」은 공급 배정이 없는 모집단위까지 센 것이었다. 찜 카드는 배정이 있는 모집단위만 보여서 두 공고 모두 카드는 한 벌만 나온다(계획서 정정). 다만 임대조건이 다른 벌에 붙어 있어 **카드 금액이 빈다**(위 표).

시연 공고 고를 때(추천, 결정은 지영님):

- 기능이 다 보이는 공고: **LH 과천 S12**. 단지 생활환경·사진·금액·주택 7개가 다 있다. 카드 이름이 「B04-1」이라 FE가 `complex.name`을 쓰면 자연스럽다.
- 피할 공고: 도청이전(이름 빈 칸), 정선사북(이름 = 주택형), 카드 금액이 비는 공고(GH 안성공도·리츠·GH 경기행복주택·도전숙·거창·전북), 주택 1개 공고(월드컵 없음).
- SH 강북구 신혼부부(N-SH-311965)는 주택 4개, 이름·지역·금액(범위)이 다 나온다. 단지 생활환경·사진은 -636 전까지 없다.

### 3.5 개발 서버 실제 호출(11/10, D4)

지영님이 MobaXterm에서 QA 계정 qx09(찜·기록이 없던 계정)로 불렀다. 개발 서버 백엔드는 `8113322c`(-535·-608 포함)이다. 공고마다 F2 찜 2개 → F1 → F4 저장 → F6 → B10 등록 → B2·B3 → F6 다시 순서이고, 끝나면 기록을 종료로 옮겨 지우고(B7은 종료 기록만 지운다) 찜을 풀었다.

| 단계 | SH 강북구 신혼부부 (N-SH-311965) | LH 과천 S12 (…0960) | GH 안성공도 (N-GH-843) |
| --- | --- | --- | --- |
| F2 찜 | 1 → 2 | 1 → 2 | 1 → 2 |
| F1 카드 | 주소 이름, 「서울특별시 강북구」, 금액 범위(보증금 2,012만~3,354만 / 월세 26.2만~43.7만), `complex: null` | 「B04-1」, 「경기도 과천시」, 단지 「과천지식정보타운 S12블록 행복주택」·사진 「단지조감도」. **26A 금액이 주거급여수급자 금액(8,250만 / 33만)으로 하나로 정해짐 → 아래 버그**. 36A는 범위 12,818만~15,080만 | 「안성공도 참아름 2단지」, 「경기도 안성시」, **금액 없음**(3.4 표, 추출 원인), `complex: null` |
| F4 → F6 | 한 줄, 접수 11/12 | 한 줄, 접수 11/12 | 한 줄, 접수 11/24(1순위 접수일. 공고 접수는 순위별 11/24~11/26) |
| B10 → B2·B3 `house` | 기록 19, 42.24 | 기록 20, 26A | 기록 21, 39형 |
| F6 다시 | `[]` | `[]` | `[]` |

- 흐름(찜 → 저장 → 신청 기록 → 「주택 바로보기」 주택)은 세 공고 모두 맞았다.
- 찾은 BE 버그: **F1이 특정 신청 구분에 붙은 「조건 없음(전체)」 임대조건 행을 누구에게나 해당하는 행으로 봤다.** 과천 26A의 주거급여수급자 「전체」 행만 「해당」이 되어 청년 회원 카드에 그 금액이 하나로 보였다. 테스트 픽스처에 그 행이 없어서 통합 테스트로는 못 잡았다. A안으로 고쳤다(3.6). 개발 서버에는 머지·배포 뒤 반영된다.
- 정리: 세 공고의 기록(종료로 옮긴 뒤 B7 삭제)과 찜을 모두 지웠다. qx09 찜 0·기록 0(개발 DB SELECT로 확인).

### 3.6 F1 금액 고르기 수정(D5, A안)

카드 금액은 `HouseRentRule.choose`가 고른다: 행이 하나면 그 행, 여러 행이면 회원에게 「해당」인 행이 딱 하나일 때 그 행, 그 밖에는 범위다. 해당 여부는 A17 행의 적용 대상 조건(`appliesToMe`)으로 정하고, 조건이 없는 행은 「해당」이었다.

신청 구분에 붙은 행의 조건은 **그 신청 구분 안에서의** 조건이다. 그래서 규칙을 도메인 `HouseRentRule.decideApplies(byCondition, rowTrackId, chosenTrackId)`에 두었다.

| 행 | 카드를 거른 신청 구분 | 해당 여부 |
| --- | --- | --- |
| 공통 행(신청 구분 없음) | 상관없음 | 조건대로 |
| 신청 구분 X 행 | X | 조건대로 |
| 신청 구분 X 행 | 없음 또는 다른 신청 구분 | 조건이 「해당 안 됨」이면 해당 안 됨, 그 밖에는 모름 |

- `HouseLikeService.toRentRow`가 요청한 `trackId`를 받아 이 규칙을 부른다. A17은 `trackId`로 부르면 그 신청 구분 행과 공통 행만 주므로, 거른 경우의 동작은 전과 같다.
- 응답 모양은 그대로이고 값만 바뀐다. FE가 고칠 것은 없다.
- 규칙 위치: 「행이 회원에게 해당하는가」는 업무 규칙이라 domain에 두고 값 테스트(`HouseRentRuleTest`)로 본다. A17 응답을 행으로 바꾸는 일만 application에 남겼다.
- 남은 한계: 행이 **하나뿐**이면 기존 규칙대로 해당 여부와 상관없이 그 금액이다(-534 D3). 한 주택형이 여러 신청 구분에 배정됐는데 임대조건이 한 신청 구분에만 있으면, 다른 신청 구분 회원에게도 그 금액이 보인다. 개발 DB에 이런 주택형이 얼마나 있는지는 세지 않았다.

### 3.7 후속 제안(만들지 않음, 지영님 확인 뒤)

| 제안 | 담당 후보 | 내용 |
| --- | --- | --- |
| 모집단위 이름·지역 추출 보완 | AI(재현님) | 이름 빈 칸(도청이전), 주택형을 이름으로 씀(정선사북), payload 시·군·구 누락(GH 경기행복주택·리츠·정선사북·매입) |
| 임대조건과 공급 배정을 같은 모집단위에 | AI(재현님) | 같은 단지가 모집단위 여러 개로 추출돼 공급 배정과 임대조건이 서로 다른 모집단위에 붙는다(GH 안성공도·리츠). 카드 금액이 빈다 |
| 주택형 표기 맞추기 | AI(재현님) | 소수점 면적(「059.0000A」), 「전용 84㎡」, 「31.32」, 한 값에 여러 주택형(「26A1 26A2 26B1 26B2」) |
| 카드 이름 보조 | FE(-560·-561), -538 FE 안내 | 이름이 비거나 블록 코드뿐이면 `complex.name`을 같이 쓴다. BE는 그대로(D3) |

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests "*MultiNoticeHouseFlowIntegrationTest" --tests "*HouseLikeControllerTest"` (첫 실행) | 29개 중 3개 실패. 픽스처 SQL 문법(`OVERRIDING SYSTEM VALUE` 위치). 고친 뒤 통과 |
| `./gradlew test --tests "*MultiNoticeHouseFlowIntegrationTest"` | 11개 통과 |
| `./gradlew test --tests "*MultiNoticeHouseFlowIntegrationTest.lhComplex*"` (금액 단언 추가 뒤) | 통과 |
| (D5) 픽스처에 주거급여수급자 행을 더하고 `./gradlew test --tests "*MultiNoticeHouseFlowIntegrationTest"` (고치기 전 코드) | `rentRowOfAnotherTrackIsNotChosenAsTheMembersRent` 실패(`rent`가 null이어야 하는데 8,250만). 버그 재현 |
| (D5) 고친 뒤 `./gradlew test --tests "*MultiNoticeHouseFlowIntegrationTest" --tests "*HouseRentRuleTest" --tests "*HouseLikeIntegrationTest" --tests "*HouseLikeControllerTest" --tests "*SavedHouseIntegrationTest"` | 통과 |
| `./gradlew build` (D5 전) | 성공(3분 16초). checkstyle·assemble·test, 테스트 1538개 실패 0 |
| `./gradlew build` (D5 뒤) | 성공(3분 15초). 테스트 1541개 실패 0 |
| 개발 DB SELECT(읽기만, `ssh oinkoink-dev … psql`) | 3.4 표 |
| 개발 서버 백엔드 로그(`docker logs oinkoink-backend`, 읽기만) | 첫 정리에서 B7 409 `APPLICATION_NOT_CLOSED`(진행 중 기록 삭제 시도). 종료로 옮긴 뒤 지우게 정리 순서를 고침 |
| 개발 서버 실제 호출(D4, 지영님 MobaXterm, qx09) | 세 공고 흐름 통과. F1 신청 구분 금액 버그 1건, GH 금액 없음(추출) 확인. 3.5 |
| qx09 남은 행(개발 DB SELECT) | 찜 0, 기록 0 |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: 브랜치는 develop 92ae024에서 만들었고, 커밋 뒤 develop c4fae66(56커밋 앞섬, preparation 모듈 합치기 포함)으로 rebase했다. 충돌 없음. rebase 뒤 `./gradlew build` 성공(4분 9초, 실패 0).

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 리뷰와 develop Merge
- 개발 서버 확인: F1 금액 수정(D5)은 머지·배포 뒤 과천 S12 26A를 F1으로 한 번 다시 본다(범위 8,250만~9,900만이 나와야 한다)
- 남은 작업·위험:
  - 3.4의 데이터 문제는 추출 결과라 이 티켓에서 고치지 않았다(D3). 시연 공고를 고르기 전에 3.7 후속 여부를 정해야 한다.
  - 손으로 쓴 픽스처는 적재 코드가 열을 바꾸면 같이 고쳐야 한다.
- 전달 상태: 미커밋.
