# S15P31A303-243 — 다음 할 일·전체 일정 API

## 1. 머리말

- 티켓: <https://ssafy.atlassian.net/browse/S15P31A303-243>
- 브랜치: `feat/S15P31A303-243-next-tasks-schedule`
- 계획서: [S15P31A303-243-next-tasks-schedule.md](../../plan/backend/S15P31A303-243-next-tasks-schedule.md)
- 한 줄 요약: 07-6 신청 상세의 다음 할 일 API(B17)를 `preparation` 모듈에 만들었다. 전체 일정은 A16을 그대로 쓰도록 명세에 사용법을 적었다.

## 2. 구조

| 모듈·위치 | 내용 |
| --- | --- |
| `notice/application/NoticeActionQueryRepository` | 새 조회 계약. 공고 행동(`procedure_guidance`)과 결과 record `NoticeAction`·`Validation` |
| `notice/infrastructure/JdbcNoticeActionQueryRepository` | 위 계약의 SQL. 신청 구분·기한 일정을 외부 id로 바꾸고, 검증 결과를 `payload_json`에서 읽는다 |
| `housingapplication/domain/NextScheduleRule` | `findCandidateEvents`·`findUpcoming`을 공개하고 `NextSchedule.of`를 공개했다. 기존 `find`(B2)는 이 둘을 부르게만 바꿨고 동작은 같다 |
| `preparation/domain/NextTaskRule`·`NextTaskGuide` | 상태별 안내·기한·지금 할 공고 행동을 정하는 순수 규칙과 안내 코드 |
| `preparation/application/NextTaskService` | 신청 기록·제출 기록·공고 일정·공고 행동을 읽어 규칙에 넘기고 직접 추가 할 일을 합친다 |
| `preparation/application/dto/response/NextTaskResponse` | B17 응답 |
| `preparation/presentation/api/NextTaskApi`·`NextTaskExamples` | HTTP 계약·OpenAPI 문서·예시 |
| `preparation/presentation/NextTaskController`·`NextTaskExceptionHandler` | 실행과 404 변환 |

문서: `docs/api/notice-analysis-api.md`에 B17 절, 엔드포인트 표, 「신청 관리 호출 구성」 두 줄, A16 「07-6 전체 일정」, 변경 이력을 더했다. `domain/README.md`·`notice/README.md`에 새 클래스를 적었다. 마이그레이션은 없다.

테스트: `NextTaskRuleTest`(규칙 10개), `NextTaskControllerTest`(HTTP 2개), `NextTaskIntegrationTest`(DB 7개), `NextScheduleRuleTest`(2개 추가, 1개 보강), `OpenApiDocumentationTest`(경로 수 54→55, B17 요약). 통합 테스트 데이터 `src/test/resources/preparation/next-task-fixture.sql`은 N-M08에 규칙 차수 1을 만들어 공고 행동 8행을 넣는다. 공개한 차수에는 추출 행을 더할 수 없어서다(`guard_extracted_row`).

## 3. 코드

계획서의 설계 선택 8개를 추천안대로 구현했다. 열린 질문 2는 「B17에만 반영하고 차이를 명세에 적기」, 3은 Jira 본문을 「B17부터」로 고쳤다(B16은 -253이 먼저 썼다).

- **지금 할 일은 행동 종류 × 안내 코드 표로 고른다.** `NextTaskRule.CURRENT_KINDS` 한 곳에 있다. 추출의 `apply_status`는 원문이라 쓰지 않았다.
- **안내 코드는 상태와 절차로 정한다.** 표는 명세 B17 「상태별 안내」와 같다. 신청 완료인데 절차를 모르면(직접 입력·공급 틀 미상) `WAIT_RESULT_ANNOUNCE`다. 있는지 모르는 「서류제출 대상 발표」를 말하지 않으려는 것이다. 계획서 표에 없던 경우라 명세에 적었다.
- **당첨 먼저 공고의 「서류 제출」.** 절차가 `STANDARD_NO_DOC_TARGET`이고 당첨이며 `REVIEW` 제출 기록이 없을 때, 서류 제출 행동이나 일정이 있으면 `SUBMIT_DOCUMENTS`다. 이 절차는 정의상 서류 제출이 당첨 발표보다 앞서지 않으므로 순서를 다시 보지 않는다. 완료 표시는 `REVIEW` 제출 기록이다(결정 67).
- **기한은 B2와 같은 후보에서 제출 기록만 더 본다.** `NextScheduleRule`에 후보 목록과 「후보로 다음 일정 찾기」를 공개하고, B17은 후보에서 `DOC_SUBMIT`을 빼거나 앞에 넣는다. 기간이면 끝 날짜를 보이는 표시 규칙(`NextSchedule.of`)도 B2와 같은 것을 쓴다. B2 동작은 바꾸지 않았다.
- **추출 검증 실패(결정 59).** `NO_EVIDENCE`는 목록에서 빼고, 그 밖의 `UNRESOLVED`는 이름만 두고 기한·방법을 `null`로 내린다. 적재 행에 `validation_status`가 없으면 `UNRESOLVED`로 읽는다. 확인하지 않은 기한을 보이지 않으려는 것이다.
- **취소·미공개 공고.** 공고 행동과 기한을 내리지 않는다(-254 달력과 같은 기준). 신청 흐름은 B3와 같게 취소된 공고에서도 정한다.
- **직접 추가 할 일**은 `CustomTaskService.findTasks`를 그대로 쓰고 이 기록에 연결한 것만 남긴다. 회원의 할 일이 많지 않아 기간 없이 읽고 거른다.
- **`applicationId`는 경로 문자열로 받는다.** 숫자가 아니면 404라는 B3 계약에 맞췄다.

