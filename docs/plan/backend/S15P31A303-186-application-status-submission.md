# S15P31A303-186 — [BE][APP·CHG] 신청 상태 변경·제출 기록 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-186
- 브랜치: `feat/S15P31A303-186-application-status-submission`
- 완료 기준:
  - [ ] B4 상태 변경 API: 그 기록 절차의 상태만 받고(없으면 `STATUS_NOT_IN_FLOW`), 값이 실제로 바뀔 때만 입력 버전 +1
  - [ ] B4 종료 계약: `CLOSED` + `terminationReason` 저장(-375/ADR 0008) — `is_completed=true`, 진행 상태는 마지막 값 유지, `CONTRACT_COMPLETED`는 현재 `CONTRACTED`일 때만·사유 null
  - [ ] B5 제출 기록 / B6 제출 취소 API: 한 기록·한 단계 1건, 종료 기록 거부(`APPLICATION_CLOSED`), 새로 기록·삭제 시에만 입력 버전 +1
  - [ ] 저장 시 판정·중복 대조를 돌리지 않음
  - [ ] 테스트 작성·통과(절차 밖 상태 거부, 전이 제약 없음, 입력 버전 +1, 제출/제출 취소, 종료 기록 제출 거부)

## 왜 필요한가

07-1 상태 변경 시트와 07-6 「제출했어요」가 지금은 임시 프로필 값이다(명세 B2·B3 비고 `-186에서 잇는다`). 등록(B10·B11, -310)·수정(B12·B13, -242)은 있으나 **상태 변경과 제출 사실을 저장하는 쓰기 API가 없다.** 이 티켓이 B4·B5·B6을 만들어 신청 관리 쓰기 경로를 닫고, 종료 목록 이동·계약 완료 종료의 저장 계약(-375)을 실제 구현으로 맞춘다.

## 할 일 — 파일 단위

DB 스키마는 이미 존재한다. `housing_application_record`(`current_status`·`is_completed`·`termination_reason`·`selection_facts_json`·`contract_facts_json`)와 `document_submission_fact`(`stage`·`submitted_on`·`recorded_at`, `UNIQUE(record_id, stage)`, `ON DELETE CASCADE`)를 그대로 쓴다. **마이그레이션 추가 없음.**

- `presentation/HousingApplicationStatusApi.java` (신규): B4 `PUT …/{id}/status`, B5 `PUT …/{id}/submissions/{stage}`, B6 `DELETE …/{id}/submissions/{stage}` 의 HTTP 계약·OpenAPI 문서. 응답은 모두 `ApiResponse<Void>`(200 `{success:true}`).
- `presentation/HousingApplicationStatusController.java` (신규): 위 계약 실행. `HousingApplicationStatusService`에 위임.
- `presentation/HousingApplicationStatusExamples.java` (신규): OpenAPI 예시 상수.
- `application/StatusChangeRequest.java` (신규): `{ status, terminationReason }`. `status`는 요청 전용 enum(7개 진행 상태 + `UNKNOWN` + `CLOSED`), `terminationReason`은 요청 전용 enum(`NOT_SELECTED`·`WITHDRAWN`·`OTHER`·`CONTRACT_COMPLETED`). Bean Validation으로 `status` 필수. 배치는 형제 DTO(`LinkedApplicationRequest` 등)와 같은 `application/`.
- `application/HousingApplicationStatusService.java` (신규): B4·B5·B6 사용 사례. `RecordService`가 "상태는 여기서 바꾸지 않는다"고 명시하므로 별도 서비스로 둔다.
  - B4: 기록 조회 → 절차 상태 선택지 검증 → `CLOSED`/`CONTRACT_COMPLETED` 매핑 → 값이 바뀌면 저장 + `selection_facts_json`/`contract_facts_json` 기록 + 입력 버전 +1.
  - B5: 종료 기록이면 `APPLICATION_CLOSED`, 아니면 `document_submission_fact` upsert(이미 있으면 무변경), 새로 생기면 입력 버전 +1.
  - B6: 종료 기록이면 `APPLICATION_CLOSED`, 아니면 삭제(없어도 성공), 지워지면 입력 버전 +1.
