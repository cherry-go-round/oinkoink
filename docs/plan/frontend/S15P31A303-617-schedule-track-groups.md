# S15P31A303-617 — 신청 방법·순위별 접수 일정 묶어 보이기

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-617
- 브랜치: `feat/S15P31A303-617-schedule-track-groups`
- 영향 범위: FE(주), BE A16 응답 칸 1개, API 명세
- 완료 기준:
  - [ ] 적재된 공고에서 applies_if_key가 ALL이 아닌 일정을 세고(키 종류별: CHANNEL·RANK·INCOME 등), 각각 화면에 어떻게 보일지 정한다 → 아래 「조사 결과」·「화면 규칙」
  - [ ] BE: A16 일정에 applies_if_key에서 푼 구분(신청 방법·순위 등)을 내려 준다. API 명세 A16과 응답 예시를 고치고 테스트한다
  - [ ] FE: 신청 방법이 둘 이상이면 탭(인터넷·현장)으로 나누고, 순위가 있으면 각 줄에 「1순위」를 붙인다. 구분이 없는 공고는 지금과 같다. 테스트한다
  - [ ] 평택송화와 구분 없는 공고 1건으로 화면을 확인한다(스크린샷)
  - [ ] ./gradlew build, FE 테스트·lint, 결과 문서 작성, 리뷰와 develop Merge

## 왜 필요한가

LH 평택송화 국민임대(NV-LH-2015122300020973-1)의 일정에 「접수」가 6줄 뜬다. 실제로는 신청 방법(인터넷 06:00·현장 10:00) × 순위(1~3순위)다. 추출은 일정마다 `applies_if_key`로 구분해 저장하지만, A16이 이 구분을 내려 주지 않는다. 그래서 사용자는 어느 줄이 자기 접수일인지 알 수 없다.

## 조사 결과 (개발 DB, 읽기 전용)

공개 차수 기준 22개 공고 버전, 일정 115행 중 9개 공고 41행에 구분이 있다.

| 키 | 값 | 공고(행) |
| --- | --- | --- |
| `CHANNEL` | `ONLINE`, `ONSITE`, `VISIT`, `ONLINE_PC`, `ONLINE_MOBILE` | 평택송화(8), LH 962(5), LH 995(2), LH 1026(1), SH428(2), QA07·QA13(각 2) |
| `RANK` | `1`·`2`·`3`, `1_PRIORITY`, `1_GENERAL,2`, `1,2,3` | 평택송화(6), LH01(10), GH 845(4), LH 1026(3) |
| `INCOME` | `LE50`, `50TO70` | GH 845(4) |

- 형식은 `KEY=값[,값…][,KEY=값…]`이다. 값 목록에 쉼표가 들어간다(`RANK=1_GENERAL,2`, `INCOME=50TO70,RANK=1,2,3`). 그래서 쉼표로 자른 뒤 `=`가 없는 조각은 앞 키의 값으로 붙인다.
- 같은 일정에 둘 이상 키가 붙는다(평택송화 `CHANNEL=ONLINE,RANK=1`).
- 신청 방법이 하나뿐인 일정도 있다. 예: 평택송화의 서류제출 대상자 발표는 `CHANNEL=ONLINE`만 있다.

## 화면 규칙

일정·서류 탭의 「전체 일정」(`ScheduleTab` → `ScheduleTimeline`)에 적용한다.

- **신청 방법 탭**
  - 일정들의 `CHANNEL` 값이 두 무리 이상이면 타임라인 위에 탭을 둔다.
  - 무리: 인터넷(`ONLINE`·`ONLINE_PC`·`ONLINE_MOBILE`), 현장·방문(`ONSITE`·`VISIT`). 탭 이름은 「인터넷」·「현장·방문」이다.
  - 탭마다 그 무리의 일정과 `CHANNEL`이 없는 일정(공통)을 원래 순서로 보인다.
  - 처음에는 인터넷 탭을 연다. 무리가 하나 이하면 탭을 두지 않는다(지금과 같음).
- **줄마다 구분 배지**: 일정 이름 옆에 작은 배지(`Badge` neutral)를 붙인다.
  - `RANK`: `1`→「1순위」, `1,2,3`→「1·2·3순위」, `1_PRIORITY`→「1순위 우선」, `1_GENERAL`→「1순위 일반」
  - `INCOME`: `LE50`→「소득 50% 이하」, `50TO70`→「소득 50~70%」
  - `CHANNEL`: 탭이 같은 무리 안에서 값이 둘 이상 갈릴 때만 「PC」·「모바일」 배지를 붙인다(LH 995).
  - 모르는 키·값은 배지를 붙이지 않는다. 원문 표기(`sourceLabel`)는 지금처럼 아래 줄에 보인다.
