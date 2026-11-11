# S15P31A303-669 — 홈 공고 일정 카드 다듬기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-669
- 브랜치: `feat/S15P31A303-669-home-schedule-card`
- 계획서: [S15P31A303-669-home-schedule-card.md](../../plan/frontend/S15P31A303-669-home-schedule-card.md)
- 한 줄 요약: 홈 공고 일정이 일정을 기간으로 묶어 보여 준다. 관심 지역 공고는 접수 기간 내내, 내 신청은 핑크 점으로 구분한다. 고른 날 줄은 확정 시안(M6-b)대로 보이고, 줄을 누르면 일정 탭과 같은 규칙으로 이동한다. 제목 줄 「전체 보기」로 일정 탭에 가고, 홈을 당겨서 새로고침할 수 있다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `frontend/src/features/schedule/schedulePeriods.ts` | 점 → 기간 묶기를 임의 범위로 쓰는 `toScheduleItemsInRange`를 뺐다. 기존 `toScheduleItems`는 달 범위로 이 함수를 부른다 |
| `frontend/src/features/home/api.ts` | A21을 `includeOverlapping: true`로 부르고, 4주 범위의 `ScheduleItem[]`을 돌려준다. 내 신청 공고의 관심 지역 일정은 뺀다 |
| `frontend/src/features/home/types.ts` | 점 단위 `ScheduleEvent`를 지웠다 |
| `frontend/src/features/home/calendarSelection.ts` | 「그날 일정」을 그날 걸친 기간으로 고른다(`filterDayItems`, `findFirstScheduleDate`) |
| `frontend/src/features/home/scheduleRows.ts` (새 파일) | 고른 날 줄의 종류·아래 줄 문구, 순서, 누르면 가는 곳 |
| `frontend/src/features/home/components/ScheduleCalendar.tsx` | 색 점(최대 3개), 날짜 밑 점 바로 아래 범례, 구분선 아래 고른 날 머리·줄·›, 「외 n건 일정 탭에서 보기」 |
| `frontend/src/features/home/components/ScheduleLegend.tsx` (새 파일) | 「● 내 신청 ● 관심 지역 공고」 |
| `frontend/src/features/home/screens/HomeScreen.tsx` | 제목 줄 오른쪽 「전체 보기 ›」 → 일정 탭(11/11 범위 추가). B1의 「공고 id → 신청 기록 id」를 달력에 넘긴다. 당겨서 새로고침(11/11 범위 추가) |
| `frontend/src/theme/colors.ts`, `spacing.ts` | `scheduleMineDot #ED90A7`, `scheduleInterestDot #8BBCDF`, 점 크기 5·6 |
| `frontend/assets/icons/schedule-dot.svg` | 쓰는 곳이 없어 지웠다 |
| `docs/api/notice-analysis-api.md` | A21 `includeOverlapping`: 「홈은 쓰지 않는다」 → 「홈도 쓴다(-669)」 |
| 테스트 | `api.schedules.test.ts`·`scheduleRows.test.ts`(새 파일), `calendarSelection.test.ts`·`api.region.test.ts`·`schedulePeriods.test.ts` 수정 |

## 3. 코드

- **기간 묶기 재사용**
  - 홈은 4주 범위라 달 단위인 `toScheduleItems`를 그대로 쓸 수 없었다. 그래서 범위 함수를 하나 빼고, 일정 탭은 그 함수를 달 범위로 부르게만 바꿨다. 일정 탭 동작은 그대로다.
  - 홈이 `schedule/schedulePeriods`를 가져오는 것은 계획서 열린 질문 2의 결정을 따랐다.
- **같은 공고 한 번만**: A21에서 `isMyApplication`인 공고 id를 모으고, 그 공고의 관심 지역 일정을 뺀다.
- **누르면 가는 곳**
  - A21에는 신청 기록 id가 없다. 홈이 이미 부르는 B1(진행 중 신청 기록)에서 공고 id로 찾는다.
  - 같은 공고에 기록이 둘이면 먼저 온(최근 등록) 기록을 쓴다.
  - 못 찾으면 공고 상세로 간다. 경로 고르기는 `getScheduleItemRoute`로 빼서 테스트했다.
- **아래 줄 문구**
  - 시안 규칙(첫날 「시작 · 마감」, 중간 날 「날짜 마감」, 마지막 날 「시각 마감」, 하루짜리 「시각 + 동작」)을 `getScheduleDetailText`에서 만든다.
  - 기타(`OTHER`)·모르는 코드의 하루짜리는 동작을 알 수 없어 시각만 쓴다.
  - 날짜는 앱의 기존 표기 「11.16 (월)」을 쓴다. 시안은 「11.16(월)」처럼 띄어 쓰지 않았다.
