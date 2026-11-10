# S15P31A303-635 — 직접 추가 할 일 기능 삭제

## 티켓·완료 기준

- 티켓: [S15P31A303-635](https://ssafy.atlassian.net/browse/S15P31A303-635)
- 브랜치: `refactor/S15P31A303-635-remove-custom-tasks`
- 완료 기준:
  - [ ] 직접 추가 할 일 CRUD·완료 API(`CustomTaskController`·`Api`·`ExceptionHandler`·`TaskRequest`·`CompletionRequest` 중 CUSTOM 전용)와 `CustomTaskService`·`CustomTaskRepository`·`CustomTaskInput`·`CustomTask`·`CustomTaskNotFoundException`을 지운다
  - [ ] 다음 할 일(B17, `NextTaskService`)과 일정 조회(`PreparationScheduleService`)에서 직접 추가 할 일 합치기를 지운다. 응답 JSON 변화는 API 명세에 반영한다
  - [ ] Flyway 마이그레이션으로 CUSTOM 행과 379가 더한 저장 구조를 정리한다. 기존 마이그레이션 파일은 고치지 않는다
  - [ ] ADR 0010을 Deprecated로 바꾸고 이유를 남긴다. 도메인 README를 맞춘다
  - [ ] `./gradlew build` 성공, ArchUnit 통과, OpenAPI 변화가 삭제한 경로·필드뿐임을 확인

## 왜 필요한가

2026-11-10 팀 결정으로 직접 추가 할 일(-379) 기능을 폐기했다. S15P31A303-610이 preparation 모듈을 housingapplication으로 옮기기 전에 지워, 곧 지울 코드를 옮기지 않게 한다.

## 할 일 — 파일 단위

### 지울 파일 (`backend/src/main/java/com/oinkoink/domain/preparation/`)

- `presentation/CustomTaskController.java`, `presentation/CustomTaskExceptionHandler.java`, `presentation/api/CustomTaskApi.java`
- `presentation/dto/TaskRequest.java`, `presentation/dto/CompletionRequest.java` — 둘 다 `CustomTaskController`만 쓴다(확인함)
- `application/CustomTaskService.java`, `application/dto/response/CustomTask.java`, `application/exception/CustomTaskNotFoundException.java`
- `domain/CustomTaskInput.java`, `infrastructure/CustomTaskRepository.java`
- 테스트: `backend/src/test/java/com/oinkoink/domain/preparation/CustomTaskControllerTest.java`, `CustomTaskServiceTest.java`

### 고칠 코드

- `application/NextTaskService.java`: `CustomTaskService` 의존과 `findCustomTasks`·CUSTOM `toTask`를 지운다. 정렬은 「지금 할 공고 행동 → 그 밖의 공고 행동」만 남긴다
- `application/dto/response/NextTaskResponse.java`: `Task`의 `taskId`·`memo`(CUSTOM만 채움) 필드를 지운다. Javadoc의 직접 추가 설명을 정리한다. `source`는 `NOTICE` 하나만 오지만 필드는 남긴다(FE 구분 값 유지)
- `application/PreparationScheduleService.java`: `CustomTaskService` 의존과 CUSTOM 일정 합치기를 지운다
- `application/dto/response/PreparationScheduleResponse.java`: `Event.taskId`(CUSTOM만 채움)를 지운다. `source`·`completed`는 남긴다(`completed`는 항상 `false`)
- `presentation/api/NextTaskExamples.java`: CUSTOM 예시 항목을 지운다
- 테스트: `NextTaskControllerTest`, `NextTaskIntegrationTest`, `PreparationScheduleIntegrationTest`, `PreparationScheduleTest`, `global/config/OpenApiDocumentationTest`(custom-tasks 경로 단언 제거)를 맞춘다. `support/FlywayMigrationTest`·`DbRolePermissionTest`는 새 마이그레이션 적용으로 확인한다

### 바뀌는 공개 API·JSON

- 삭제 경로: `POST/GET /api/me/custom-tasks`, `GET/PUT/DELETE /api/me/custom-tasks/{taskId}`, `PUT /api/me/custom-tasks/{taskId}/completion`. 오류 코드 `CUSTOM_TASK_NOT_FOUND`도 사라진다
- B17 `tasks[]`: `source: "CUSTOM"` 항목이 더는 오지 않고 `taskId`·`memo` 필드가 빠진다
- 일정 조회(-254) `events[]`: `source: "CUSTOM"` 이벤트가 오지 않고 `taskId` 필드가 빠진다
- OpenAPI: 위 경로와 스키마 `TaskRequest`·`CompletionRequest`·`CustomTask`(·`ApiResponseCustomTask` 등 래퍼), `Task.taskId`·`Task.memo`·`Event.taskId`만 빠져야 한다

### 새 마이그레이션 `backend/src/main/resources/db/migration/V202611101230__remove_custom_tasks.sql`

순서대로:

1. `DELETE FROM housing.preparation_item WHERE item_kind='CUSTOM'` (UPDATE 트리거만 있어 삭제는 막히지 않는다)
2. `DROP TRIGGER tr_custom_owner`, `DROP FUNCTION housing.guard_custom_owner()`
3. `DROP INDEX housing.ix_custom_task_member_date`
4. `preparation_item`에서 `fk_custom_application_owner`, `fk_preparation_member`, `ck_preparation_owner` 제약을 지우고 `member_id` 컬럼을 지운다. 뷰 `preparation_item_detail`은 379 이전에 `p.*`로 만들어져 `member_id`를 포함하지 않으므로 영향이 없다
5. `housing_application_record`의 `uq_application_owner`를 지운다(다른 FK·코드에서 쓰지 않음을 확인함)
6. `preparation_item.housing_application_record_id`를 다시 `NOT NULL`로 둔다(CUSTOM이 아닌 행은 `ck_preparation_owner`로 이미 NOT NULL이 보장됨). PostgreSQL 18은 NOT NULL도 이름 있는 제약으로 저장하므로 `ADD CONSTRAINT nn_preparation_item__housing_application_record_id NOT NULL housing_application_record_id`로 원래 이름까지 복원한다
7. `guard_prepared_state()`를 379 이전 본문(CUSTOM 분기 없음)으로 되돌린다
8. CHECK 정리: `ck_preparation_item__item_kind_values`를 `('DOCUMENT','PROCEDURE')`로, `ck_preparation_item__item_fields`에서 CUSTOM 분기를 뺀다. 제약 COMMENT를 다시 단다
9. COMMENT 정리: 테이블과 `item_kind`·`title`·`due_date`·`due_time`·`memo`·`is_completed` 컬럼 설명에서 CUSTOM 설명을 「사용하지 않음(-635), 항상 NULL」 식으로 바꾼다

`title`·`due_date`·`due_time`·`memo` 컬럼 자체는 남긴다. 뷰 `preparation_item_detail`이 이 컬럼을 참조해 지우려면 뷰를 다시 만들고 권한·COMMENT를 다시 달아야 해서 범위가 커진다. CHECK가 두 종류 모두 NULL을 강제하므로 값은 들어오지 않는다.

### 문서

- `backend/docs/adr/0010-custom-task-ownership.md`: 상태 Deprecated(대안 없음), 폐기 날짜·이유(2026-11-10 기능 삭제 결정, -635 마이그레이션으로 구조 제거)를 적는다
- `backend/docs/adr/README.md`: 0010 상태를 Deprecated로
- `backend/src/main/java/com/oinkoink/domain/README.md`: preparation 설명에서 CUSTOM CRUD·합치기 문장을 지운다
- `docs/api/notice-analysis-api.md`: 「직접 추가 할 일 API (-379)」 절 삭제(삭제 이력 한 줄 남김), B17의 CUSTOM 예시·필드·정렬·연동 시점 설명, 일정 조회의 CUSTOM 규칙·예시를 맞춘다. 변경 이력에 한 줄 추가
- ADR 0014의 `CustomTaskInput` 예시는 당시 결정 기록이라 고치지 않는다

## 검증 — 단계 → 확인 방법

- 남은 참조 → `grep -rn "CustomTask\|custom-tasks\|CUSTOM" backend/src` 결과가 마이그레이션 이력·의도한 곳뿐
- 빌드 → `./gradlew build`(Testcontainers, 백그라운드) 성공. Checkstyle 0건, ArchUnit 테스트 통과, Flyway·DB 권한 테스트 통과
- OpenAPI → 작업 전(develop)과 후에 `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 받아 키 정렬 후 diff. 차이가 위 「바뀌는 공개 API·JSON」뿐인지 확인

## 하지 않을 것

- preparation 모듈의 나머지(서류 체크·목록·진행률·다음 할 일·일정)를 옮기거나 리팩터링(-610 범위)
- `title`·`due_date`·`due_time`·`memo` 컬럼과 뷰 재작성(필요하면 별도 티켓)
- FE의 `source: 'CUSTOM'`·`taskId`·`memo` 타입·목 정리(`frontend/src/features/application/types.ts`, `mocks.ts`) — FE 담당 후속
- 머지와 Jira 상태 변경

## 열린 질문

- B17 `Task.taskId`·`memo`와 일정 `Event.taskId`를 JSON에서 지우는 안(권장)과, FE 호환을 위해 필드를 남기고 항상 `null`로 두는 안 중 무엇으로 할까? FE 코드는 타입·목에만 이 필드를 두고 로직에서 쓰지 않는다
- CUSTOM 전용 컬럼 4개를 남기는 안(권장)으로 충분한가?
