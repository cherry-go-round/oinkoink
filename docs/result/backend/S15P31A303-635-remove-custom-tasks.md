# S15P31A303-635 — 직접 추가 할 일 기능 삭제

## 1. 머리말

- 티켓: [S15P31A303-635](https://ssafy.atlassian.net/browse/S15P31A303-635)
- 브랜치: `refactor/S15P31A303-635-remove-custom-tasks`
- 계획서: [계획서](../../plan/backend/S15P31A303-635-remove-custom-tasks.md)
- 한 줄 요약: 2026-11-10 팀 결정으로 폐기한 직접 추가 할 일(CUSTOM, -379)의 API·서비스·저장 구조를 지우고, 다음 할 일(B17)과 일정 달력에서 합치던 부분을 뺐다.

## 2. 구조

- 지운 파일(main 10개): `CustomTaskController`, `CustomTaskExceptionHandler`, `CustomTaskApi`, `TaskRequest`, `CompletionRequest`, `CustomTaskService`, `CustomTask`, `CustomTaskNotFoundException`, `CustomTaskInput`, `CustomTaskRepository`. 테스트 `CustomTaskControllerTest`, `CustomTaskServiceTest`.
- 바꾼 코드: `NextTaskService`, `NextTaskResponse`(`Task.taskId`·`memo` 삭제), `PreparationScheduleService`, `PreparationScheduleResponse`(`Event.taskId` 삭제), `NextTaskExamples`.
- 새 마이그레이션 `V202611101230__remove_custom_tasks.sql`. 처음 이름은 `V202611101130`이었으나 develop에 `V202611101200__create_push_delivery.sql`이 먼저 들어와, 이미 적용한 DB에서 순서 오류가 나지 않게 뒤 번호로 바꿨다.
- 문서: ADR 0010 Deprecated, ADR 목록, 도메인 README, API 명세(변경 이력·B17·달력·-379 절).

## 3. 코드

- `NextTaskService`: `CustomTaskService` 의존과 CUSTOM 정렬·변환을 지웠다. 정렬은 지금 할 공고 행동 → 그 밖의 공고 행동만 남았다. `Comparator`로 기한을 정렬하던 코드가 없어져 `arrangeTasks`가 두 줄 필터가 됐다.
- `PreparationScheduleService`: 생성자 인자에서 할 일 서비스를 빼고 CUSTOM 일정 루프를 지웠다. 공고 일정 로직은 그대로다.
- 응답 필드는 계획대로 CUSTOM만 채우던 `Task.taskId`·`memo`, `Event.taskId`를 지웠다. `source`·`completed`는 FE 구분 값으로 남겼다. `actionKind`의 `@Nullable`은 공고 행동만 남아도 계약 변경이 되므로 건드리지 않았다.
- 마이그레이션 순서: CUSTOM 행 삭제 → `tr_custom_owner`·`guard_custom_owner()` → `ix_custom_task_member_date` → `fk_custom_application_owner`·`fk_preparation_member`·`ck_preparation_owner` → `member_id` 컬럼 → `uq_application_owner` → 신청 FK NOT NULL(PostgreSQL 18의 이름 있는 NOT NULL로 원래 이름 `nn_preparation_item__housing_application_record_id` 복원) → `guard_prepared_state()`를 379 이전 본문으로 → `item_kind` 값·종류별 필드 CHECK에서 CUSTOM 제거 → 테이블·컬럼 COMMENT 정리.
- 뷰 `preparation_item_detail`은 379 이전에 `p.*`로 만들어져 `member_id`를 포함하지 않으므로 손대지 않았다. `title`·`due_date`·`due_time`·`memo` 컬럼은 이 뷰가 참조해 남겼고, CHECK가 모든 종류에서 NULL을 강제한다.
- `fill_preparation_source_key()`의 ELSE 분기(CUSTOM용)는 CHECK로 도달하지 않게 됐지만 함수 재정의 범위를 줄이려고 남겼다.
- 테스트: CUSTOM을 만들던 통합 테스트는 공고 행동만 검사하도록 바꿨다(`cancelledNoticeHasNoTasks`, `cancelledNoticeHasNoSchedule` 등). `OpenApiDocumentationTest`의 201 계약 검사(-436)는 직접 입력 등록(`POST /api/me/housing-applications/manual`)으로 옮기고 custom-tasks 경로가 없음을 단언한다. 경로 수 70 → 67.
- 가독성: 지운 기능만큼 분기와 의존이 줄었다. 남은 한계는 위의 쓰지 않는 컬럼 4개와 ELSE 분기다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (rebase 전, 마이그레이션 이름 `V202611101130`) | 성공(5분 6초). 테스트 1405건 실패 0·오류 0. Checkstyle main·test 0건. ArchUnit `DependencyRulesTest` 5건·`PackagePlacementRulesTest` 11건, `FlywayMigrationTest`, `DbRolePermissionTest` 5건, `OpenApiDocumentationTest` 3건, B17·일정 테스트 통과 |
| `./gradlew bootTestRun` 후 `/v3/api-docs`를 작업 전(develop 37b676ea)·후로 받아 키 정렬 비교 | 작업 전 마이그레이션 27개, 작업 후 28개 적용 확인. 차이: 경로 3개(`/api/me/custom-tasks`, `/{taskId}`, `/{taskId}/completion`) 삭제, 스키마 5개(`ApiResponseCustomTask`, `ApiResponseListCustomTask`, `CompletionRequest`, `CustomTask`, `TaskRequest`) 삭제, `Task`의 `taskId`·`memo` 삭제, B17 응답 예시의 `tasks`. 그 밖의 경로·스키마·최상위 키는 같다 |
| `./gradlew build` (origin/develop 0bc4c013 위로 rebase 후, `V202611101230`) | 성공(6분 2초). 테스트 1438건 실패 0·오류 0. Checkstyle main·test 0건. `DependencyRulesTest` 5건·`PackagePlacementRulesTest` 11건, `FlywayMigrationTest`, `DbRolePermissionTest` 5건, `OpenApiDocumentationTest` 3건 통과. rebase 충돌은 `OpenApiDocumentationTest` 경로 수 하나였고 develop 74개에서 3개를 빼 71로 맞췄다 |
| `./gradlew build` (origin/develop e848f5aa 위로 다시 rebase 후) | 성공(4분 20초). 테스트 1488건 실패 0·오류 0. Checkstyle main·test 0건. -324(일정 달력 확장)와 겹친 `PreparationScheduleService`·`PreparationScheduleResponse`·`PreparationScheduleTest`·API 명세 달력 절의 충돌을 develop 내용 기준으로 풀고 CUSTOM 부분(`taskId`, 할 일 합치기, CUSTOM 테스트·규칙)만 다시 지웠다 |
| `./gradlew build` (origin/develop 31d52f0c 위로 다시 rebase 후) | 성공(7분 14초). 테스트 1495건 실패 0·오류 0. Checkstyle main·test 0건. 충돌은 `OpenApiDocumentationTest` 경로 수 하나였고 develop 75개(A30 -628 추가)에서 3개를 빼 72로 맞췄다. push 뒤 GitLab MR 상태 `mergeable` 확인 |
| `git diff --check` | 통과 |
| 남은 참조 `grep -rn "CustomTask\|custom-tasks\|CUSTOM\|taskId" backend/src/main/java backend/src/test` | 도메인 README의 삭제 안내 한 줄과 삭제를 확인하는 테스트 단언 두 줄뿐 |

- 생략·실행 불가 항목과 이유: CUSTOM 행이 들어 있는 기존 DB에 대한 업그레이드 리허설은 하지 않았다. 새 DB에 전체 마이그레이션을 적용하는 경로(Testcontainers)로만 확인했다.
- OpenAPI 비교에서 `Event.taskId` 삭제가 보이지 않은 이유: 일정 달력 `PreparationScheduleResponse.events`가 같은 이름의 notice `ScheduleResponse.Event` 스키마를 가리키고 있다(작업 전부터 있던 스키마 이름 충돌). 달력의 실제 JSON에서 `taskId`가 빠지는 것은 코드와 테스트로 확인했고, 충돌 자체는 이 티켓 범위 밖이다.
- 최신 기준 브랜치 반영 여부: origin/develop 31d52f0c 위로 rebase했고 그 상태로 build가 성공했다. OpenAPI 비교는 rebase 전(37b676ea 기준)에 했다. rebase로 들어온 develop 변경은 경로 수 테스트와 build로만 확인했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - DB 스키마 변경이라 머지 전 DB 담당자 승인이 필요하다. 개발 서버 DB의 CUSTOM 행은 마이그레이션이 지운다(되돌릴 수 없음).
  - FE `frontend/src/features/application/types.ts`·`mocks.ts`에 `source: 'CUSTOM'`·`taskId`·`memo`가 남아 있다. 로직에서는 쓰지 않는다. FE 정리는 별도.
  - 쓰지 않는 컬럼 `title`·`due_date`·`due_time`·`memo`와 뷰 정리는 필요하면 별도 티켓.
  - 일정 달력 OpenAPI 스키마 이름 충돌(`Event`)은 별도 수정이 필요하다.
- 전달 상태: 커밋 5개 push, MR [!376](https://lab.ssafy.com/s15-final/S15P31A303/-/merge_requests/376) 생성. 머지 전 DB 담당자 승인과 CI 통과 확인이 필요하다. 머지와 Jira 상태 변경은 하지 않는다.
