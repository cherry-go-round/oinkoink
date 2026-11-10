# S15P31A303-324 — [FE][PRE] 할 일·일정 API 연동

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-324
- 브랜치: `feat/S15P31A303-324-schedule-task-api` (worktree `.claude/worktrees/S15P31A303-324`, develop `be8bf375`(-334 머지 포함) 기준)
- 완료 기준(직접 할 일 제외 뒤):
  - [ ] 실제 서버 일정이 달력과 날짜별 목록에 보인다
  - [ ] 날짜 미정 일정이 임의 날짜로 보이지 않는다
  - [ ] 빈 달·불러오기 실패가 화면에서 처리된다
  - [ ] (추가) 보는 달을 통째로 걸친 기간도 그 달에 막대로 보인다
  - 티켓의 직접 할 일 항목(추가·수정·완료·삭제, 공고 일정과 구분)은 11/10 FE 결정으로 하지 않는다 → 열린 질문 3
- 주 담당은 FE, 영향 범위는 BE `preparation`(-254)·`notice`(A21)와 `docs/api`

## 왜 필요한가

일정 탭(07-2)은 지금 홈과 같은 A21(`/me/home/schedules`)로 내 신청 공고 일정과 관심 지역 공고 접수를 그린다. BE는 달력 전용 -254(`/me/preparation/schedules`, 홍석호)를 만들었지만 FE는 아직 쓰지 않는다. 직접 할 일(-379, 07-7)은 FE 결정으로 쓰지 않는다.

## BE 응답과 FE 사용 대조 (develop `be8bf375` 코드 기준, 실서버 원본은 아직 안 봄)

### 지금 쓰는 A21 `/me/home/schedules`

| 필드 | FE 사용처 | 상태 |
| --- | --- | --- |
| `asOf` | 오늘 날짜(`getAsOfDate`) | 씀 |
| `from`·`to` | 안 씀 | 요청값과 같아 문제없음 |
| `events[].eventId` | 막대·줄 key | 씀. 다만 기간 묶기에는 안 씀(아래) |
| `date`·`time`·`point` | 기간 시작·끝, 시각 표시 | 씀 |
| `event` | 일정 이름(코드 → 이름), DOC_SUBMIT이면 「서류 준비하기 ›」 | 씀 |
| `sourceLabel` | 코드 이름표에 없는 코드일 때만 대신 씀 | 대부분 버려짐 |
| `noticeId`·`noticeTitle` | 공고 보기 이동, 제목 | 씀 |
| `isMyApplication` | 파랑/회색 | 씀 |

A21을 쓰면서 생기는 문제:

1. 기간 묶기 키가 `noticeId:event`다. 한 공고에 같은 `event` 코드 항목이 둘 이상이면 시작·끝이 엇갈려 묶일 수 있다. BE `eventId`(`noticeId:scheduleItemId:START|END|DAY`)의 일정 항목으로 묶어야 맞다.
2. 내 공고 일정을 신청 구분으로 거르지 않고, 취소된 내 공고 일정도 준다. -254는 둘 다 거른다.

### -254 `/me/preparation/schedules`에 없는 것

`asOf`, `noticeTitle`, `event` 코드, 신청 id, 관심 지역 공고. `taskId`·`completed`는 직접 할 일 전용이라 쓰지 않는다.

### 달을 통째로 걸친 기간 (A21·-254 공통)

두 API 모두 "보는 범위 안에 든 시작·끝 점"만 내린다. 시작·끝이 둘 다 범위 밖이면 그 기간은 응답에서 빠진다. AI 추출 샘플 `youth-jeonse.json`의 청년 전세임대 신청기간이 2026-02-24 ~ 12-31(310일, 상시 접수)이라 3~11월 달력에 막대가 없다. FE가 앞뒤 달을 더 불러서는 못 고친다.

홈 주간 달력도 A21 점 일정을 날짜별로 그대로 그려서, A21 기본 동작을 바꾸면 홈도 바뀐다. -254는 BE 안팎에서 쓰는 곳이 이 화면뿐이다.

## 결정 (11/10 사용자)

1. 관심 지역 공고는 A21에서 `isMyApplication=false`만 받고, 내 신청 일정은 -254로 받는다.
2. 기간 묶기 키를 `scheduleItemId`로 고친다.
3. 달을 통째로 걸친 기간도 고친다. BE(A21·-254)도 이 티켓에서 고친다.

## 할 일 — 파일 단위

BE 계약 변경은 열린 질문 1·2의 추천안 기준이다.

### BE