가독성 검토:

- 서비스 `getNextTasks`는 「기록 읽기 → 공고 재료 → 제출 기록 → 규칙 → 응답 조립」 순서가 메서드 안에서 그대로 읽힌다. 공고 쪽 세 값(절차·일정·행동)은 `NoticeMaterial`로 묶었다. 취소·미공개일 때 셋을 함께 비우기 때문이다.
- 규칙 입력 7개는 `Situation` record로 묶고 필드마다 한 줄로 두었다. 불리언 두 개(`closed`·`reviewSubmitted`)는 위치 인자로 섞이지 않게 Javadoc에 기준을 적었다.
- 공고 조회 결과의 검증 상태·사유는 함께 쓰여서 `Validation`으로 묶었다.
- 남은 한계: 응답 `Task`는 위치 인자 12개이고 그중 `String` 계열 nullable 칸이 여럿이다. 응답 JSON 모양 그대로라 묶지 않았다. 생성부는 공고·직접 추가 두 곳뿐이고 인자별 한 줄로 두었다. 행동 종류는 공고 계약 문자열이라 enum으로 바꾸지 않았다. 모르는 값이 와도 「그 밖」으로 보이게 하려는 것이다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileJava` | 성공(NullAway·Error Prone 포함) |
| `.\gradlew.bat test --tests "…preparation.NextTask*" --tests "…NextScheduleRuleTest"` | 27개 통과, 실패 0. 첫 실행은 Docker Desktop이 꺼져 통합 테스트 7개가 시작하지 못했고, 켠 뒤 두 번째 실행은 픽스처의 신청 구분 id 계산 실수(900001+90000을 990901로 씀)로 FK 오류가 났다. 고친 뒤 통과 |
| `.\gradlew.bat build` | 성공. 테스트 1,172개 통과, 실패 0(Checkstyle·NullAway·`PackagePlacementRulesTest`·`DependencyRulesTest` 포함). 첫 실행은 통합 테스트의 `@Sql` 줄이 121자라 Checkstyle에서 실패했고, 줄을 나눈 뒤 통과 |
| `.\gradlew.bat bootTestRun` + curl | 테스트 DB에 `sample-notices.sql`·`next-task-fixture.sql`을 넣고, QA 계정 `qx15`로 로그인해 신청 기록 2건(공고 연결 서류제출 대상, 직접 입력)을 SQL로 만든 뒤 확인했다(오늘 11/08 기준). 아래 표 |
| `git diff --check`, 새 파일 줄 끝 공백 검사 | 문제 없음 |

curl 확인(11/08, 서버 로그 ERROR 0건):

| 순서 | 결과 |
| --- | --- |
| 서류제출 대상, 제출 전 | `SUBMIT_DOCUMENTS`. 첫 할 일 `DOC_SUBMIT`(`current`·`REVIEW`·`completed: false`). 서류 마감(10/28)이 지나 `due`는 당첨 발표 12/14 16:00. 검증 실패 `NA-T-house-select`는 기한·방법 `null`, 근거 없음·입주 대기·다른 신청 구분 행동은 빠짐 |
| 직접 추가 할 일 2건 등록(이 기록 연결 1, 미연결 1) | 연결한 1건만 「지금 할 일」 뒤에 들어감. 미연결은 빠짐 |
| B5 `REVIEW` 200 뒤 | `WAIT_RESULT_ANNOUNCE`, `DOC_SUBMIT`은 `completed: true`·`current: false` |
| B4 `SELECTED` 200 뒤 | `SELECT_HOUSE_AND_CONTRACT`, `HOUSE_SELECT`·`CONTRACT_NOTICE`가 앞. `due`는 `CONTRACT` 개별 안내(날짜 `null`) |
| 직접 입력 기록 | `noticeLinked: false`·`statusFlow: null`·`WAIT_RESULT_ANNOUNCE`·`due: null`·할 일 없음 |
| 토큰 없음 / `abc` / 없는 id | 401 / 404 / 404 |
| A16 `N-M08?trackId=AT-M08-youth-general` | 일정 6건 기재 순서, 계약은 `INDIVIDUAL_NOTICE`에 날짜 `null` |

- 생략·실행 불가 항목과 이유:
  - 07-6 화면 연동은 FE(-324) 몫이라 확인하지 않았다.
  - `bootTestRun`에서 아이디 회원가입(`/api/auth/register`)은 404였다. 그래서 마이그레이션이 넣는 QA 계정으로 로그인했다. 이 티켓과 무관해 원인을 보지 않았다.
  - curl 직접 할 일 제목은 Windows 셸에서 한글이 본문 인코딩 오류(400 `MALFORMED_REQUEST`)를 내서 영문으로 바꿨다. API 문제가 아니라 셸 입력 문제다.
- 최신 기준 브랜치 반영 여부: 11/08 `origin/develop` f3a9056으로 rebase한 상태에서 구현·검증했다. 커밋·MR 직전에 다시 fetch·rebase한다.

완료 기준별 확인:

| 완료 기준 | 확인 |
| --- | --- |
| 07-6 다음 할 일 API: 상태별 | `NextTaskRuleTest`(신청 완료·서류제출 대상·당첨 먼저·당첨·예비·입주대상자·계약 완료·상태 모름·종료·직접 입력), `NextTaskIntegrationTest` 제출·취소·상태 변경, curl |
| 당첨 먼저 「서류 제출」 할 일 | 규칙 테스트 2개, 통합 테스트 `winnerFirstNotice…`(B4로 당첨 → B5 `REVIEW` → 안내 바뀜) |
| 출처 라벨 | `source` `NOTICE`·`CUSTOM`(-254와 같은 값), HTTP·통합 테스트 |
| 추출 실패 처리 | 규칙 `unresolvedAction…`, 통합 `NA-T-house-select`(검증 실패)·`NA-T-no-evidence`(제외) |
| 미선택 안내 | 규칙 `trackSpecificActions…`, 통합 `trackMissingRecord…` |
| 07-6 전체 일정(날짜 상태 문구·정정 반영) | 새 API 없이 A16 재사용. 명세 A16 「07-6 전체 일정」에 D-n·문구·취소 기준을 적었다. A16의 정정·`dateStatus` 동작은 -299 테스트가 덮는다 |
| 상태 변경 뒤 갱신 | 통합 테스트에서 B4·B5·B6 뒤 다시 조회 |
| 새 API 명세 반영 | `docs/api/notice-analysis-api.md` B17 |

## 5. 남은 것·위험

- 미충족 완료 기준: 「07-6 할 일·일정이 실 API로 동작」 중 화면 연동은 FE -324(조은진) 몫이라 이 티켓에서 확인하지 못했다.
- 남은 작업·위험:
  - B2 `nextSchedule`은 제출 기록을 보지 않아, 「제출했어요」 뒤와 당첨 먼저 공고의 당첨 뒤에는 B17 `due`와 다를 수 있다. 명세에 적었고 맞출지는 -252 담당(이가은)과 정해야 한다.
  - 공고 할 일(물색·권리분석 등) 완료 체크 저장 API는 담당 티켓이 없다. 지금은 `completed: null`이다.
  - -436이 `housingapplication`을 옮기면 `ApplicationCardQuery`·`DocumentSubmissionQuery` 이름·경로가 바뀔 수 있다. MR 직전 rebase에서 따라 고친다.
  - -187(상태별 서류 단계 매핑)이 머지되면 `documentStage`를 그 규칙으로 바꿀지 다시 본다.
  - B17 계약은 FE와 아직 합의하지 않았다. Notion 명세 반영은 사용자 몫이다.
- 전달 상태: 이 문서와 함께 커밋 3개(feat·test·docs). push·MR 전이며 별도 승인이 필요하다.