- **점**: 그날 걸친 일정마다 색 점을 둔다. 내 신청이 먼저이고 최대 3개다. 시안대로 숫자 아래에 둔다(이전에는 숫자 위).
- **범례·전체 보기 위치**(11/11 사용자 결정)
  - 처음 계획의 제목 줄 범례(H1) 자리에는 일정 탭으로 가는 「전체 보기 ›」를 두었다. 내 공고와 같은 모양이다.
  - 범례는 날짜 밑 점 바로 아래 오른쪽에 붙이고, 그 아래 구분선 밑으로 고른 날 목록을 둔다. 그래서 위는 주간 달력과 범례, 아래는 목록으로 나뉜다.
  - 범례는 목록 밖에 있어서, 고른 날 일정이 없어도 보인다.
- **당겨서 새로고침**(11/11 사용자 요청으로 범위 추가)
  - 홈 `ScrollView`에 `RefreshControl`을 붙였다.
  - 당기면 탭 복귀(`useRefetchOnFocus`)와 같이 `homeKeys.all` 중 켜져 있는 요청(A20·A21·B1)만 다시 부른다. 관심 지역을 읽기 전처럼 꺼 둔 요청은 부르지 않는다.
  - 표시는 남색이고, 위 안전 영역만큼 내려 그린다.
- **글자 굵기**: 앱 글꼴에 SemiBold가 없어, 시안의 SemiBold는 가까운 기존 스타일로 바꿨다. 종류는 11 Bold, 공고 이름은 15 Bold, ›는 18 Medium이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `npm test` | 66개 묶음, 817개 통과. 이후 경로 테스트를 더하고 `npx jest src/features/home src/features/schedule`로 51개 통과 |
| `npm run typecheck` | 통과 |
| `npm run lint` | 통과(오류·경고 없음) |
| `npm run format:check` | 통과 |
| mock 웹 미리보기(375×812, 포트 8090) 홈 | 날짜 아래 핑크·하늘 점(최대 3개). 당시 범례는 제목 줄 오른쪽(이후 위치를 바꿈, 아래 줄) |
| 같은 미리보기 홈 기간 표시 | 관심 지역 접수 기간의 중간 날에도 점이 보이고, 아래 줄이 「10.30 (금) 17:00 마감」·「12.31 (목) 마감」·「마감」으로 바뀐다 |
| 같은 미리보기 홈 이동 | 내 신청 「행복주택 A · 서류 제출」을 누르면 B1에 그 공고가 없어 공고 상세(`/announcements/mock-notice-happy-a`)로 간다 |
| 같은 미리보기 일정 탭 | 10월 달력 막대·목록이 전과 같다 |
| 새로고침 추가 뒤 `npm run typecheck`·`npm run lint`·`npx jest src/features/home` | 통과(home 32개) |
| 새로고침 추가 뒤 웹 미리보기 홈 | 오류 없이 열린다(웹은 당기기를 지원하지 않아 동작은 확인 못 함) |
| 「전체 보기」·범례 위치 변경 뒤 `npm run typecheck`·`npm run lint`·`npx jest src/features/home` | 통과(home 32개) |
| 같은 웹 미리보기 홈 | 제목 줄 오른쪽에 「전체 보기 ›」, 날짜 밑 점 바로 아래 범례, 그 아래 구분선과 고른 날 목록이 보인다. 「전체 보기」를 누르면 `/schedule`로 간다 |

- 생략·실행 불가 항목과 이유
  - 「외 n건 일정 탭에서 보기」: mock 데이터에 하루 일정이 4개 이상인 날이 없어 화면에서 보지 못했다.
  - 신청 상세·서류 체크 이동: mock의 A21 내 신청 공고가 B1 mock에 없어 화면에서 확인하지 못했다. 두 경로는 `getScheduleItemRoute` 단위 테스트로 확인했다.
  - 실기기(Android) 확인은 하지 않았다. 당겨서 새로고침도 에뮬레이터에서 당겨 보지 못했다. 다른 세션이 에뮬레이터를 쓰고 있었다(adb reverse 8082).
- 최신 기준 브랜치 반영 여부: 첫 두 커밋은 `origin/develop`에 rebase한 뒤 전체 검사(66개 묶음, 820개)를 통과하고 push했다(MR !448, CI 통과). 이번 추가 커밋은 push 전에 다시 반영한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 다만 「외 n건」과 신청 상세 이동은 위처럼 화면 대신 테스트로만 확인했다.
- 남은 작업·위험
  - 「외 n건」은 일정 탭으로 `date`를 넘긴다. 그날 카드를 여는 것은 -670에서 한다. 그 전까지는 일정 탭 첫 화면이 열린다.
  - 같은 공고에 진행 중 신청 기록이 둘 이상이면 최근 기록으로 간다. 정확히 하려면 A21에 신청 기록 id가 필요하다(BE).
  - 당겨서 새로고침은 Android에서 직접 당겨 보는 확인이 남았다.
- 전달 상태: 첫 두 커밋은 push해 MR !448(develop 대상)에 올렸다. 「전체 보기」·범례 위치 변경은 미커밋이다. 머지 전.
