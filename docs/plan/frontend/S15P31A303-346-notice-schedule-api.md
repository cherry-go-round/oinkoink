# S15P31A303-346 — [FE][NTC·PRE] 공고 상세 일정·서류 탭 API 연동

## 티켓·완료 기준

- 티켓: [S15P31A303-346](https://ssafy.atlassian.net/browse/S15P31A303-346)
- 브랜치: `feat/S15P31A303-346-notice-schedule-api` (`origin/develop` c3f835a에서 분리)
- 완료 기준(Jira):
  - [ ] 일정이 실제 데이터로 원문 순서대로 보인다
  - [ ] 제출서류 미리보기가 실제 데이터로 보이거나, API가 없으면 그 이유와 후속 티켓이 기록됐다
- 추가로 지킬 것
  - 판정 실패와 상관없이 일정이 보인다.
  - lint·typecheck·format:check를 통과한다.

크기: 보통. 일정 타입·호출 함수·mock과 일정 탭 컴포넌트 두 개가 바뀐다.

## 왜 필요한가

일정·서류 탭은 아직 TS 목 데이터(`findMockNoticeSchedule`)를 직접 읽는다. 타입도 API 계약 전 임시 모양이다(`RECEIPT` 코드, `startDate`·`startTime` 평면 구조). 오늘 날짜도 고정값(`MOCK_TODAY`)을 쓴다. BE -299의 A16(`GET /notices/{noticeId}/schedule`)이 서버에 배포됐으므로 -328과 같은 방식으로 연결한다.

## 할 일 — 파일 단위

### 1. 타입 (`features/announcementDetail/types.ts`)

- `NoticeScheduleStep`·`NoticeSchedule` → A16 `ScheduleEvent`·`ScheduleResponse`
  - 칸: `asOf`·`noticeId`·`events[]`
  - `events[]` 한 줄: `event`·`sourceLabel`·`trackId`·`recruitGroup`·`dateStatus`·`start`·`end`(`{date, time}`)·`timeQualifier`·`sourceText`·`condition`
- 일정 코드는 AI 추출 계약(`ScheduleEvent` enum)을 따른다.
  - `NOTICE`, `APPLY`, `DOC_TARGET_ANNOUNCE`, `DOC_SUBMIT`, `APPLICATION_DELETE_DEADLINE`, `WINNER_ANNOUNCE`, `CONTRACT`, `HOUSE_SEARCH_DEADLINE`, `MOVE_IN`, `OTHER`
  - 지금 FE의 `RECEIPT`는 `APPLY`로 바꾼다.
  - 모르는 코드가 와도 화면이 깨지지 않게 문자열도 받는다.
- 서류 미리보기(`NoticeDocumentPreview`)는 A16 응답에 없다. 화면 전용 타입으로 따로 둔다(아래 4).

### 2. 호출 함수·mock

- `api.ts`: `getNoticeSchedule(noticeId, trackId | null)` → `GET /notices/{noticeId}/schedule?trackId=`
  - 보고 있는 경로의 `trackId`를 넘긴다. 판정이 없으면 빼서 전체를 받는다(주택 탭과 같은 규칙).
- `src/api/mocks/index.ts`: `/notices/:noticeId/schedule` 경로 추가
- `mocks.ts`: 지금 일정 목 데이터를 A16 모양으로 옮긴다. `asOf`는 2026-10-28.

### 3. 일정 타임라인 (`components/schedule/ScheduleTimeline.tsx`, `labels.ts`)

- **단계 이름**: 코드로 FE가 붙인다(예: `APPLY` → 「접수」). `OTHER`와 모르는 코드는 원문 표기(`sourceLabel`)를 쓴다(명세).
- **원문 표기**: `sourceLabel`이 FE 이름과 다르면 날짜 아래 작은 줄로 보여 준다(예: 「16:00 이후」·「추후 공지」). BE는 이런 원문을 `sourceLabel`에만 담는다.
- **날짜 줄**
  - `FIXED`: `start`(~ `end`). `timeQualifier`가 `AFTER`면 「… 이후」, `BEFORE`면 「… 까지」
  - `TBD`: 「추후 공지」
  - `INDIVIDUAL_NOTICE`: 「개별 안내」
- **모집 구분**: `recruitGroup`이 있으면 이름 앞에 붙인다(예: 「재공급 · 접수」).
- **D-day**: 접수(`APPLY`) 줄에만 붙인다. 다른 이벤트에는 붙이지 않는다(명세). 진행 중·지난 단계 표시는 지금처럼 날짜로 정한다.
- **오늘 날짜**: `MOCK_TODAY` 대신 응답 `asOf` 날짜를 쓴다.
- **아이콘**: 새 코드는 비슷한 기존 아이콘을 쓴다.
  - `NOTICE` → 발표 아이콘
  - `APPLICATION_DELETE_DEADLINE` → 제출 아이콘
  - `HOUSE_SEARCH_DEADLINE` → 계약 아이콘
  - 모르는 코드 → 계약 아이콘(지금 `OTHER`와 같음)

### 4. 서류 미리보기 (`components/schedule/ScheduleTab.tsx`, `DocumentPreviewCard.tsx`)

- 신청 전 공고 기준 서류를 주는 BE API가 아직 없다.
  - A16 명세: 「내가 준비할 서류는 이 API 범위가 아니다(-319·-320)」
  - BE 서류 목록 API: -187(해야 할 일)
- 처리
  - 실 API 모드에서는 「내가 준비할 서류」 영역을 숨긴다.
  - mock 모드에서는 지금 목 미리보기를 유지한다.
- 이유와 후속 티켓은 결과 문서와 Jira 댓글에 남긴다.
  - 후속 티켓: FE -212(단계별 서류 미리 보기), BE -187(서류 목록·발급 기준 조회 API), -320(개인화 서류 API 계약 정리)

### 5. 주택 상세 「입주 예정」

- -328에서 남긴 공급 정보 「입주 예정」 줄을 A16 `MOVE_IN`으로 채운다.
  - `FIXED`: 날짜를 보여 준다.
  - 그 밖: 「추후 공지」·「개별 안내」
  - 일정에 `MOVE_IN`이 없으면 줄을 뺀다.
- `getHousingUnit`에 A16 호출을 하나 더한다.

## 검증 — 단계 → 확인 방법

- 정적 검사 → `npm run typecheck`, `npm run lint`, `npm run format:check`
- 웹(375×812) mock 모드
  - 일정 탭이 A16 목 데이터 순서대로 나오는지 확인한다. 「접수」에만 D-day(「마감 D-7」)가 붙는지, 추후 공지·개별 안내 문구가 나오는지 본다.
  - 판정 실패 시나리오(「요청 실패」)에서도 일정 탭이 보이는지 확인한다.
  - 주택 상세 공급 정보에 「입주 예정」이 나오는지 확인한다.
- 실 API 전환: `EXPO_PUBLIC_USE_MOCK=false`로 띄워 `GET /notices/{id}/schedule` 요청 주소를 확인한다. 로그인(-322)과 웹 CORS 전이라 응답 확인은 못 할 수 있다. 서류 영역이 숨겨지는지는 확인한다.
- 실제 데이터 확인(원문 순서)은 로그인 연동 뒤 -325~-328과 함께 한다.

## 하지 않을 것

- 내 신청 상태·내가 준비할 서류(-319·-320·-212)
- 다음 할 일 카드, 공고 정보 탭(-347)
- A5 `noticeDate` null 타입 수정(-326 범위. 필요하면 따로)

## 열린 질문

1. **단계 이름**: 코드로 FE 이름을 붙이고, 원문 표기(`sourceLabel`)가 다르면 작은 줄로 보여 주는 방식으로 할까요? 지금 화면은 원문 표기를 그대로 단계 이름으로 씁니다. 그런데 BE가 「16:00 이후」 같은 문구까지 `sourceLabel`에 담아서, 이름으로 쓰면 지저분해질 수 있습니다.
2. **서류 미리보기**: 실 API 모드에서는 숨기고 mock 모드에서만 남기는 것으로 할까요? 아니면 실 API 모드에서도 「서류 안내는 준비 중이에요」 같은 자리 안내를 둘까요?
