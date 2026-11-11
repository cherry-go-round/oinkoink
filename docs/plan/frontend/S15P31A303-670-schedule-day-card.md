# S15P31A303-670 — 일정 탭 막대·그날 카드 다듬기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-670
- 브랜치: `feat/S15P31A303-670-schedule-day-card` (669 브랜치에서 시작. 열린 질문 1)
- 완료 기준:
  - [ ] 막대·범례가 C5안 색이고, 두 막대 글자가 같은 굵기·크기다.
  - [ ] 보기 필터가 없다.
  - [ ] 6주짜리 달이 스크롤 없이 보이고, 하루 4개 이상인 날은 「+n」으로 보인다.
  - [ ] 날짜나 「+n」을 누르면 그날 카드가 열리고, 밀어서 날짜를 옮기고, 「‹ 오늘」과 바깥 누름·뒤로 가기가 동작한다.
  - [ ] 카드 줄이 홈과 같은 모양이고, 누르면 정해진 화면으로 간다.
  - [ ] 홈에서 특정 날짜로 들어오면 그날 카드가 열린다.

## 왜 필요한가

일정 탭 달력은 아직 예전 모양(파랑·회색 막대, 달력 아래 날짜 목록)이다.

- 하루 일정이 많으면 주 줄이 끝없이 늘어나 한 화면에 달이 다 들어오지 않는다.
- 날짜별 상세가 달력 아래 목록이라, 눌러도 무엇이 바뀌었는지 잘 보이지 않는다.

11/11 확정 시안(C5안 색, 막대 3줄 + 「+n」, 그날 카드)과 홈(-669)의 줄 모양·이동 규칙에 맞춘다.

## 할 일 — 파일 단위

- `frontend/src/theme/colors.ts`
  - 일정 탭 막대 색을 C5안으로 바꾼다.
    - 내 신청: 바탕 `#FFC4D1`, 글자 `#4E1127`
    - 관심 지역: 바탕 `#DDEFFE`, 글자 `#002D44`
  - 주 구분선은 막대 색과 떼어 기존 구분선 색을 쓴다.
- `frontend/src/theme/spacing.ts`: 주 줄 높이 96, 막대 높이·줄 간격을 시안 값(날짜 30, 줄 20, 막대 17, 3줄)으로 맞춘다.
- `frontend/src/features/schedule/schedulePeriods.ts`(+ 테스트): 한 주에 보이는 막대를 고른다.
  - 3줄까지만 그린다.
  - 그날 일정이 4개 이상이면 그날이 걸린 3번째 줄 막대는 그리지 않는다.
  - 대신 그 칸에 「+(안 그린 수)」를 둔다.
- `frontend/src/features/schedule/components/MonthCalendar.tsx`
  - 막대 글자를 두 종류 모두 같은 굵기·크기로 바꾼다(Bold 11).
  - 주 줄 높이를 고정하고 「+n」을 그린다.
  - 날짜·「+n」을 누르면 그날 카드를 연다.
- `frontend/src/features/schedule/components/ScheduleLegend.tsx`: C5안 색, 「내 신청」 먼저, 달력 아래 왼쪽.
- `frontend/src/features/schedule/components/DayScheduleCard.tsx`(새로 만들기): 그날 카드.
  - 투명 `Modal`을 쓴다. 바깥을 누르거나 Android 뒤로 가기를 하면 닫힌다.
  - 날짜를 카드 밖에 크게 쓴다. 예: 「11월 19일 목 · 일정 4개」.
  - 가로 페이징 목록으로 양옆으로 밀어 전날·다음 날로 간다. 보고 있는 달 안에서만 넘긴다(열린 질문 2).
  - 「‹ 오늘」 버튼이 있다. ×는 없다.
  - 일정이 없는 날은 「이 날은 일정이 없어요」.
- `frontend/src/features/schedule/scheduleRows.ts`(옮기기)
  - 홈 -669의 `home/scheduleRows.ts`(+ 테스트)를 일정 탭 기능으로 옮겨 홈과 카드가 같이 쓴다.
  - 기능 README상 홈이 일정 탭 파일을 가져오는 것은 669에서 정한 것과 같은 범위다.
- `frontend/src/features/schedule/components/ScheduleDayRow.tsx`(새로 만들기)
  - 줄 하나(「● 종류」/공고 이름/시각·동작, ›)를 컴포넌트로 뺀다.
  - 홈 `ScheduleCalendar`와 그날 카드가 같이 쓴다. 다른 화면에 끼워 쓰는 컴포넌트라 기능 README의 「가져와도 되는 것」에 든다.