- `application/ApplicationRecordWriter.java` + `infrastructure/JdbcApplicationRecordWriter.java` (변경): 상태/제출 저장 메서드 추가.
  - 절차 판정용 읽기(기록의 공급틀·일정, `current_status`·`is_completed`·`termination_reason`) — `-252`의 `ApplicationCardParts.flow()`가 쓰는 조회를 재사용하거나 같은 입력을 돌려주는 조회 추가.
  - `updateStatus(applicationId, …)`, `insertSubmission(applicationId, stage)`(이미 있으면 영향 0행), `deleteSubmission(applicationId, stage)`(영향 행 수 반환).
- `application/exception/StatusNotInFlowException.java` (신규) + `presentation/HousingApplicationExceptionHandler.java` (변경): `400 STATUS_NOT_IN_FLOW`. `APPLICATION_CLOSED`(409)는 제출 API용으로 추가, `APPLICATION_NOT_FOUND`·`VALIDATION_FAILED`는 기존 재사용.
- `src/test/.../HousingApplicationStatusIntegrationTest.java` (신규): 아래 검증 항목.
- `docs/api/notice-analysis-api.md` (변경): B4의 `CLOSED` 저장 표현·`STATUS_NOT_IN_FLOW`·facts 기록 등 `-186 구현 때 맞춘다`로 남은 부분 반영.

## 검증 — 단계 → 확인 방법

- 최신화 → `git fetch origin && git rebase origin/develop`
- 로컬 검사 → `backend/`에서 README의 검사 명령(테스트·NullAway 연결 컴파일) 1회 실행. 실제 명령은 `backend/README.md`에서 확인해 사용(명령을 지어내지 않음).
- 통합 테스트로 확인할 결과:
  - 전이 제약 없음(신청 완료 → 계약 완료 직행 저장)
  - 절차에 없는 상태 거부(`STATUS_NOT_IN_FLOW`), `CONTRACTED` 아닌데 `CONTRACT_COMPLETED` 거부
  - `CLOSED`+사유 저장 시 `is_completed=true`·진행 상태 유지, `CONTRACT_COMPLETED` 시 사유 null·`CONTRACTED` 유지
  - 같은 값 저장은 입력 버전 미증가, 실제 변경은 +1
  - B5 제출 1건 생성·중복 무변경, B6 취소, 종료 기록 제출/취소 `APPLICATION_CLOSED`
  - 미인증 401, 남의 기록 404

## 하지 않을 것

- 저장 시 판정·중복 대조 실행(조회 API가 다시 산출)
- 날짜·예비순번 입력, 계약일 채우기
- `CLOSED`를 새 진행 상태로 저장(-375: 진행 상태는 마지막 값 유지, 종료는 `is_completed`+사유)
- FE 화면, 상태 선택지 응답(B9 -241 몫), 과거 상세(B3 -252)
- DB 스키마 변경(기존 칼럼·테이블 사용)

## 열린 질문

1. **직접 입력·공급틀 미상 기록의 상태 선택지**: `ApplicationFlowRule.decide(...)`가 `null`이면 B4 검증 기준을 무엇으로 둘지. `-252`의 B3가 직접 입력 기록에 내리는 `statusFlow`와 맞춰야 한다(현재안: `null`이면 `STANDARD` 선택지로 검증). 구현 중 B3 동작을 확인해 일치시키겠습니다 — 다른 기대가 있으면 알려주세요.
2. **`selection_facts_json`/`contract_facts_json` 적재 형태**: 명세는 "사실을 남긴다"까지만 정하고 날짜·필드를 안 받는다. 최소 형태(예: `{recordedAt}` 한 건 append, 되돌릴 때 유지)로 구현하려 합니다. 별도 필드가 필요하면 지정 바랍니다.
3. **티켓 2번(서류제출 마감 후 취소 1회 안내 문구)**: ~~명세 v0.3 B4 응답은 `data` 없음(`{success:true}`)으로 안내 문구가 빠져 있습니다.~~ **(결정 2026-11-08: 최신 명세 v0.3을 따라 응답에 안내 문구를 넣지 않고 티켓 2번은 범위에서 제외한다.)**
4. **요청 DTO 배치**: 형제 코드와 일관되게 `application/`에 둡니다(housingapplication은 ADR 0014 패키지배치 적용 모듈이 아님). `presentation/dto`로 옮기길 원하면 반영하겠습니다.
