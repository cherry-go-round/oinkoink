# S15P31A303-555 — [FE][DUP] 중복신청 안내 확장 문형 API 연동

## 1. 머리말

- 티켓: [S15P31A303-555](https://ssafy.atlassian.net/browse/S15P31A303-555)
- 브랜치: `feat/S15P31A303-555-duplicate-notice-extended` (`origin/develop` 7c1498b0, -556 머지 뒤)
- 계획서: [S15P31A303-555 계획서](../../plan/frontend/S15P31A303-555-duplicate-notice-extended.md)
- 한 줄 요약: -333이 숨기던 기록 간 대조 안내(같은 공고일·건설형 예비 지위 교체·입주 대기명부)를 카드와 02에 그리고, 예비·입주 안내에 「상태 확인하기」 버튼을 달았다. 신청 기록 등록 뒤 B15도 다시 받는다.

## 2. 구조

- `frontend/src/features/multipleApplication/`
  - `wording.ts`: 그리는 제한 코드를 5개로 넓히고, 제한 코드별 문장 함수 3개(`getSameNoticeDateMessage`·`getReserveReplacedMessage`·`getMoveInClearMessage`)와 조사 함수 `withAnd`를 더했다. 기존 문장은 `getRecordMessage`로 옮겼다
  - `types.ts`: 버튼 종류에 `CHECK`(상태 확인)를 더했다
  - `components/MultipleApplicationNoticeRow.tsx`: `CHECK` 글자 「상태 확인하기」
  - `mocks.ts`: 「중복신청 모음」에 확장 문형 안내와 02 전용 앞으로 영향을 더했다
  - 테스트: `wording.test.ts`(확장 문형·숨김·와/과), `mocks.test.ts`(모음 02 줄 수·행복주택 02)
- `frontend/src/features/application/mocks.ts`: 모음 기록 6개(서울·세종 청년 매입임대, 김제 국민임대, 수원 행복주택, 광주 영구임대, 대전 국민임대)
- `frontend/src/features/applicationRecord/hooks/useApplicationRecordFlow.ts`: 등록 성공 뒤 B15 키 무효화
- `frontend/src/features/home/api.applications.test.ts`: B1 입주 대기명부 문장·이름 없음 숨김

## 3. 코드

### 문장

| 제한 코드 · 문형 | 자리 | 문장 (예) | 버튼 |
| --- | --- | --- | --- |
| `SAME_NOTICE_DATE` · `RESTRICTED` / `MAY_BE_RESTRICTED` | 02 | 서울 청년매입과 공고일이 같은 같은 상품이라 이 공고는 함께 신청할 수 없어요 / … 이 공고의 신청이 제한될 수 있어요 | 없음 |
| 〃 | 카드 | 공고일이 같은 같은 상품 공고에는 함께 신청할 수 없어요 / … 함께 신청이 제한될 수 있어요 | 없음 |
| `SAME_NOTICE_DATE` · `STATUS_UNKNOWN` | 02·카드 | (02) 서울 청년매입 신청이 진행 중이라면 … 함께 신청할 수 없을 수 있어요 / (카드) 이 신청이 진행 중이라면 … | 상태 등록하기 |
| `RESERVE_REPLACED` · `RESERVE_MAY_BE_REPLACED` | 카드 | 경기 행복주택 예비로 이 공고의 예비 지위가 없어졌을 수 있어요 | 상태 확인하기 |
| `RESERVE_REPLACED` · `RESERVE_ONE_OF_TWO` | 카드 | 경기 행복주택과 둘 중 한 곳만 예비 지위가 남을 수 있어요 | 상태 확인하기 |
| `RESERVE_REPLACED` · `RESERVE_FUTURE_MAY_BE_REPLACED` | 02 | 이 공고에서 예비로 선정되면 경기 행복주택의 예비 지위가 없어질 수 있어요 | 없음 |
| `RESERVE_REPLACED` · `RESERVE_FUTURE_ONE_OF_TWO` | 02 | 이 공고에서 예비로 선정되면 경기 행복주택과 이 공고 중 한 곳의 예비 지위가 없어질 수 있어요 | 없음 |
| `MOVE_IN_CLEAR` · `MOVE_IN_WILL_CLEAR` / `MOVE_IN_MAY_CLEAR` | 카드 | 전북 국민임대에 입주하면 이 공고의 대기명부에서 빠져요 / 빠질 수 있어요 | 상태 확인하기 |

- 기존 문장은 「~까지」(해제 시점)가 있어야 그렸는데, 확장 안내는 `APPLICATION_RECORD_END`·`STATUS_END`라 해제 시점 문구가 없다. 그래서 제한 코드로 먼저 나눠 확장 안내는 해제 시점 없이 만든다
- 이름 필드(`recordNoticeName`·`counterpartNoticeName`·`affectedNoticeName`)가 비거나, 자리에 맞지 않는 문형(카드에 온 `RESERVE_FUTURE_*`, 02에 온 예비 교체·입주)이면 `null`이라 그 줄만 숨는다. 카드는 숨은 줄을 건너뛰고 다음 줄을 그린다(-333 규칙 그대로)
- 카드의 같은 공고일 안내는 이름 없이 쓴다. B15의 `sourceNoticeName`은 근거 조항 공고라 자기 공고일 수 있다(11/10 결정. 화면에서 어색하면 BE에 상대 공고 이름을 요청)
- 와·과: 실데이터에서 BE가 짧은 이름 재료가 없는 공고는 원문 제목(「[정정공고]인천논현2단지 … 모집 공고」)을 줘 「○○ 공고 공고와」가 됐다. 「공고」를 빼고 이름의 마지막 한글 글자 받침으로 와·과를 고른다. 원문 제목 끝의 「(2026.11.05.)」 같은 괄호·숫자는 건너뛴다. 한글이 없으면 「와」. 온보딩의 같은 함수는 마지막 글자만 봐서 가져오지 않았다
- -333 문장과 맞춰 이름에 「」를 쓰지 않았다(계획서 초안과 다름)

### 버튼

- 예비 교체·입주 안내는 이미 「예비」로 등록된 기록이라 「상태 등록하기」가 어색해 `CHECK`(「상태 확인하기 ›」)를 새로 뒀다(11/10 결정). 이동은 기존 `openApplicationDetail`로 07-6에 가고, 07-6에서는 상태 수정 메뉴를 연다(B4). 상태를 자동으로 바꾸지 않는다
- 같은 공고일 `STATUS_UNKNOWN`은 상태를 모르는 기록이라 기존 「상태 등록하기」다

### 등록 뒤 다시 받기

- 등록 성공 뒤 `multipleApplicationKeys.applications()`(B15)를 무효화한다. 지금은 등록 뒤 07로 갈 때 화면 복귀 재조회가 B15를 부르지만, 이동 대상이 바뀌어도 새 기록과 짝지어진 안내가 늦지 않게 한다(-333 결과의 남은 빈틈)

### mock

- 「중복신청 모음」에 기록 6개를 더했다. 카드: 같은 공고일 2(제한·상태 모름), 예비 교체 2(`MAY_BE_REPLACED`·`ONE_OF_TWO`), 입주 2(`WILL`·`MAY`)
- 02 전용 `RESERVE_FUTURE_*`는 모음의 예비 교체 기록이 처음 상태일 때만 붙인다. 국민임대·행복주택 공고 02에서 보인다
- 기본 시나리오 예비 기록의 상대 이름 없는 예비 교체 안내는 그대로 두어 숨는지 본다
- 모음에 있던 「같은 공고일은 숨는다」 안내는 이제 그리는 대상이라 지웠다. 모르는 문형 숨김 안내는 남겼다

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` · `npm run lint` · `npm run format:check` | 성공 |
| `npm test` | 성공, 57 suites · 746건 |
| mock 웹 미리 보기(포트 8102, 모바일 크기) | 07 「중복신청 모음」 카드 6장에 새 문장·꼬리표·버튼. 김제 국민임대 「상태 확인하기」 → 07-6 → 상태 메뉴 열림. 대전 국민임대 02: 앞으로 영향 1줄, 카드 전용 입주 안내는 숨음. 제주 청년 매입임대 02: 같은 공고일 줄이 맨 위, 2줄 + 「외 9건 더 보기」. 콘솔 오류 없음 |
| 실서버(oinkoink.kr, qx05, 웹 미리 보기 8103 + CORS 프록시 8090): 예비 교체 | 행복 `N-LH-2015122300020958`(화성 동탄 10.27)·`…20960`(과천 10.28) 예비 등록 → 화성 카드 「경기 행복주택 공고 예비로 …」. B15 원본 `RESERVE_MAY_BE_REPLACED`, `counterpartNoticeId` …20960, `counterpartNoticeName` 「경기 행복주택」 일치. 정선사북 `…20995` 02: `RESERVE_FUTURE_MAY_BE_REPLACED` 2줄이 `applicationId` 큰 순(14 → 13), 문장의 이름은 `affectedNoticeName` 일치 |
| 실서버: 둘 중 한 곳 | 국민 `…21026`·`…21031`(둘 다 11.05) 예비 등록 → 두 카드 모두 `RESERVE_ONE_OF_TWO`, 서로를 `counterpart`로 가리킴. 평택송화 `…20973` 02: `RESERVE_FUTURE_ONE_OF_TWO` 2줄(`affectedNoticeName` null, 문장은 `recordNoticeName`) |
| 실서버: 입주 대기명부 | 국민 `N-282-LH03`(김제하동 09.07) 계약 완료 + `…20932`(도청이전신도시 10.27) 예비 → `…20932` 카드 「전북 국민임대에 입주하면 이 공고의 대기명부에서 빠질 수 있어요 · 상태 확인하기」. B15 원본 `MOVE_IN_MAY_CLEAR`, `counterpartStatus` `CONTRACTED` 일치(원문 충돌 조항) |
| 실서버: 등록 뒤 B15 | 과천 등록 직후 07에 돌아오자마자 화성 카드에 안내가 붙음 |
| 개발 DB 조회(사용자, psql 읽기) | 건설형 공고 대부분에 검증 통과·근거 있는 `RESERVE_REPLACED`·`MOVE_IN_CLEAR`가 있음 |

- 생략·실행 불가 항목과 이유
  - 같은 공고일(`SAME_NOTICE_DATE`)은 개발 DB에서 해당 조항이 있는 공고를 조회하지 않아 실서버로 보지 못했다. mock·단위 테스트만
  - `MOVE_IN_WILL_CLEAR`는 실데이터 조합이 원문 충돌 조항이라 `MAY` 쪽만 실서버로 봤다
  - 와·과 수정은 실서버 화면에서 다시 보지 않았다. 고친 문장이 나오던 예비 기록을 이미 지웠고, 남은 입주 안내는 조사를 쓰지 않는다. 실제 받은 이름(「경기 행복주택」·원문 제목 2종)으로 단위 테스트를 넣었다
  - 실서버 웹 미리 보기에서 B2·B15·B9 조회가 2초마다 반복됐다. 이번에 손대지 않은 B2·B9도 같이 반복되고 조작을 멈추면 멈춰서, 미리 보기 창 자동 조작 중 생긴 화면 복귀(focus) 재조회로 보고 고치지 않았다
- 최신 기준 브랜치 반영 여부: 작업 기준은 `origin/develop` 7c1498b0. 커밋 뒤 `origin/develop` 2c0c5db1로 rebase했다(충돌 없음, 의존성 변화 없음). 그 뒤 `typecheck`·`lint`·`npm test`(58 suites · 750건)·`format:check`를 다시 실행해 모두 성공했다

## 5. 남은 것·위험

- 미충족 완료 기준: 「같은 공고일·같은 상품 신청 제한 안내가 실제 데이터로 보인다」는 실서버로 확인하지 않았다(mock만). 개발 DB에 `SAME_NOTICE_DATE` 조항이 있는 공고가 있는지부터 조회해야 한다
- 남은 작업·위험
  - BE 짧은 이름: 재료가 없는 공고는 원문 제목이 와서 문장이 길다(「[정정공고]'26년 11월 … 모집 공고(2026.11.05.)와 …」). FE에서 조사만 맞췄고, 줄이려면 BE에 요청해야 한다
  - 카드의 같은 공고일 문장에 상대 공고 이름이 없다. 실화면에서 어색하면 BE에 상대 이름 필드를 요청한다
  - qx05에 테스트 기록 2건(김제하동 계약 완료, 도청이전신도시 예비)이 남아 있다. QA 계정이라 그대로 두기로 했다(사용자 결정)
- 전달 상태: 커밋 2개(feat·docs), `origin/feat/S15P31A303-555-duplicate-notice-extended`로 push. MR 생성·머지는 사람이 한다
