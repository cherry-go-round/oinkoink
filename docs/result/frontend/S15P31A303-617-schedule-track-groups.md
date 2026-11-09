# S15P31A303-617 — 신청 방법·순위별 접수 일정 묶어 보이기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-617
- 브랜치: `feat/S15P31A303-617-schedule-track-groups`
- 계획서: [S15P31A303-617-schedule-track-groups.md](../../plan/frontend/S15P31A303-617-schedule-track-groups.md)
- 한 줄 요약
  - A16 일정에 `appliesIf`(신청 방법·순위·소득 구간)를 내려 준다.
  - 「전체 일정」은 신청 방법이 둘 이상이면 인터넷·현장·방문 탭으로 나누고, 순위·소득 구간은 이름 옆 배지로 붙인다.
  - 구분 없는 공고는 지금과 같다.
  - 단계 이름은 공고 원문 표기(「신청접수」)를 쓰고, 원문이 없을 때만 코드 이름(「접수」)을 쓴다. 「원문 표기:」 줄은 없앴다(MR 뒤 사용자 요청).

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/.../notice/domain/ScheduleAppliesIf.java`(새) | `applies_if_key` → `[{key, values}]`. 쉼표 조각 중 `=`가 없으면 앞 키의 값 |
| `backend/.../notice/application/NoticeQueryRepository.java` | `ScheduleItem`에 `appliesIf`. 기존 10개 인자 보조 생성자는 빈 목록 |
| `backend/.../notice/infrastructure/JdbcNoticeQueryRepository.java` | `payload_json.applies_if_key`를 풀어 넣음 |
| `backend/.../notice/application/dto/response/ScheduleResponse.java` | `Event.appliesIf: List<AppliesIf(key, values)>` |
| `backend/.../notice/application/NoticeDetailService.java` | `toEvent`가 `appliesIf`를 실음 |
| `backend/.../notice/presentation/api/NoticeDetailExamples.java`, `docs/api/notice-analysis-api.md` | A16 예시·필드 표·BE 구현에 `appliesIf` |
| `backend/src/test/.../ScheduleAppliesIfTest.java`(새), `NoticeDetailServiceTest.java` | 값 모양 4가지, SH428 접수(인터넷·방문)와 공통 일정 |
| `frontend/.../announcementDetail/types.ts` | `ScheduleEvent.appliesIf?`, `ScheduleAppliesIf` |
| `frontend/.../announcementDetail/labels.ts` | `listScheduleChannelGroups`, `listScheduleChannelTabs`, `filterScheduleEventsByChannel`, `listScheduleConditionLabels`, 탭 이름. `getScheduleEventName`은 원문 표기 우선, `getScheduleSourceNote`는 지움 |
| `frontend/.../components/schedule/ScheduleChannelTabs.tsx`(새) | 신청 방법 탭(상태 탭 `StatusTabs` 모양) |
| `frontend/.../components/schedule/ScheduleTab.tsx` | 탭 선택 상태, 탭별 일정 거르기 |
| `frontend/.../components/schedule/ScheduleTimeline.tsx` | 이름 옆 `Badge`(neutral), 「원문 표기:」 줄 제거 |
| `frontend/.../announcementDetail/mocks.ts` | `lh-wonjong-national-waitlist`에 인터넷·현장 × 1~3순위 접수 일정(LH 평택송화 꼴) |
| `frontend/.../announcementDetail/labels.test.ts` | 탭·거르기·배지 5개, 단계 이름 2개 |

## 3. 코드

### 조사 (개발 DB, 읽기 전용)

공개 차수 기준 22개 공고 버전의 일정 115행 중 9개 공고 41행에 구분이 있었다.

- `CHANNEL`: `ONLINE`·`ONSITE`·`VISIT`·`ONLINE_PC`·`ONLINE_MOBILE`
- `RANK`: `1`·`2`·`3`·`1_PRIORITY`·`1_GENERAL,2`·`1,2,3`
- `INCOME`: `LE50`·`50TO70`

값 목록에 쉼표가 들어가서(`INCOME=50TO70,RANK=1,2,3`) 쉼표로만 자르면 `2`·`3`이 키처럼 보인다. 그래서 `=`가 없는 조각은 앞 키의 값으로 붙인다.

### BE

- 푸는 규칙은 도메인 record `ScheduleAppliesIf.parse`에 두었다. 조회 구현은 DB 문자열을 넘기기만 하고, 응답 DTO는 같은 모양(`AppliesIf`)으로 옮긴다.
- 코드(`ONLINE`·`1_PRIORITY` 등)는 바꾸지 않고 그대로 내려 준다. 사람이 읽는 이름은 FE가 붙인다(일정 코드와 같은 방식).
- 가독성 검토(검사 결과와 별개)
  - `ScheduleItem`은 칸이 12개로 늘었다. 원문이 없고 모두에게 같은 일정을 만드는 보조 생성자를 그대로 두어, 다른 모듈 테스트의 생성부가 바뀌지 않는다.
  - 남은 한계: 보조 생성자는 `sourceText`·`appliesIf`를 비운다. 새 생성부가 이 둘을 빠뜨려도 컴파일에서 드러나지 않는다.

### FE

- 신청 방법 무리
  - 인터넷(`ONLINE`·`ONLINE_PC`·`ONLINE_MOBILE`)과 현장·방문(`ONSITE`·`VISIT`)이다.
  - 일정들의 무리가 둘 이상이면 탭을 두고, 처음에는 인터넷 탭을 연다.
  - 탭에는 그 무리 일정과 신청 방법 구분이 없는 공통 일정을 원래 순서로 보인다.
- 배지
  - 순위: `1` → 「1순위」, `1,2,3` → 「1·2·3순위」, `1_GENERAL,2` → 「1순위 일반·2순위」
  - 소득: `LE50` → 「소득 50% 이하」, `50TO70` → 「소득 50~70%」
  - PC·모바일은 탭이 있어도 붙인다.
  - 탭이 없으면 무리 이름(「인터넷」)도 붙인다. 예: LH 1026의 서류제출 대상자 발표
  - 모르는 키·값(`INCOME=PRESENT` 등)은 붙이지 않는다.
- 단계 이름: 원래는 코드 이름(「접수」)을 제목으로 쓰고 원문이 다르면 아래에 「원문 표기: 신청접수」를 붙였다. 줄이 늘고 같은 말이 두 번 보여, 원문 표기를 제목으로 올리고 원문이 비었을 때만 코드 이름을 쓴다. 아이콘·진행 상태는 지금처럼 코드로 정한다. 원문이 긴 공고(「청약신청 10.14(수) ~ 10.15(목) 10:00~16:00」)는 제목이 길어지고 날짜가 두 번 보일 수 있다.
- `appliesIf`는 선택 칸이다. 배포 전 서버처럼 칸이 없으면 지금과 같다.
- 「진행 중」·D-day는 탭에 보이는 일정으로 센다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (backend, Gradle은 JDK 21로 띄움) | BUILD SUCCESSFUL. checkstyle·NullAway 컴파일·테스트 1269개 실패 0 |
| `npm run typecheck`, `npm run lint`, `npm run format:check` (frontend) | 통과 |
| `npm test` (frontend) | 46 suites, 617 tests 통과(새 5개 포함). 단계 이름 변경 뒤 619 tests 통과 |
| Expo 웹 미리보기(mock 모드, 375×812) | `lh-wonjong-national-waitlist`: 인터넷 탭에 공고·접수 1~3순위(06:00)·서류제출 대상자 발표, 현장·방문 탭에 공고·접수 1~3순위(10:00). `lh-jeju-youth-purchase`: 탭·배지 없이 지금과 같고 「진행 중」·「마감 D-7」 그대로. 콘솔 오류 없음 |

- 실서버 화면(LH 평택송화)은 BE·FE 배포 뒤 개발 서버에서 확인한다. 이번에는 mock으로만 봤다.
- 워크트리에 FE 의존성이 없어 `npm ci`로 lockfile대로 설치했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`(61eec0d6)에서 따왔고, 그 뒤 develop 변경은 없다. 커밋 뒤 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 평택송화 실서버 화면 확인(배포 뒤)
  - 리뷰와 develop Merge. 화면 표시는 예원님(FE) 결정 영역이라 리뷰어로 넣는다.
- 위험
  - 추출이 새 키나 값을 내면 배지가 붙지 않고 탭에도 들지 않는다. 화면은 지금과 같은 모습이 되고 깨지지는 않는다.
  - FE에서 A16 일정을 그리는 곳은 지금 `ScheduleTab` 하나다. 07-6 신청 상세(`ApplicationDetailScreen`)는 아직 A16을 부르지 않는다. 나중에 붙일 때 같은 함수를 쓰면 된다.
