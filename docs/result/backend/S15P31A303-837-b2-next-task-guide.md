# S15P31A303-837 — 내 신청 목록(B2)에 다음 할 일 안내 코드 추가

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-837
- 브랜치: `feat/S15P31A303-837-b2-next-task-guide`
- 계획서: [S15P31A303-837-b2-next-task-guide.md](../../plan/backend/S15P31A303-837-b2-next-task-guide.md)
- 한 줄 요약: B2 `items[]`에 B17 `guide`와 같은 값인 `nextTaskGuide`를 실었다. 제출 기록·공고 행동은 목록 전체를 한 번씩 읽는다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `applicationrecord/application/status/DocumentSubmissionQueryRepository.java`, `infrastructure/JdbcDocumentSubmissionQueryRepository.java` | `findSubmittedIds(applicationIds, stage)`: 여러 기록 중 그 단계 제출 기록이 있는 id를 쿼리 한 번으로 읽는다 |
| `notice/detail/application/NoticeActionQueryRepository.java`, `infrastructure/JdbcNoticeActionQueryRepository.java` | `findActions(Map<버전 id, 차수>)`: 여러 공고 버전의 공고 행동을 쿼리 한 번으로 읽어 버전별로 묶는다 |
| `applicationrecord/application/MyApplicationService.java` | B2 조립에서 안내 코드를 `NextTaskRule.decide()`로 정한다 |
| `applicationrecord/application/dto/response/MyApplicationListResponse.java` | `Item.nextTaskGuide` 추가(`house` 앞) |
| `docs/api/notice-analysis-api.md` | B2 예시·필드 표, B17 「`due` 규칙」·「B17 추가 확인」, 변경 이력(11/08 -243 줄 수정, 11/16 -837 추가) |
| 테스트 3개 | `NextTaskIntegrationTest`, `MyApplicationServiceTest`, `MyApplicationControllerTest` |

## 3. 코드

- **같은 규칙을 재사용**: B2는 `NextTaskRule.Situation`을 B17(`NextTaskService`)과 같은 재료로 만들어 `decide(...).guide()`를 쓴다. 규칙을 복제하지 않았으므로 B17 규칙이 바뀌면 B2도 따라간다.
- **B17과 다른 재료를 맞춘 곳**: B2가 쓰는 `LinkedNotice` 일정은 공고가 취소돼도 차 있다. B17은 취소·공개 차수 없음이면 일정·행동을 비우므로, `guidesNotice()`로 같은 조건일 때 비우고 정한다. 신청 흐름은 두 쪽 모두 비우기 전 일정으로 정해 같다. B2 `nextSchedule`은 손대지 않았다.
- **한 번에 읽기**: `findApplications`가 기록마다 공고를 한 번 읽어(`ListedRecord`, 기존과 같은 횟수) 진행 중 기록만 모은 뒤, 제출 기록과 공고 행동을 각각 쿼리 한 번으로 읽는다(`GuideMaterial`). 종료 기록은 `decide()`가 바로 `CLOSED`를 내므로 재료를 읽지 않는다. 같은 공고에 기록이 여럿이면 버전 id로 한 번만 읽는다.
- **공고 행동의 기한 일정을 잇지 않음**: 안내 코드는 행동의 종류·신청 구분·검증 결과(근거 없음 제외)만 본다. B2의 일정에는 일정 id가 없어, 기한은 `null`로 넘기고 Javadoc에 이유를 적었다. 계획서는 B17의 변환을 옮겨 함께 쓰는 것이었으나 이 이유로 바꾸고 계획서에 적었다.
- **공고 행동 일괄 SQL**: 버전마다 공개 차수가 달라 `notice_version_id in (:ids)`로 읽고 버전의 차수 행만 남긴다. 칸·정렬은 기존 `findActions`와 같다.
- 가독성: 기록과 그 공고를 `ListedRecord`로 묶어 `toItem`과 `decideGuide`가 공고를 다시 읽지 않게 했다. `toItem`의 인자가 하나 늘었지만(`material`) 재료가 한곳에 모여 흐름은 「공고 읽기 → 재료 한 번에 읽기 → 카드 조립」 순으로 읽힌다. 한계: B2가 원래 기록마다 하던 공고 버전·일정·판정·주택 조회는 그대로다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew checkstyleMain checkstyleTest compileTestJava` | 처음에 NullAway 오류 1건(`Map.get` 결과 언박싱) → `Integer.equals`로 고친 뒤 성공 |
| `./gradlew test --tests '*NextTaskIntegrationTest' --tests '*MyApplicationServiceTest' --tests '*MyApplicationControllerTest' --tests '*MultiNoticeHouseFlowIntegrationTest' --tests '*SavedHouseIntegrationTest'` | 첫 실행은 Docker가 꺼져 있어 컨텍스트 로딩 실패(코드 원인 아님). Docker를 켠 뒤 다시 실행해 성공 |
| `./gradlew checkstyleMain checkstyleTest assemble test`(CI 검사 묶음) | 성공(종료 코드 0). 테스트 보고서 188개 파일, 1733개 테스트, 실패·오류·건너뜀 0 |
| B2·B17 일치 | `NextTaskIntegrationTest`: 제출 후 대기 → 제출 취소(`WAIT_RESULT_ANNOUNCE` → `SUBMIT_DOCUMENTS`), 당첨 먼저 공고(`WAIT_RESULT_ANNOUNCE` → `SUBMIT_DOCUMENTS` → `SELECT_HOUSE_AND_CONTRACT`), 취소 공고 단계마다 같음. 목록 전체 기록(진행 중·종료·직접 입력)에서도 같음(`listGuideMatchesNextTasksForEveryRecord`) |
| 한 번에 읽기 | 코드 확인: `findSubmittedIds`·`findActions(Map)`은 `findApplications`에서 한 번씩만 불린다 |

- 생략·실행 불가 항목과 이유: 없음
- 최신 기준 브랜치 반영 여부: `git fetch origin` 뒤 `HEAD..origin/develop` 0건. 브랜치를 딴 뒤 develop이 바뀌지 않아 rebase하지 않았다

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험
  - B2 `nextSchedule`(카드 날짜 줄)은 B17 `due`와 그대로 다를 수 있다(계획서 「하지 않을 것」, 명세에 적음). 요청자에게 이대로 둬도 될지 확인 중이다.
  - FE가 카드 문구에 `nextTaskGuide`를 쓰는 변경은 FE 담당이 한다.
- 전달 상태: 미커밋·미push·MR 없음
