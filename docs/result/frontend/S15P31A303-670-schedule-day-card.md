# S15P31A303-670 — 일정 탭 막대·그날 카드 다듬기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-670
- 브랜치: `feat/S15P31A303-670-schedule-day-card` (669 브랜치 `f4f6c967`에서 시작)
- 계획서: [S15P31A303-670-schedule-day-card.md](../../plan/frontend/S15P31A303-670-schedule-day-card.md)
- 한 줄 요약: 일정 탭을 Figma 「최종 후보」 C5안대로 바꿨다.
  - 막대 색과 글자를 시안에 맞췄다.
  - 6주 달도 한 화면에 들어오고, 넘치는 날은 「+n」으로 보인다.
  - 날짜를 누르면 그날 카드가 열린다. 밀어서 날짜를 넘기고, 「‹ 오늘」로 돌아가고, 바깥을 누르거나 뒤로 가기로 닫는다.
  - 시안의 SemiBold 글꼴을 추가했다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/src/features/schedule/schedulePeriods.ts` | `layoutWeekSegments`(3줄까지 + 칸별 「+n」 수)를 더했다. 막대 글자 `getScheduleTitle`은 「공고 이름 + 일정 이름」 |
| `frontend/src/features/schedule/components/MonthCalendar.tsx` | 시안 값으로 다시 그렸다. 주 줄 96 고정, 막대 3줄, 「+n」, 날짜 13 Medium, 요일 색, 막대 둥근 모서리 |
| `frontend/src/features/schedule/components/ScheduleLegend.tsx` | C5안 색, 「내 신청」 먼저, 왼쪽 |
| `frontend/src/features/schedule/components/DayScheduleCard.tsx` (새 파일) | 그날 카드(Modal, 화면 세로 가운데, 끌어서 넘기기, 양옆 전날·다음 날 카드, 「‹ 오늘」) |
| `frontend/src/features/schedule/daySwipe.ts`(+ 테스트, 새 파일) | 끈 거리·속도로 넘길 방향 정하기 |
| `frontend/src/features/schedule/components/ScheduleDayRow.tsx` (새 파일) | 그날 일정 줄. 홈과 그날 카드가 같이 쓴다(그날 카드는 큰 크기) |
| `frontend/src/features/schedule/scheduleRows.ts`(+ 테스트) | 669의 `home/scheduleRows.ts`를 옮겼다(내용 같음) |
| `frontend/src/features/schedule/screens/ScheduleScreen.tsx` | 달력 아래 목록을 그날 카드로 바꿨다. `?date=`로 그날 카드를 연다. 제목·여백은 시안 값 |
| `frontend/src/features/schedule/components/DayScheduleList.tsx` | 지웠다(쓰는 곳 없음) |
| `frontend/src/features/home/components/ScheduleCalendar.tsx` | 줄을 `ScheduleDayRow`로 바꿨다(모양 같음, 글자만 SemiBold). 「외 n건」이 `openedAt`을 같이 넘긴다 |
| `frontend/assets/fonts/Pretendard-SemiBold.otf` (새 파일) | Pretendard v1.3.9 공식 배포본 `public/static/`. 기존 Regular·Medium·Bold와 해시가 같은 배포본에서 꺼냈다 |
| `frontend/src/app/_layout.tsx`, `frontend/src/theme/typography.ts` | SemiBold 글꼴 등록, SemiBold·시안 크기 텍스트 스타일 |
| `frontend/src/theme/colors.ts`, `spacing.ts` | 막대 C5안 색, 요일 색, 카드 뒤 막·옆 카드 색, 달력·카드 크기 |

## 3. 코드

- **막대 3줄과 「+n」**
  - 한 주의 막대를 전부 줄에 나눈 뒤, 1·2번째 줄은 그대로 그린다.
  - 3번째 줄은 걸친 날 중 일정이 4개 이상인 날이 있으면 뺀다.
  - 칸마다 「일정 수 − 그린 막대 수」를 3번째 줄 자리의 「+n」으로 보인다.
  - 시안의 규칙(하루 3개까지는 막대, 4개 이상은 막대 2개 + 「+n」)이 그대로 나온다.
- **그날 카드**
  - 투명 `Modal`로 띄워서 Android 뒤로 가기(`onRequestClose`)로 닫힌다.
  - 날짜 제목부터 「‹ 오늘」까지 한 덩어리를 안전 영역의 세로 가운데에 둔다. Figma에서도 96~696으로 화면 812의 가운데다. 「‹ 오늘」이 없을 때도 자리를 비워 둬서 카드가 위아래로 움직이지 않는다.
  - **넘기기(11/11 사용자 요청)**: 전날·그날·다음 날 카드 세 장을 가로로 놓았다(양옆은 화면 끝에 12만 보인다). `PanResponder` + `Animated`로 손가락(웹은 마우스)을 따라 움직인다.
    - 카드 폭의 1/4 넘게 끌거나 빠르게 튕기고 놓으면 옆 카드가 가운데로 미끄러져 들어오고 날짜가 바뀐다(`daySwipe.ts`).
    - 짧게 끌면 제자리로 돌아온다. 달의 첫날·마지막 날 끝에서는 덜 따라온다.
    - 옆 카드를 눌러도 그날로 넘어간다.
  - 옆 카드는 불투명하게 두고 얇은 어두운 막만 씌운다. 시안의 흰색 85%와 같은 진하기다. 투명도를 낮추면 뒤 달력이 비쳐서 이렇게 했다.
  - 앱은 네이티브 애니메이션(`useNativeDriver`)을 쓴다. 웹은 지원하지 않아 JS로 움직인다.
  - 보고 있는 달 안에서만 넘긴다(계획서 열린 질문 2).
- **줄을 누르면**
  - 카드를 먼저 닫고 화면을 옮긴다. `Modal`은 다음 화면 위에 남기 때문이다. 이동 규칙은 홈과 같은 `getScheduleItemRoute`다.
  - 끄는 중과 놓은 직후 0.1초는 줄 누름을 막는다. 웹은 끌고 놓은 자리의 줄에 누름이 한 번 더 들어온다.
  - 넘기는 중에 카드를 닫았으면 넘기기가 끝나도 카드를 다시 열지 않는다.
- **홈에서 `?date=`로 들어올 때**
  - 렌더 중에 한 번 반영한다(lint 규칙상 effect 안에서 state를 바꾸지 않는다). 그달로 가서 그날 카드를 연다.
  - 웹에서는 파라미터를 지울 수 없었다. 그래서 홈이 누를 때마다 바뀌는 `openedAt`을 같이 넘긴다. 같은 날짜를 다시 눌러도 다시 열리고, 탭에 그냥 돌아올 때는 다시 열리지 않는다.
- **「오늘」 표기(11/11 사용자 요청)**
  - 하루짜리 일정(발표·계약·마감 등)이 오늘이면 아래 줄 앞에 「오늘」을 붙인다. 예: 「오늘 10:00 발표」.
  - 기간 마감이 오늘이면 「오늘 18:00 마감」으로 쓰고, 다른 날을 볼 때도 마감 날짜 대신 「오늘」을 쓴다.
  - 기타(OTHER)처럼 동작 이름이 없는 일정은 시각만 둔다.
  - `ScheduleDayRow`가 `today`를 받아 홈 공고 일정과 그날 카드에 함께 적용된다.
- **달력 고른 날짜**: 아래 목록이 없어져서, 고르기 전에는 하늘색 원을 그리지 않는다(시안처럼 오늘 원만). 카드에서 본 날짜가 하늘색 원으로 남는다.
- **글꼴**
  - 시안의 SemiBold 자리를 새 SemiBold 스타일로 바꿨다.
    - 막대(11/15, 자간 -2%), 「+n」(10)
    - 줄의 종류(11·12)·공고 이름(15·17)
    - 「‹ 오늘」(18·16)
  - 시안에 17·30 크기가 있어 `title17Bold`·`title30Bold`·`body16Medium`도 더했다.
- **알려 둘 차이**: 카드 뒤 막의 흐림(blur 8)은 넣지 않았다. 흐림 라이브러리가 없어 색만 맞췄다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test` | develop rebase·「오늘」 표기 후 69개 묶음, 851개 통과(넘기기 방향 `daySwipe.test.ts`, 「오늘」 표기 `scheduleRows.test.ts` 포함) |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과 |
| `npm run format:check` | 통과 |
| `schedulePeriods.test.ts` `layoutWeekSegments` | 하루 3개(「+n」 없음), 4·5개(「+2」·「+3」), 3번째 줄 기간이 넘치는 날을 걸칠 때 |
| mock 웹 미리보기(375×812) 11월 달력 | 시안처럼 제목 22, 날짜 13, 요일 색, 막대 색·둥근 모서리·「공고 이름 + 일정 이름」, 범례 왼쪽. 5주 달이 스크롤 없이 보인다 |
| 같은 미리보기 그날 카드 | 날짜를 누르면 화면 세로 가운데에 열린다. 양옆에 전날·다음 날 카드 끝이 보이고, 바깥을 누르면 닫힌다 |
| 같은 미리보기 마우스로 끌기 | 왼쪽으로 끌면 11/6 → 11/7, 오른쪽으로 끌면 11/12 → 11/11로 미끄러져 넘어간다. 끄는 동안 카드가 비치지 않고 글자가 선택되지 않는다. 놓은 자리의 줄은 눌리지 않는다(경로가 `/schedule` 그대로). 개발용 웹은 넘어가기까지 0.7~0.9초 걸렸다 |
| 같은 미리보기 「‹ 오늘」 | 오늘이 있는 달에서 다른 날을 열면 버튼이 보인다 |
| 같은 미리보기 줄 이동 | 「제주 청년 매입임대」를 누르면 카드가 닫히고 신청 상세(`/applications/mock-record-1`)로 간다 |
| 같은 미리보기 `?date=2026-11-27`·`2026-11-06` | 그달로 가서 그날 카드가 열린다 |
| 같은 미리보기 「오늘」 표기 | mock 기준일을 잠깐 10/30으로 바꿔 그날 카드를 열었다. 경기행복주택 줄이 「오늘 17:00 마감」, 다른 날 마감은 「12.31 (목) 마감」 그대로였다. 확인 후 mock을 되돌렸다 |
| 같은 미리보기 글꼴 | `Pretendard-SemiBold` 포함 네 글꼴 모두 `loaded` |