- `backend/.../preparation/domain/SchedulePoint.java`: 기간이 조회 범위와 겹치면 시작·끝 점을 **범위 밖이어도 실제 날짜로** 낸다. 하루짜리·미확정·기간 밖은 지금과 같다. 날짜를 새로 만들지 않는다
- `backend/.../preparation/application/PreparationScheduleService.java`·`dto/response/PreparationScheduleResponse.java`: 응답에 `asOf`, NOTICE 일정에 `event`·`noticeTitle`·`applicationId` 추가(모두 추가 필드, 기존 필드 유지)
- `backend/.../notice/application/NoticeScheduleService.java`·`presentation/api/HomeScheduleApi.java`·`HomeScheduleController.java`: 선택 파라미터(예: `includeOverlapping=true`)를 줄 때만 겹치는 기간의 범위 밖 점도 낸다. 기본값은 지금과 같아 홈은 바뀌지 않는다. 범위 계산은 `SchedulePoint`와 같은 규칙을 쓴다
- 테스트: `SchedulePoint` 단위 테스트(겹침·양끝 밖·한쪽 밖·하루짜리·미확정), `PreparationScheduleControllerTest`·`PreparationScheduleIntegrationTest` 갱신, A21 파라미터 유무 테스트, `OpenApiDocumentationTest` 필요 시 갱신
- `backend/src/main/java/com/oinkoink/domain/notice/README.md`: A21 파라미터 한 줄
- `docs/api/notice-analysis-api.md`: -254 절(범위 밖 점, 추가 필드), A21 절(새 파라미터)

### FE

- `frontend/src/features/schedule/types.ts`: -254 응답 타입
- `frontend/src/features/schedule/api.ts`: 내 일정은 -254 `?month=`, 관심 지역 공고는 A21 `includeOverlapping=true`에서 `isMyApplication=false`만. 오늘은 -254 `asOf`
- `frontend/src/features/schedule/schedulePeriods.ts`: 기간 묶기 키를 `scheduleItemId`로, 범위 밖 점은 달 첫날·마지막 날로 잘라 그림(`hasStart`·`hasEnd`는 실제 날짜 기준), `CUSTOM` 거르기, 제목은 `noticeTitle` + 일정 이름
- `frontend/src/features/schedule/screens/ScheduleScreen.tsx`: 두 요청 합치기, 링크는 -254 `applicationId`·`event`로 판단(B2 진행 중 목록 호출 제거)
- `frontend/src/api/mocks/index.ts`·mock 데이터: -254 mock 추가(실서버 원본 모양 기준), 달을 걸친 기간 하나 포함
- 테스트: `schedulePeriods.test.ts` 갱신(같은 코드 일정 둘인 공고, 달을 걸친 기간)
- `docs/result/frontend/S15P31A303-324-schedule-task-api.md`: 결과 문서

## 검증 — 단계 → 확인 방법

- BE → `backend`의 Gradle wrapper 테스트(Windows는 UTF-8 설정 필요). 실행 명령은 구현 때 wrapper·CI 설정에서 확인
- FE → `frontend` `package.json`의 test·lint·typecheck 한 번
- 실서버 응답 → 로컬 BE + mock 끈 앱, 또는 배포 뒤 실서버에서 -254·A21 응답 원본을 임시 로그로 보고 위 표를 실서버 값으로 다시 채움(확인 뒤 로그 제거)
- 달력 → 내 신청 일정(파랑)·관심 지역(회색) 구분, 빈 달, 미확정 일정이 안 보이는지, 같은 코드 일정 둘인 공고와 달을 걸친 기간이 맞게 그려지는지
- 홈 → A21 기본 호출 응답이 바뀌지 않았는지(기존 테스트 통과 + 홈 주간 달력 화면)
- 실패 → 불러오기 실패 화면
- Figma 07과 화면 대조

## 하지 않을 것

- 직접 할 일(-379, 07-7 시트, 다음 할 일 카드 편집)과 그 API 정리
- 홈 주간 달력 동작 변경
- A16 공고 상세 일정 변경
- 서류 체크(-334·-630) 범위

## 열린 질문

1. ~~범위 밖 점을 내리는 방식~~ → 11/10 결정: 가) 겹치는 기간은 시작·끝 점을 실제 날짜 그대로 내린다(최소 변경)
2. ~~A21 바꾸는 범위~~ → 11/10 결정: 가) 선택 파라미터를 줄 때만 바꾸고 홈은 그대로
3. **Jira 완료 기준:** 직접 할 일 두 항목을 지우고 「달을 걸친 기간」 항목을 넣을까요? BE 담당(홍석호 님)에게 -254·A21 계약 변경을 알릴지도 정해 주세요.
