# S15P31A303-333 — [FE][DUP] 중복신청 안내 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-333](https://ssafy.atlassian.net/browse/S15P31A303-333)
- 브랜치: `feat/S15P31A303-333-duplicate-notice-connect` (`origin/develop` e02c487f에서 분리, 612 머지 뒤 e848f5aa로 갱신, worktree `.claude/worktrees/S15P31A303-333`)
- 완료 기준:
  - [ ] 홈·07·07-6 카드와 02 한 줄이 실제 데이터로 보인다
  - [ ] 상태를 '제출했어요'·'미선정'으로 바꾸면 안내 문형이 바뀌거나 사라진다
  - [ ] 직접 입력한 기록만 있으면 안내가 나오지 않는다
  - [ ] 모르는 문형 코드·대조 오류에서 안내 줄만 숨는다
- 영향 범위: 주 담당은 FE. BE B14에서 이미 신청한 공고의 안내 하나를 고친다(-377 담당 홍석호에게 알림)

## 왜 필요한가

BE는 -376 이후 중복신청 안내를 문장(`message`)이 아니라 꼬리표(`label`)·문형 코드(`wording`)와 값으로 내린다(ADR 0013). FE는 아직 옛 모양을 쓰고 있다(11/10 develop+612 기준 대조).

- 홈 카드(B1): 타입이 `{ message }`라 `.message`를 출력한다. BE에는 `message`가 없어 실서버에서 빈 문장이 된다
- 07 목록: B15를 부르지 않고 B2에 없는 `multipleApplicationNotice` 문자열을 mock으로만 채운다
- 07-6 상세: TODO만 있다
- 02 공고 상세: B14 호출과 안내 줄이 없다
- 근거 보기: FE 근거 대상에 `DUPLICATE_RESTRICTION`이 없고, 카드의 「제한 내용 확인 ›」은 눌러도 동작하지 않는다
- 꼬리표(지금 신청 불가·앞으로 영향·상태 확인)를 보여 주지 않는다

BE B14에도 이 티켓의 02 줄에 바로 걸리는 문제가 하나 있다. B14는 지금 보는 공고의 내 기록을 대조에서 빼기만 하고, 그 공고에 내 기록이 있는지는 보지 않는다. 그래서 서울에 먼저 신청한 뒤 제주에 서류를 내면, 서울 02에 「제주 때문에 이 공고는 신청할 수 없어요」가 뜬다. 기획 DUP(결정 47 미기재 항목)은 이 경우 안내하지 않는다.

## 범위 결정

- 이 티켓은 `restrictionCode`가 `DOC_SUBMITTED`·`RESERVE_HOLD`인 안내만 보여 준다. 문형은 `WILL_RESTRICT`·`MAY_RESTRICT`·`RESTRICTED`·`MAY_BE_RESTRICTED`·`STATUS_UNKNOWN`·`RESULT_CHECK` 6종과 이번에 더하는 `ALREADY_APPLIED_MAY_NOT_COUNT`(02만)
- 그 밖의 `restrictionCode`(`SAME_NOTICE_DATE`·`RESERVE_REPLACED`·`MOVE_IN_CLEAR`)와 모르는 문형은 그 줄만 숨긴다. 확장은 -555
  - `SAME_NOTICE_DATE`는 같은 문형 코드(`RESTRICTED` 등)를 쓰므로 문형이 아니라 `restrictionCode`로 거른다
- 카드는 기록별로 표시할 수 있는 첫 항목 한 줄. B1은 BE가 이미 한 항목만 주므로, 그 항목이 범위 밖이면 홈 카드에는 줄이 없다
- 02는 BE 순서 그대로. 3줄 이상이면 2줄 + 「외 n건 더 보기」(누르면 펼침)

## 문장표(초안)

`{name}` = `sourceNoticeName`, `{until}` = 아래 해제 구절. 날짜는 `M.DD`(예: 12.14).

| `releaseEvent` | 날짜 있음 | 날짜 없음 |
| --- | --- | --- |
| `ANNOUNCEMENT` | `12.14 발표까지` | `발표 때까지` |
| `DOC_SUBMIT_END` | `12.14 서류제출 마감까지` | `서류제출 마감까지` |
| `STATUS_END` | `계약하거나 예비 지위가 끝날 때까지` (날짜는 쓰지 않음, 명세 B14) | 같음 |