- `frontend/src/features/home/components/ScheduleCalendar.tsx`: 줄을 `ScheduleDayRow`로 바꾼다. 화면 모양은 그대로다.
- `frontend/src/features/schedule/screens/ScheduleScreen.tsx`
  - 달력 아래 날짜 목록을 없애고 그날 카드로 바꾼다.
  - `?date=`로 들어오면 그달로 가서 그날 카드를 연다.
  - 이동 규칙은 `getScheduleItemRoute`로 홈과 하나로 한다(내 신청 → 신청 상세, 서류 제출 → 서류 체크, 관심 지역 → 공고 상세).
- `frontend/src/features/schedule/components/DayScheduleList.tsx`: 쓰는 곳이 없어 지운다.
- 「보기 필터」: 지금 일정 탭 코드에 이미 없다(시안에만 있었다). 확인만 한다.
- (11/11 범위 추가, 사용자 확인) 시안을 그대로 맞춘다.
  - 화면 제목 22 Bold, 좌우 여백 16, 달 이름 17 Bold.
  - 요일·날짜 글자 크기·색, 막대 네 모서리 둥글게, 막대 글자 「공고 이름 + 일정 이름」.
  - 그날 카드 크기·옆 카드 끝·「‹ 오늘」 버튼.
- (11/11 범위 추가, 사용자 확인) `frontend/assets/fonts/Pretendard-SemiBold.otf`
  - 시안의 SemiBold 글자가 Bold로 나와 두꺼워서 추가한다.
  - 기존 세 파일과 같은 Pretendard v1.3.9 공식 배포본에서 가져온다.
  - `_layout.tsx` `useFonts`와 `typography.ts`에 SemiBold 스타일을 더한다. 홈 공고 일정 줄도 같은 줄 컴포넌트라 함께 SemiBold가 된다.
- (11/11 범위 추가, 사용자 요청) 그날 일정 줄 아래 줄에 「오늘」 표기를 넣는다.
  - 하루짜리 일정이 오늘이면 「오늘 10:00 발표」·「오늘 18:00 마감」.
  - 기간 마감이 오늘이면 날짜 대신 「오늘 18:00 마감」.
  - 홈 공고 일정과 그날 카드가 같은 줄 컴포넌트라 둘 다 바뀐다.

## 검증 — 단계 → 확인 방법

- 막대 줄 고르기·「+n」 계산 → `schedulePeriods.test.ts`에 테스트를 더한다.
  - 하루 3개
  - 하루 4·5개
  - 3번째 줄 막대가 넘치는 날을 걸칠 때
- 줄 문구·이동 → 옮긴 `scheduleRows.test.ts`가 그대로 통과해야 한다.
- 전체 → `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`.
- 화면 → mock 웹 미리보기(375×812)에서 확인한다.
  - 6주 달이 스크롤 없이 보이는지
  - 「+n」
  - 카드 열기·밀기·「‹ 오늘」·바깥 누름
  - 줄 › 이동
  - 홈 「외 n건」·`/schedule?date=…`로 그날 카드가 열리는지
  - 홈 공고 일정 줄이 전과 같은지
- Android 뒤로 가기로 카드가 닫히는지 → 에뮬레이터를 쓸 수 있으면 확인하고, 못 하면 결과 문서에 남긴다.

## 하지 않을 것

- 달을 넘어가는 카드 넘기기(열린 질문 2에서 다르게 정하면 바꾼다).
- 직접 할 일(PRE-01, 1차 제외).
- 홈 화면 모양 변경(줄 컴포넌트만 바꾸고 보이는 것은 그대로).
- BE·API 변경.

## 열린 질문

1. **브랜치 기준**: 669(MR !448)의 줄 문구·이동 규칙을 그대로 쓰려고 669 브랜치에서 시작했다.
   - 권장: 669가 develop에 머지되면 670을 develop에 rebase한 뒤 MR을 연다. 그 전에는 push만 하거나 Draft로 둔다.
2. **카드 넘기기 범위**: 그날 카드를 밀어 넘길 때 보고 있는 달 안에서만 넘긴다.
   - 권장: 달 안에서만 넘긴다. 다른 달의 일정은 아직 불러오지 않았기 때문이다.
   - 달을 넘겨야 하면 카드 끝에서 다음 달을 불러오는 작업이 더 든다.