- 생략·실행 불가 항목과 이유
  - 「+n」: mock 데이터에 하루 4개 이상인 날이 없어 화면에서 못 봤다. 단위 테스트로 확인했다.
  - Android 뒤로 가기로 카드 닫기: 에뮬레이터를 다른 세션이 쓰고 있어 확인하지 못했다(`onRequestClose`로 처리).
  - 6주짜리 달: mock 일정이 있는 10·11월이 5주라 6주 달은 화면으로 보지 못했다. 주 줄 높이는 96 고정이다.
  - Android에서 손가락으로 넘기는 느낌(네이티브 애니메이션)은 에뮬레이터를 쓰지 못해 확인하지 못했다.
  - 홈 「외 n건」으로 같은 날짜를 두 번 여는 흐름은 mock에 하루 4개 이상인 날이 없어 홈에서 직접 누르지 못했다. `?date=&openedAt=` 주소로 확인했다.
- 최신 기준 브랜치 반영 여부: 669 브랜치(`f4f6c967`) 위에서 작업한 뒤, 669 머지(!448) 후 develop(`480d0108`)에 rebase했다. rebase 후 테스트·타입 체크·lint·형식 검사를 다시 돌려 통과했다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「뒤로 가기로 닫기」는 Android에서 직접 확인하지 못했다(코드는 `onRequestClose`).
  - 나머지는 화면 또는 테스트로 확인했다.
- 남은 작업·위험
  - 앱 용량이 SemiBold 글꼴만큼(약 1.6MB) 늘어난다.
  - 다른 화면에도 시안이 SemiBold인 곳이 있으면 Bold로 그려져 있을 수 있다. 이번에는 일정 막대·그날 일정 줄·그날 카드만 바꿨다.
- 전달 상태: MR !459 리뷰 대기, 미머지.
