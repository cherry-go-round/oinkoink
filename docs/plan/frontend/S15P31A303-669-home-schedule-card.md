# S15P31A303-669 — 홈 공고 일정 카드 다듬기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-669
- 브랜치: `feat/S15P31A303-669-home-schedule-card`
- 완료 기준:
  - [ ] 홈 달력에 내 신청과 관심 지역 공고(접수 기간 내내)만 보이고, 같은 공고는 한 번만 보인다.
  - [ ] 점과 범례가 확정 색이고, 범례가 제목 줄 오른쪽에 있다.
  - [ ] 고른 날 목록이 3줄까지 보이고, 넘치면 「외 n건 일정 탭에서 보기」가 보인다.
  - [ ] 줄 문구가 확정 규칙(시각·동작, D-day 없음)을 따른다.
  - [ ] 내 신청 줄은 신청 상세(서류 제출은 서류 체크)로, 관심 지역 줄은 공고 상세로 간다.
  - [ ] 「스크랩만 보기」 토글이 없다.

## 왜 필요한가

지금 홈 공고 일정은 몇 가지 문제가 있다.

- A21의 시작·끝 점만 점으로 찍는다. 그래서 관심 지역 공고는 접수 첫날과 마지막 날에만 보이고, 내 신청인지 관심 지역인지도 구분되지 않는다.
- 고른 날 줄이 「접수 마감 · 경기행복주택」 한 줄이라 무슨 일정인지 알아보기 어렵다.
- 내 신청 일정도 공고 상세로 이동한다.

11/11 Figma 확정안(C5안 색, H1 범례, M6-b 줄, 이동 규칙)에 맞춘다.

## 할 일 — 파일 단위

- `frontend/src/features/schedule/schedulePeriods.ts`
  - 점 → 기간 묶기를 임의 범위로도 쓸 수 있게 `toScheduleItemsInRange(events, from, to)`를 뺀다.
  - 기존 `toScheduleItems(events, monthStart)`는 그 달 범위로 이 함수를 부르게만 바꾼다. 일정 탭 동작은 그대로다.
- `frontend/src/features/schedule/schedulePeriods.test.ts`: 범위 함수 테스트를 더한다. 4주 범위 안팎으로 걸친 기간을 확인한다.
- `frontend/src/features/home/api.ts`: `listHomeSchedules`를 바꾼다.
  - A21을 `includeOverlapping: true`로 부른다.
  - 4주 범위로 기간을 묶어 `ScheduleItem[]`을 돌려준다.
  - 내 신청 일정이 있는 공고는 관심 지역 일정을 뺀다(같은 공고는 「내 신청」 하나만).
- `frontend/src/features/home/types.ts`: 점 단위 `ScheduleEvent`를 지우고 일정 탭의 `ScheduleItem`을 쓴다.
- `frontend/src/features/home/calendarSelection.ts`(+ 테스트): 「그날 일정」을 같은 날짜의 점이 아니라 그날 걸친 기간으로 고른다.
- `frontend/src/features/home/scheduleRows.ts`(새로 만들기, + 테스트): 고른 날 줄을 만든다.
  - 정렬: 내 신청이 먼저, 그다음 마감이 빠른 순. 앞 3줄과 남은 개수를 낸다.
  - 윗줄 일정 종류: 관심 지역은 「접수」, 내 신청은 공고 상세와 같은 일정 이름이다.
  - 아래 줄 문구
    - 기간 첫날: 「10:00 시작 · 11.16 (월) 18:00 마감」
    - 기간 중간 날: 「11.16 (월) 18:00 마감」
    - 기간 마지막 날: 「18:00 마감」
    - 하루짜리: 「14:00 발표」·「10:00 계약」·「10:00 입주」. 마감 성격(신청 취소 마감·주택 물색 마감 등)은 「18:00 마감」.
    - 시각이 없으면 시각만 뺀다.
    - D-day와 「오늘」은 쓰지 않는다.
  - 날짜 표기는 앱의 기존 함수(`formatMonthDotDayWeekday`, 「11.16 (월)」)를 쓴다.