- 「진행 중」 단계·D-day 계산은 지금과 같다. 탭 안에 보이는 일정으로 센다.

- 단계 이름(11/09 MR 뒤 추가): 공고 원문 표기를 제목으로 쓰고, 원문이 없을 때만 코드 이름(「접수」)을 쓴다. 「원문 표기:」 줄은 없앤다.

평택송화 인터넷 탭은 이렇게 보인다: 공고 → 접수 [1순위] 11.25 06:00~16:00 → 접수 [2순위] … → 서류제출 대상자 발표 → 제출기간.

## 할 일 — 파일 단위

### BE

- `backend/.../notice/domain/ScheduleAppliesIf.java`(새 record)
  - `applies_if_key` 문자열을 `List<Condition(key, values)>`로 푼다. `ALL`·빈 값이면 빈 목록이다.
  - 쉼표 조각 규칙은 위 「조사 결과」와 같다.
- `backend/.../notice/application/NoticeQueryRepository.java` `ScheduleItem`: `appliesIfKey`(nullable) 칸을 더한다. 기존 보조 생성자는 null로 채운다.
- `backend/.../notice/infrastructure/JdbcNoticeQueryRepository.java`: `payload_json.applies_if_key`를 읽는다.
- `backend/.../notice/application/dto/response/ScheduleResponse.java` `Event`: `appliesIf: List<AppliesIf(key, values)>`를 더한다. 빈 목록이면 공통이다.
- `backend/.../notice/application/NoticeDetailService.java` `toEvent`: 푼 구분을 싣는다.
- `NoticeDetailExamples`(A16 예시), `docs/api/notice-analysis-api.md` A16(필드 표·예시·BE 구현)
- 테스트
  - `ScheduleAppliesIfTest`: 위 값 모양 6가지
  - `NoticeDetailServiceTest`: 샘플 일정 한 행에 `applies_if_key`를 넣어 응답 확인(`sample-notices.sql`)

### FE

- `frontend/src/features/announcementDetail/types.ts` `ScheduleEvent`: `appliesIf: { key: string; values: string[] }[]`. 없으면 빈 목록으로 다룬다.
- `frontend/src/features/announcementDetail/labels.ts`
  - 신청 방법 무리(`listScheduleChannelGroups`, 한 일정이 여러 방법일 수 있어 목록)
  - 탭 목록(`listScheduleChannelTabs`)
  - 탭별 일정 거르기(`filterScheduleEventsByChannel`)
  - 배지 문구(`listScheduleConditionLabels`)
- `frontend/src/features/announcementDetail/components/schedule/ScheduleTimeline.tsx`: 이름 옆 배지
- `frontend/src/features/announcementDetail/components/schedule/ScheduleTab.tsx`: 신청 방법 탭(기존 `StatusTabs` 모양을 따른 작은 탭)과 선택 상태
- `frontend/src/features/announcementDetail/mocks.ts`: 평택송화 꼴 mock 일정(화면 확인용)
- `frontend/src/features/announcementDetail/labels.test.ts`: 무리·탭·거르기·배지 문구, 구분 없는 공고는 탭 없음
- 이름은 `docs/conventions/frontend/function-naming.md`를 따른다.

## 검증 — 단계 → 확인 방법

- BE → `./gradlew build`(checkstyle·NullAway·테스트)
- FE → `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`
- 화면 → Expo 웹 미리보기 mock 모드로 평택송화 꼴과 구분 없는 공고를 열어 스크린샷
  - 인터넷·현장 탭 전환, 1순위 배지, 탭 없는 공고가 지금과 같은지 본다.
  - 실서버 화면은 배포 뒤 개발 서버에서 한 번 더 본다.

## 하지 않을 것

- 추출(`applies_if_key`) 변경, 홈 일정·신청 기록 화면, A11 목록 카드의 「유형별 접수일 상이」 문구
- `trackId`(신청 구분)별 일정 거르기. 지금도 A16 `trackId`로 따로 한다.
- 디자인 시안(Figma) 추가. 기존 탭·배지 모양을 쓴다.

## 열린 질문

- 화면 표시는 예원님(FE) 최종 결정 영역이다.
  - 추천: 위 규칙대로 구현하고 MR 리뷰어로 예원님을 넣는다. 탭 대신 순위·방법 배지만 붙이는 방식도 가능하지만, 평택송화처럼 6줄이면 탭이 더 읽기 쉽다.
