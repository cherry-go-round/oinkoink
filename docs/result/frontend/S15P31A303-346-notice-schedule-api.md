# S15P31A303-346 — [FE][NTC·PRE] 공고 상세 일정·서류 탭 API 연동

## 1. 머리말

- 티켓: [S15P31A303-346](https://ssafy.atlassian.net/browse/S15P31A303-346)
- 브랜치: `feat/S15P31A303-346-notice-schedule-api` (`origin/develop` c3f835a에서 분리)
- 계획서: [S15P31A303-346 계획](../../plan/frontend/S15P31A303-346-notice-schedule-api.md)
- 한 줄 요약
  - 일정·서류 탭이 공통 호출 함수로 A16(`GET /notices/{noticeId}/schedule`)을 부르게 했다.
  - 주택 상세 공급 정보에 「입주 예정」을 A16 입주 일정으로 붙였다.
  - 신청 전 공고 기준 서류 API는 아직 없다. 서류 미리보기는 mock 모드에서만 보이고, 후속 티켓을 남겼다.

## 2. 구조

| 경로 | 변경 |
| --- | --- |
| `frontend/src/features/announcementDetail/types.ts` | 임시 일정 타입을 A16 `ScheduleResponse`·`ScheduleEvent`로 바꿈. `NoticeScheduleStep`·`ScheduleStepCode` → `ScheduleEvent`·`ScheduleEventCode`(AI 추출 코드 10개). `NoticeSchedule`은 A16 응답 + 서류 미리보기 묶음. `HousingUnitDetail.moveInEvent` 추가 |
| `frontend/src/features/announcementDetail/api.ts` | `listScheduleEvents(noticeId, trackId)`(A16), `getNoticeSchedule`(서류 미리보기는 mock 모드에서만). `getHousingUnit`이 A16도 불러 입주 일정을 찾음 |
| `frontend/src/api/mocks/index.ts` | `/notices/:noticeId/schedule` 경로 추가 |
| `frontend/src/features/announcementDetail/mocks.ts` | 일정 목 데이터를 A16 모양으로 옮김(`findMockSchedule`, `mockDocumentPreview`). `MOCK_TODAY` 삭제 |
| `frontend/src/features/announcementDetail/labels.ts` | 일정 코드 → 단계 이름, 원문 표기 줄, 날짜 줄(`timeQualifier` 반영), 진행 상태, 접수에만 붙는 마감 문구 |
| `frontend/src/features/announcementDetail/components/schedule/ScheduleTimeline.tsx` | A16 이벤트로 그림. 새 코드의 아이콘, 원문 표기·적용 조건 줄 |
| `frontend/src/features/announcementDetail/components/schedule/ScheduleTab.tsx` | 오늘 날짜를 응답 `asOf`로 셈 |
| `frontend/src/features/announcementDetail/hooks/useNoticeSchedule.ts`, `screens/AnnouncementDetailScreen.tsx` | 보고 있는 경로의 `trackId`로 일정을 부름(판정이 없으면 전체) |
| `frontend/src/features/announcementDetail/screens/HousingDetailScreen.tsx` | 공급 정보 「입주 예정」 줄 |

## 3. 코드

- **일정 코드는 AI 추출 계약을 따른다**
  - 명세는 접수(`APPLY`)만 확정이고, 나머지 코드는 「추가 확인」으로 남아 있다.
  - 그래서 AI 추출 스키마(`ai/schema/extraction-result-1.5.schema.json`의 `ScheduleEvent`)의 10개 코드를 썼다.
  - 응답의 `event`는 문자열로 받는다. FE가 모르는 코드가 와도 원문 표기(`sourceLabel`)로 이름을 붙이고, 아이콘은 기타 아이콘을 쓴다.
- **단계 이름은 코드로, 원문은 작은 줄로**(열린 질문 1 제안대로)
  - BE는 「16:00 이후」·「추후 공지」 같은 원문을 `sourceLabel`에만 담는다. 그래서 이름은 코드로 FE가 붙인다(예: `APPLY` → 「접수」).
  - 원문 표기가 이름과 다르면 「원문 표기: 청약 접수」처럼 날짜 아래에 보인다.
- **날짜 줄**
  - 확정이 아니면 날짜를 만들지 않는다. 「추후 공지」·「개별 안내」로 보이고, `sourceText`가 있으면 그 원문이 보인다.
  - `timeQualifier`가 `AFTER`면 「… 이후」, `BEFORE`면 「…까지」.
  - 모집 구분이 있으면 이름 앞에 붙는다(예: 「재공급 · 접수」).
- **D-day는 접수에만**: 명세(「다른 이벤트에는 D-day를 붙이지 않는다」)대로, 진행 중인 접수 줄에만 「마감 D-7」·「오늘 17:00 마감」을 붙인다.
- **오늘은 서버 기준**
  - 고정값 `MOCK_TODAY`를 지우고 A16 `asOf` 날짜로 진행 중·지난 단계를 정한다.
  - 상단 요약(A14)과 같은 `getAsOfDate`를 쓴다.
- **서류 미리보기**(열린 질문 2 제안대로)
  - 신청 전 공고 기준 서류를 주는 BE API가 없다. 그래서 실 API 모드에서는 「내가 준비할 서류」 영역이 나오지 않는다(`documentPreview: null`).
  - mock 모드에서는 지금 목 미리보기가 보인다.
- **입주 예정**: 주택 상세가 같은 `trackId`로 A16을 불러 `MOVE_IN` 일정의 날짜 줄을 그대로 쓴다. 공고에 입주 일정이 없으면 줄을 뺀다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공 |
| `npm run lint` | 성공 |
| `npm run format:check` | 성공 |
| 웹 375×812 mock · 일정·서류 탭(우선공급·청년) | 접수 → 서류제출 대상자 발표 → 서류 제출 → 당첨자 발표 → 계약 → 입주 순서. 접수에 「진행 중」·「마감 D-7」, 대상자 발표 「2026.11.13 17:00 이후」, 계약 「개별 안내」, 입주 「추후 공지」. 서류 제출 아래 적용 조건 「대상자로 선정된 경우에만 제출」. 원문 표기가 다른 줄에 「원문 표기: …」. 아래에 「내가 준비할 서류」 미리보기 |
| 웹 mock · 판정 「요청 실패」 시나리오 | 「내 분석」은 실패 화면이고, 일정·서류 탭은 같은 일정이 그대로 보임 |
| 웹 mock · 다산역 주택 상세 | 공급 정보에 「입주 예정 · 추후 공지」 |

- 생략·실행 불가 항목과 이유
  - **실 API 모드는 띄워 보지 않았다**: -328에서 같은 방식(`EXPO_PUBLIC_USE_MOCK=false`)으로 띄워 봤을 때, 서버가 웹 출처를 CORS로 막아 응답을 받지 못했다. 이번에는 요청 경로를 명세 경로와 코드로만 맞춰 봤다.
  - **실 API 모드의 서류 영역 숨김**은 코드(`isMockApi`가 아니면 `documentPreview: null`)로만 확인했다.
  - **실제 데이터 확인**(원문 순서)은 로그인 연동(-322) 뒤에 한다.
  - iOS 시뮬레이터·Android 확인은 하지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop` c3f835a에서 분리했다. 커밋 전 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「일정이 실제 데이터로 원문 순서대로 보인다」: 코드와 mock 확인까지 했다. 실데이터 확인은 로그인 연동(-322) 뒤 -325~-328과 함께 한다.
  - 「제출서류 미리보기가 실제 데이터로 보이거나, API가 없으면 그 이유와 후속 티켓이 기록됐다」: 이 문서에 기록했다(아래). Jira 댓글은 커밋 뒤에 남긴다.
- **서류 미리보기 API가 없는 이유와 후속 티켓**
  - A16 명세는 「내 신청 상태와 내가 준비할 서류는 이 API 범위가 아니다(-319·-320)」라고 정했다.
  - 신청 전 공고 기준 서류 목록을 주는 API가 아직 없다.
    - BE [S15P31A303-187](https://ssafy.atlassian.net/browse/S15P31A303-187) 서류 목록·발급 기준 조회 API: 해야 할 일
    - [S15P31A303-320](https://ssafy.atlassian.net/browse/S15P31A303-320) 개인화 서류·체크리스트 API 계약 정리: 해야 할 일
  - 화면 연결은 FE [S15P31A303-212](https://ssafy.atlassian.net/browse/S15P31A303-212)(PRE-06 단계별 서류 미리 보기)에서 한다.
- 남은 작업·위험
  - 일정 코드 목록은 명세에서 아직 「추가 확인」이다. 추출 계약이 바뀌면 `ScheduleEventCode`와 이름 표를 같이 고친다.
  - BE 구현상 `timeQualifier`·`sourceText`·`condition`은 지금 늘 `null`이다(-299). 그래서 실데이터에서는 원문 표기 줄이 그 역할을 한다.
  - 원문 표기 줄이 거의 모든 단계에 붙으면 화면이 길어질 수 있다. 실데이터를 보고 문구나 노출 기준을 다시 정한다.
  - 공용 코드 변경: `src/api/mocks/index.ts`(mock 경로 1개)
- 전달 상태: 커밋·push·MR 전.