- `frontend/src/features/home/components/ScheduleCalendar.tsx`
  - 점: 그날 걸친 일정마다 색 점을 둔다. 내 신청이 먼저이고 최대 3개다.
  - 고른 날: 구분선 아래에 「10월 30일 (금) 일정 3개」 머리를 둔다.
  - 줄: 「● 일정 종류」 / 공고 이름 한 줄 / 아래 줄 문구, 오른쪽 ›.
  - 넘치면 「외 n건 일정 탭에서 보기」 → `/schedule?date=…`(그날 카드 열기는 -670).
  - (11/11 범위 추가) 일정 탭 전체로 가는 「전체 보기 ›」를 제목 줄 오른쪽에 둔다(내 공고와 같은 모양) → `/schedule`.
  - (11/11 변경) 범례는 날짜 밑 점 바로 아래 오른쪽, 고른 날 목록 위 구분선 위에 둔다. 위는 주간 달력과 범례, 아래는 고른 날 목록이다.
  - 누르면 가는 곳: 내 신청은 신청 상세(서류 제출은 서류 체크), 관심 지역은 공고 상세.
- `frontend/src/features/home/components/ScheduleLegend.tsx`(새로 만들기): 「● 내 신청 ● 관심 지역 공고」.
- `frontend/src/features/home/screens/HomeScreen.tsx`
  - 「공고 일정」 제목 줄 오른쪽에 「전체 보기 ›」를 둔다(처음 계획의 범례 자리, 11/11 변경).
  - B1 신청 기록에서 「공고 id → 신청 기록 id」를 만들어 달력에 넘긴다(열린 질문 1).
  - (11/11 범위 추가) 화면을 위에서 아래로 당기면 새로고침한다. 홈 세 영역(A20·A21·B1) 중 지금 화면에 쓰는 요청만 다시 부른다.
- `frontend/src/theme/colors.ts`: `scheduleMineDot #ED90A7`, `scheduleInterestDot #8BBCDF`를 더한다. 일정 탭 막대 색(`scheduleMine` 등)은 -670에서 바꾼다.
- `frontend/assets/icons/schedule-dot.svg`: 홈 말고는 쓰는 곳이 없어 지운다.
- `docs/api/notice-analysis-api.md` A21 `includeOverlapping`: 「홈은 쓰지 않는다」 → 「홈도 쓴다(-669)」.
- 「스크랩만 보기」 토글은 코드에 이미 없다. 확인만 한다.

## 검증 — 단계 → 확인 방법

- 기간 묶기·줄 문구·정렬 → `npm test`. 새 테스트와 기존 `schedulePeriods`·`calendarSelection`·`api` 테스트가 통과해야 한다.
- 타입·lint·형식 → `npm run typecheck`, `npm run lint`, `npm run format:check`.
- 화면 → mock 모드 웹 미리보기(다른 세션이 쓰지 않는 포트)에서 확인한다.
  - 점 색·개수, 제목 줄 범례.
  - 기간 중간 날에도 관심 지역 점이 보인다.
  - 3줄 제한과 「외 n건」.
  - 줄 문구, › 이동(신청 상세·서류 체크·공고 상세).
- 일정 탭이 그대로인지 → mock 모드에서 일정 탭 달력 막대가 전과 같은지 본다.
- 당겨서 새로고침 → 웹은 당기기를 지원하지 않아 Android 에뮬레이터(Expo Go)에서 당겨 보고, 새로고침 표시가 나왔다 사라지는지 확인한다.

## 하지 않을 것

- 일정 탭 막대 색·그날 카드·`date` 파라미터로 카드 열기(-670).
- BE A21 응답 변경(신청 기록 id 추가 등).
- 홈 「내 공고」·「내게 맞는 공고」 영역.

## 열린 질문

1. **신청 상세로 가려면 신청 기록 id가 필요한데 A21에는 없다.**
   - 권장: 홈이 이미 부르는 B1(진행 중 신청 기록 카드)에서 공고 id로 찾는다. B1을 못 받았거나 공고 미연결이면 공고 상세로 간다.
   - 다른 방법은 BE에 A21 `applicationId` 추가를 요청하는 것이다.
2. **홈이 `schedule/schedulePeriods`의 함수를 가져온다.** 기능 README의 「가져와도 되는 것」(types·labels·api·queryKeys·mock·끼워 쓰는 컴포넌트)에 없는 회색 지대다.
   - 권장: 일정 탭도 이미 `home/types`를 가져다 쓰고 있으니, 이번에는 그대로 가져온다.
   - 다른 방법은 기간 묶기를 `src/utils/`로 옮기는 것이다. 그러면 일정 탭 파일까지 바뀌어 -670과 겹친다.
