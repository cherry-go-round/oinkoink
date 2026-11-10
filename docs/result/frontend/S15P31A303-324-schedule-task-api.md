# S15P31A303-324 — [FE][PRE] 할 일·일정 API 연동

## 1. 머리말

- 티켓: [S15P31A303-324](https://ssafy.atlassian.net/browse/S15P31A303-324)
- 브랜치: `feat/S15P31A303-324-schedule-task-api` (`origin/develop` be8bf375에서 분리)
- 계획서: [S15P31A303-324-schedule-task-api.md](../../plan/frontend/S15P31A303-324-schedule-task-api.md)
- 한 줄 요약: 일정 탭의 내 신청 일정을 -254로 바꾸고, 관심 지역 공고는 A21에서만 받아요. 상시 접수처럼 보는 달을 통째로 걸친 기간이 달력에서 빠지던 문제를 BE(-254·A21)에서 함께 고쳤어요. 직접 할 일(-379, 07-7)은 FE 결정으로 하지 않았어요.

## 2. 구조

- BE
  - `backend/…/preparation/domain/SchedulePoint.java`: 범위와 겹치는 기간은 시작·끝 점을 범위 밖이어도 실제 날짜로 냄
  - `backend/…/preparation/application/PreparationScheduleService.java`·`dto/response/PreparationScheduleResponse.java`: 응답 `asOf`, NOTICE 일정 `event`·`noticeTitle`·`applicationId`
  - `backend/…/notice/application/NoticeScheduleService.java`, `presentation/HomeScheduleController.java`, `presentation/api/HomeScheduleApi.java`: A21 선택 파라미터 `includeOverlapping`(기본 false)
  - `backend/…/notice/README.md`: A21 파라미터 한 줄
  - 테스트: `PreparationScheduleTest`(겹치는 기간·추가 필드 2건 추가, 기존 1건 기대값 변경), `PreparationScheduleControllerTest`(응답 생성자), `NoticeScheduleServiceTest`(파라미터 1건)
- 명세 `docs/api/notice-analysis-api.md`: A21 파라미터·`eventId` 형식·넣는 규칙, -254 응답 필드·`eventId` 형식·겹치는 기간 규칙
- FE
  - `frontend/src/features/schedule/api.ts`: -254(`?month=`)와 A21(`includeOverlapping=true`, 관심 지역 공고만)을 함께 부름, 오늘은 -254 `asOf`
  - `frontend/src/features/schedule/schedulePeriods.ts`(+ 테스트 3건): 기간 묶기 키를 일정 항목으로, 달 밖 점은 달 첫날·마지막 날로 자름, 날짜 줄은 실제 시작·끝
  - `frontend/src/features/schedule/types.ts`: -254 응답 타입, `ScheduleItem`의 `applicationId`·`periodStart`·`periodEnd`
  - `frontend/src/features/schedule/screens/ScheduleScreen.tsx`: 링크를 -254 `applicationId`로 판단, B2 진행 중 목록 호출 제거
  - `frontend/src/features/home/mocks.ts`·`frontend/src/api/mocks/index.ts`: -254 mock, A21 mock의 `includeOverlapping`, 달을 걸친 관심 지역 공고 하나(「LH 신혼부부 전세임대」 10/01~12/31)

## 3. 코드

- **BE 응답과 FE 사용을 필드마다 대조했어요(코드 기준).** 지금 쓰던 A21에서 세 가지가 나왔어요.
  - 기간 묶기 키가 `noticeId:event`라, 한 공고에 같은 코드 일정이 둘이면(구분별 접수, 1·2차 서류 등) 시작·끝이 엇갈릴 수 있었어요. BE `eventId`는 `{공고}:{일정 항목}:{START·END·DAY}`라서 마지막 `:` 앞부분으로 묶게 바꾸고, 명세에 이 형식을 적었어요. 새 필드를 더하지 않으려고 `eventId` 형식을 계약으로 올렸어요.
  - A21은 내 공고 일정을 신청 구분으로 거르지 않고, 취소된 공고도 줘요. -254는 둘 다 걸러서 내 신청 일정은 -254로 받아요(11/10 결정). 관심 지역 공고는 -254에 없어 A21에서 `isMyApplication=false`만 써요.
  - 원문 라벨(`sourceLabel`)은 지금처럼 이름표에 없는 코드일 때만 써요. 바꾸지 않았어요.
- **달을 통째로 걸친 기간(11/10 결정).** 두 API 모두 범위 안의 점만 줘서, 시작·끝이 모두 달 밖이면 기간이 통째로 빠졌어요. AI 추출 샘플의 청년 전세임대 신청기간이 2/24~12/31(310일)이라 3~11월 달력에 막대가 없을 수 있었어요. FE가 앞뒤 달을 더 불러서는 못 고쳐 BE를 함께 고쳤어요.
  - 방식: 겹치는 기간은 시작·끝 점을 **실제 날짜 그대로** 내려요(계약 모양은 그대로, 날짜를 만들지 않음). 기간 하나에 시작·끝을 담는 방식은 계약이 크게 바뀌어 택하지 않았어요(최소 변경).
  - -254는 쓰는 곳이 이 화면뿐이라 기본 동작을 바꿨어요. 기존 테스트 하나(하루 조회에 어제 시작한 기간)는 이제 START도 오므로 기대값을 바꿨어요.
  - A21은 홈 주간 달력이 점을 날짜별로 그대로 그려서 기본 동작은 두고, `includeOverlapping=true`일 때만 같게 동작해요. 홈은 바뀌지 않아요.
- **-254에 필드를 더했어요.** `asOf`(오늘), `event`(「서류 준비하기 ›」 판단), `noticeTitle`(「[정정공고]」를 뗀 신청 기록 공고 제목), `applicationId`. FE가 B2 진행 중 목록에서 신청 id를 찾던 호출이 빠졌어요. 모두 추가 필드이고 CUSTOM은 null이에요.
- **FE 기간 그리기.** 달 밖 점은 막대만 달 첫날·마지막 날로 자르고 `hasStart`·`hasEnd`를 false로 둬요(오늘 시작·마감 표시는 달 안 점만). 날짜 줄은 받은 실제 점을 보여요(「10.01 (목) 10:00 ~ 12.31 (목)」). 두 점이 모두 같은 쪽 달 밖인 기간과 달 밖 하루 일정은 그리지 않아요.
- **직접 할 일.** -254의 `CUSTOM`은 FE가 걸러 쓰지 않아요(11/10 FE 결정). -379·B17 정리는 이 티켓 밖이에요.
- **겹치는 일정 표시는 바꾸지 않았어요.** 주마다 줄을 아래로 쌓고(내 신청 위, 관심 지역 아래) 줄 수만큼 주 높이가 늘어요. 상한·「+n」은 없어요(-216 그대로).
- **가독성(BE).** `SchedulePoint`는 기간 분기를 먼저 끝내고 하루짜리만 기존 범위 검사를 타게 나눠, 「기간은 겹침, 하루는 범위 안」 두 규칙이 한 메서드에서 갈라지는 지점이 보이게 했어요. A21은 모듈 순서상 `preparation`의 `SchedulePoint`를 쓸 수 없어 같은 규칙을 `toEvents`에 따로 두었어요. 두 곳이 같은 규칙이라는 점은 명세 두 절에 함께 적었고, 셋째 사용처가 생기면 `notice` 쪽으로 옮기는 것을 검토해요. A21 서비스·`toEvents`는 기존 호출을 그대로 두려고 4·6인자 메서드를 남기고 새 인자 메서드에 넘겼어요.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests …PreparationSchedule* --tests …NoticeScheduleServiceTest --tests …OpenApiDocumentationTest --tests …architecture.*` (backend, UTF-8) | 성공. 일정 관련 17건 통과 |
| `./gradlew build -q` (backend) | 첫 실행은 `checkstyleTest` 한 줄 길이(124자) 실패 → 줄바꿈 뒤 재실행 성공. 테스트 1414건 실패 0 |
| `npx jest` (frontend) | 성공. 51개 묶음 661건 |
| `npm run typecheck`·`npm run lint`·`npx prettier --check .` (frontend) | 성공(prettier는 `home/mocks.ts` 정렬 뒤 통과) |
| 브라우저 패널 웹 mock(`localhost:8087`, 일정 탭 11월) | 「LH 신혼부부 전세임대 접수」가 11월 모든 주에 막대, 날짜 줄 「10.01 (목) 10:00 ~ 12.31 (목)」. 내 신청 일정 「서류 준비하기 ›」(-254 `applicationId`), 관심 지역 「공고 보기 ›」. 둘째 주 줄 4개로 늘어남. 콘솔 오류 없음 |

- 생략·실행 불가 항목과 이유:
  - 실서버 응답 원본 대조: BE 변경이 배포 전이라 실서버의 -254에는 새 필드·겹치는 기간이 없어요. 배포 뒤 mock 끈 앱에서 -254·A21 원본을 보고 확인해야 해요.
  - 홈 주간 달력 화면: A21 기본 호출은 코드·테스트(파라미터 없는 기존 테스트 통과)로만 확인했어요.
  - 에뮬레이터(Android) 화면: 에뮬레이터가 멈춰 웹으로만 봤어요.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop`(0bc4c013, -535·-627·-600·-634 포함)으로 rebase했어요. 충돌은 없었어요. rebase 뒤 `./gradlew build -q` 성공(테스트 1451건 실패 0), FE `npx jest`(52개 묶음 668건)·typecheck·lint·prettier 성공.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「실제 서버 일정이 달력과 날짜별 목록에 보인다」는 BE 배포 전이라 실서버로 확인하지 못했어요(mock·테스트로만 확인).
  - 티켓의 직접 할 일 두 항목은 FE 결정으로 하지 않았어요. Jira 완료 기준 수정이 필요해요(사용자 확인 대기).
- 남은 작업·위험:
  - -254 기본 동작이 바뀌었어요(겹치는 기간은 범위 밖 점도 옴). 다른 소비처는 없지만, -254·A21 담당(홍석호 님)에게 계약 변경을 알릴지 정해야 해요.
  - 겹치는 일정이 많은 주는 주 높이가 계속 늘어요(상한 없음). 바꾸려면 디자인 결정이 필요해요.
- 전달 상태: 커밋 3개(rebase 뒤 e442de55·992da7e8·b4e08bff)와 이 문서 갱신, 미push. Jira -324는 「진행 중」.