| `wording` | 02 공고 상세 (B14) | 카드 07·07-6·홈 (B15·B1) | 버튼 |
| --- | --- | --- | --- |
| `WILL_RESTRICT` | {name}에 서류를 내면 {until} 이 공고는 신청할 수 없게 돼요 | 서류를 내면 {until} 같은 유형의 다른 공고에 신청할 수 없게 돼요 | — |
| `MAY_RESTRICT` | {name}에 서류를 내면 {until} 이 공고의 신청이 제한될 수 있어요 | 서류를 내면 {until} 같은 유형의 다른 공고 신청이 제한될 수 있어요 | — |
| `RESTRICTED` | {name} 때문에 {until} 이 공고는 신청할 수 없어요 | {until} 같은 유형의 다른 공고에 신청할 수 없어요 | — |
| `MAY_BE_RESTRICTED` | {name} 공고 규정에 따라 {until} 이 공고의 신청이 제한될 수 있어요 | {until} 같은 유형의 다른 공고 신청이 제한될 수 있어요 | — |
| `STATUS_UNKNOWN` | {name}에 서류를 냈거나 예비·당첨 상태라면 이 공고의 신청이 제한될 수 있어요 | 서류를 냈거나 예비·당첨 상태라면 같은 유형의 다른 공고 신청이 제한될 수 있어요 | 상태 등록하기 |
| `RESULT_CHECK` | `ANNOUNCEMENT`: {name} 발표가 났을 수 있어요 / `DOC_SUBMIT_END`: {name} 서류제출 기간이 끝났을 수 있어요 / `STATUS_END`: {name} 예비자 지위가 끝났을 수 있어요 | 위에서 `{name} ` 뺀 문장 | `ANNOUNCEMENT`: 결과 등록 / 그 외: 상태 등록 |

| `ALREADY_APPLIED_MAY_NOT_COUNT` (02만) | `DOC_SUBMITTED`: {name}에 서류를 먼저 냈다면 이 신청은 인정되지 않을 수 있어요 / `RESERVE_HOLD`: {name} 예비·당첨 중에 신청했다면 이 신청은 인정되지 않을 수 있어요 | — | — |

- `regionCheckRequired: true`면 문장 뒤에 「 · 적용 지역을 확인해 주세요」
- 카드에서 `sameTypeNames`가 비어 있지 않으면 범위 줄 「같은 유형: 청년 매입임대 · 든든전세」. 02에는 넣지 않는다(DUP-05)
- 꼬리표 글자: `CURRENT_RESTRICTION` 지금 신청 불가 / `FUTURE_IMPACT` 앞으로 영향 / `STATUS_CHECK` 상태 확인. 색은 theme의 기존 토큰에서 고르고, 글자로도 구분한다

## 할 일 — 파일 단위

### BE — B14 이미 신청한 공고

- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/MultipleApplicationReviewService.java`: `findForNotice`에서 회원의 진행 중 기록 중 이 공고에 연결된 것이 있으면 `DOC_SUBMITTED`·`RESERVE_HOLD` 안내(188 규칙 결과)를 아래처럼 바꾼다. 앱에 실제 신청일이 없어 신청 순서를 알 수 없으므로 단정하지 않는다. 311·612 안내는 건드리지 않는다(-555 범위)

  | 원래 결과 | 이 공고에 내 진행 중 기록이 있을 때 |
  | --- | --- |
  | `FUTURE_IMPACT` (`WILL_RESTRICT`·`MAY_RESTRICT`, 서류 아직 안 냄) | 안내하지 않는다. 이 공고 신청이 먼저인 게 분명하고, 기획 DUP 결정 47 미기재 항목이 「안내하지 않는다」 |
  | `CURRENT_RESTRICTION`·지역 범위 `STATUS_CHECK` (`RESTRICTED`·`MAY_BE_RESTRICTED`, 서류 냄·예비·당첨) | `STATUS_CHECK` + 새 문형 `ALREADY_APPLIED_MAY_NOT_COUNT`. 다른 값(`restrictionCode`·해제·`regionCheckRequired`·근거)은 그대로 |
  | `STATUS_UNKNOWN`·`RESULT_CHECK` | 그대로 |

- `backend/src/main/java/com/oinkoink/domain/housingapplication/domain/MultipleApplicationRule.java`: `Wording`에 `ALREADY_APPLIED_MAY_NOT_COUNT` 추가
- `backend/src/test/java/com/oinkoink/domain/housingapplication/…`: 위 표의 세 줄과, 이 공고 기록이 없거나 종료 기록만 있으면 그대로 나오는 테스트(기존 `MultipleApplicationReviewServiceTest`·`NoticeMultipleApplicationIntegrationTest` 방식)
- `docs/api/notice-analysis-api.md`: B14 문형 코드 표에 새 문형, 「빈 값·상태」 표에 이미 신청한 공고 한 줄, 변경 기록(-333). B1·B15에는 나오지 않는다
- 612가 머지된 develop(e848f5aa) 위에서 고친다. `findForNotice`의 612 예비 영향 경로는 건드리지 않는다

### 공통 모듈(새로) `frontend/src/features/multipleApplication/`

- `types.ts`: B14·B15 응답(`MultipleApplicationNoticeResponse`)과 항목(`MultipleApplicationNoticeItem`) 타입. 명세 필드 전부를 적되(555용 `counterpart*`·`record*`·`affected*`는 선택 필드), 333이 쓰는 값은 위 표의 것
- `wording.ts`: 표시 여부(범위 안 `restrictionCode`·문형인지), 해제 구절, 02용·카드용 문장, 꼬리표 글자, 버튼 종류를 만드는 순수 함수. 모르는 값이면 `null`(줄 숨김)
- `wording.test.ts`: 문형 6종 × 02·카드, 날짜 있음·없음, `STATUS_END` 날짜 생략, `regionCheckRequired`, 범위 밖 코드·모르는 문형 숨김
- `api.ts`: B14 `GET /me/notices/{noticeId}/multiple-application-notices`, B15 `GET /me/housing-applications/multiple-application-notices`
- `queryKeys.ts`: B15 키는 `['application', 'multiple-application-notices']`로 둬 기존 상태 수정·삭제의 `applicationKeys.all` 무효화에 함께 걸리게 한다. B14 키는 공고별
- `hooks.ts`: B14·B15 조회 훅. 실패해도 오류 화면을 띄우지 않고 빈 목록처럼 줄만 숨긴다
- `components/MultipleApplicationNoticeLine.tsx`: 꼬리표 + 문장 + (카드) 범위 줄 + 「제한 내용 확인 ›」(근거) + (해당 시) 상태 버튼. 카드·02가 같이 쓴다
- `mocks.ts`: B14·B15 mock 응답. 문형 6종이 화면에서 보이도록 기존 mock 기록(`application-lh-jeju` 등)에 맞춘다

### 근거 보기

- `frontend/src/features/evidence/types.ts`: `EvidenceSubjectType`·`NOTICE_EVIDENCE_SUBJECT_TYPES`에 `DUPLICATE_RESTRICTION` 추가(A8, `subjectId = restrictionId`, `noticeId = sourceNoticeId`)
- `frontend/src/features/evidence/routeParams.ts`: 원문 뷰어 쿼리의 대상 목록에 같은 값 추가
- `frontend/src/features/evidence/mocks.ts`: `DUPLICATE_RESTRICTION` mock 근거 한 건
- 카드·02에서는 서류 체크(-334)처럼 기존 `EvidenceSheet`를 연다. 시트 제목은 「중복신청 제한」, 결과 칩 없음

### 홈 카드(B1)

- `frontend/src/features/home/types.ts`: `MultipleApplicationNotice`를 공통 항목 타입으로 바꾼다
- `frontend/src/features/home/api.ts`: 그대로 넘긴다(변환 없음)
- `frontend/src/features/home/mocks.ts`: `{ message }` mock을 새 모양으로
- `frontend/src/features/home/components/MyApplicationCard.tsx`: `.message` 대신 공통 줄 컴포넌트. 계약 완료 카드에서 숨기는 기존 조건 유지
- `frontend/src/features/home/api.applications.test.ts`: 새 모양 반영
- 홈 화면: 근거 시트를 열 수 있게 연결

### 07 목록·07-6 상세(B15)

- `frontend/src/features/application/types.ts`: B2 응답의 mock 전용 `multipleApplicationNotice?: string` 제거. 카드 모델의 안내는 공통 항목 타입(`| null`)
- `frontend/src/features/application/api.ts`: `toApplicationList`에서 안내를 빼고, 화면에서 B15 결과를 `applicationId`로 붙인다(종료 기록·직접 입력은 B15가 주지 않음)
- `frontend/src/features/application/mocks.ts`: 문자열 mock 제거(새 mock은 공통 모듈)
- `frontend/src/features/application/components/ActiveApplicationCard.tsx`: 공통 줄 컴포넌트
- `frontend/src/features/application/screens/ApplicationListScreen.tsx`: 진행 중 탭에서 B15 호출, 카드에 붙이기, 근거 시트
- `frontend/src/features/application/screens/ApplicationDetailScreen.tsx`: TODO 자리에 자기 기록 항목 한 줄(진행 중일 때만)
- 관련 테스트(`api.test.ts`·`mocks.test.ts`) 갱신

### 02 공고 상세(B14)

- `frontend/src/features/announcementDetail/screens/AnnouncementDetailScreen.tsx`: 분석 영역 끝(순위·가점 아래)에 안내 줄 목록. 신청 버튼은 하단 고정 바라 지금처럼 활성으로 둔다. 판정 결과·버튼은 안내 유무와 상관없이 같다
- 화면으로 돌아올 때 다시 불러온다(다른 화면에서 상태를 바꾼 뒤 반영)

### mock 서버

- `frontend/src/api/mocks/index.ts`: B15 경로(B3 `/:applicationId`보다 먼저), B14 경로 추가

## 검증 — 단계 → 확인 방법

- BE B14 → `backend/gradlew.bat test --tests` 해당 테스트, 이어서 `backend/gradlew.bat build`(Windows는 UTF-8 설정 필요)
- 문장·표시 규칙 → `npm test -- multipleApplication`(wording 테스트)
- 기존 영향 → `npm run typecheck`, `npm run lint`, `npm test`, `npm run format:check`
- mock 화면 → 웹 미리 보기에서 홈·07·07-6·02의 줄, 꼬리표, 「외 n건 더 보기」, 근거 시트, 모르는 코드 숨김(mock 하나에 모르는 문형)
- 실서버 → 개발 서버 계정으로 B1·B14·B15 응답 원본과 화면을 필드 하나씩 대조
  - 서류 대상 기록 → 02·카드 `FUTURE_IMPACT`/`WILL_RESTRICT`
  - '제출했어요' → `CURRENT_RESTRICTION`/`RESTRICTED`로 바뀜
  - '미선정' → 줄 사라짐
  - 서류 낸 기록이 있는 상태에서 같은 유형 다른 공고 기록도 있으면 → 그 공고 02에 「상태 확인」 + 「먼저 냈다면 … 인정되지 않을 수 있어요」
  - 직접 입력 기록만 → 줄 없음
  - 실서버에 맞는 데이터가 없으면 그렇게 기록하고 mock 결과와 구분한다

## 하지 않을 것

- -555 확장 문형(`SAME_NOTICE_DATE`·`RESERVE_REPLACED`·`MOVE_IN_CLEAR`, `RESERVE_FUTURE_*`)의 문장
- BE 311 카드 3건(한쪽 카드에만 붙음·상대 공고 없음·충돌 값이 지역 확인 칸으로 감)과 이미 신청한 공고에서의 311·612 문형. 333은 이 안내를 숨기므로 -555 쪽에서 BE와 함께 다룬다
- 유형을 넘는 예비 상실 조항(「모든 공공임대」). 11/10 패스
- 서류제출 마감 뒤 취소·포기 저장 시 1회 안내(DUP-04). 333 완료 기준 밖
- 07-3 ④ 고정 문구(이미 있음), 삭제 확인 문구(이미 있음)
- Notion DUP 기획서 수정

## 열린 질문

없음. 11/10 사용자가 개발 시작을 지시해 아래 제안대로 확정했다.

- (결정, 11/10) 「상태 등록하기」·「결과 등록」: 홈·07·02에서는 그 기록의 07-6으로 이동한다. 07-6에서는 숨기는 대신 그 화면의 상태 수정 메뉴를 연다(구현 중 변경: 다음 할 일 카드의 「상태 등록」과 같은 동작이라 숨길 이유가 없었다)
- (결정, 11/10) 02 줄 위치: 분석 영역 끝(순위·가점 아래). 하단 고정 「신청하러 가기」는 그대로 활성
- (결정, 11/10) 문장표: 위 초안대로. 최종 카피는 화면을 보며 고칠 수 있다
- (결정, 11/10) 카드 꼬리표: `CURRENT_RESTRICTION`은 카드(홈·07·07-6)에서 「다른 공고 신청 불가」, 02에서는 「지금 신청 불가」
- (추가, 11/10) 사용자 요청으로 07 개발용 칩에 mock 시나리오 「중복신청 모음」을 더한다(`application/mocks.ts`·`multipleApplication/mocks.ts`)
- (결정, 11/10) 이미 신청한 공고: 숨기지 않고 위 BE 표대로 상태 확인 + 새 문형. 문장은 B안(「{name}에 서류를 먼저 냈다면 이 신청은 인정되지 않을 수 있어요」). 원문에 위반 결과가 없는 경우가 많아 「무효」는 쓰지 않는다
