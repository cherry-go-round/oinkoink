# S15P31A303-186 — [BE][APP·CHG] 신청 상태 변경·제출 기록 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-186
- 브랜치: `feat/S15P31A303-186-application-status-submission`
- 계획서: [S15P31A303-186-application-status-submission.md](../../plan/backend/S15P31A303-186-application-status-submission.md)
- 한 줄 요약: 신청 상태 변경(B4)·제출 기록(B5)·제출 취소(B6) 쓰기 API를 추가했다. 기존 DB 스키마를 그대로 쓰며 마이그레이션은 없다.

## 2. 구조

신청 상태·제출은 등록·수정·삭제(`HousingApplicationRecordService`)와 별도 서비스로 두었다. 명세 비고 "상태는 B4"에 맞춘 분리다.

- `presentation/HousingApplicationStatusApi`·`…Controller`·`…Examples` — B4·B5·B6 HTTP 계약·실행·OpenAPI 예시
- `application/HousingApplicationStatusService` — B4·B5·B6 사용 사례
- `application/ApplicationStatusWriter` + `infrastructure/JdbcApplicationStatusWriter` — 상태 UPDATE와 제출 INSERT/DELETE
- `application/StatusChangeRequest` — B4 요청 DTO(요청 전용 enum `TargetStatus`·`TerminationReasonInput`)
- `domain/SubmissionStage` — 제출 단계 enum(`APPLY`·`REVIEW`·`CONTRACT`·`AFTER_HOUSING`)
- `application/StatusNotInFlowException`(400)·`application/ApplicationClosedException`(409) + `presentation/HousingApplicationExceptionHandler`에 핸들러·대상 컨트롤러 추가
- `application/ApplicationCardParts`에 절차 enum을 돌려주는 `CardNotice.decideFlow()` 추가(기존 `flow()`가 재사용)
- 테스트 `HousingApplicationStatusIntegrationTest`(신규), `OpenApiDocumentationTest`(경로 수 가드 52→54)
- 명세 `docs/api/notice-analysis-api.md`에 "-186 구현" 메모 추가

## 3. 코드

- **상태 검증**: 공고 연결 기록은 `ApplicationFlowRule.decide(공급틀, 일정)`로 절차를 정하고, 직접 입력·공급틀 미상 기록은 가장 넓은 `STANDARD`로 본다. 요청 상태가 그 절차의 `allowedStatuses`에 없으면 `STATUS_NOT_IN_FLOW`. 중간 단계 강제는 없다.
- **종료 저장(-375/ADR 0008)**: `status=CLOSED`를 진행 상태로 저장하지 않는다. `is_completed=true`와 종료 사유로 저장하고 진행 상태는 마지막 값을 둔다. `CONTRACT_COMPLETED`는 현재 상태가 `CONTRACTED`일 때만 받아 사유를 비우고 `CONTRACTED`를 유지하며, 아니면 `STATUS_NOT_IN_FLOW`.
- **선정·계약 사실**: `SELECTED`·`RESERVE`·`HOUSING_SELECTED`로 "바뀔 때" `selection_facts_json`에, `CONTRACTED`로 바뀔 때 `contract_facts_json`에 `{status, recordedAt}` 한 건을 덧붙인다. 날짜는 받지 않고 되돌릴 때 지우지 않는다. 적재는 `facts || cast(:fact as jsonb)`로 하되 더할 사실이 없으면 빈 배열 `[]`을 이어 붙여 아무것도 바꾸지 않는다(null 캐스트로 타입 추론이 실패하던 것을 이렇게 피했다).
- **입력 버전**: 상태·완료·사유가 실제로 바뀔 때만 +1(B4), 제출이 새로 생길 때(B5)·지워질 때(B6)만 +1. 같은 값·이미 있는 제출·없는 제출 삭제는 올리지 않는다. 공통 `MemberInputVersionService`를 쓴다.
- **제출(B5·B6)**: `document_submission_fact`에 `UNIQUE(record_id, stage)`로 1건을 두고(`on conflict do nothing`) 지운다. 종료 기록(`completed`)이면 `APPLICATION_CLOSED`(409). `submitted_on`은 null, `recorded_at`은 DB 기본값.
- **오류 매핑**: 모르는 상태 코드·stage는 전역 핸들러가 400으로 처리한다. 저장 시 판정·중복 대조는 돌리지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava compileTestJava checkstyleMain checkstyleTest` | 성공(스타일 1건 수정 후) |
| `./gradlew build` (checkstyle·assemble·test) | 성공. 테스트 1151개 전부 통과 |
| `HousingApplicationStatusIntegrationTest` 10개 | 전이 제약 없음, 절차 밖 상태 거부, `CLOSED`/`CONTRACT_COMPLETED` 저장, 입력 버전 ±규칙, 제출/제출 취소, 종료 기록 제출 거부, 404·401 확인 |
| `OpenApiDocumentationTest` | B4·B5·B6 경로 문서화·요약 검증 통과 |

- 생략·실행 불가 항목과 이유: 없음. 테스트는 실제 Testcontainers(PostgreSQL)로 수행했다.
- 최신 기준 브랜치 반영 여부: `origin/develop`에 무관한 -409가 머지돼 있다. 작업 트리에 미커밋 변경이 있어 rebase는 하지 않았고, 커밋 후 push 직전에 반영한다(절차 5.2).
- 참고: 작업 폴더에 iCloud/Finder가 만든 미추적 `… 2` 중복 파일이 있어 로컬 빌드가 막혀, 되돌릴 수 있게 스크래치패드로 옮긴 뒤 검사했다. 저장소·커밋 대상과는 무관하다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 상태 변경·제출 기록·제출 취소 API와 테스트를 모두 구현·통과했다. 티켓 2번(서류제출 마감 후 취소 1회 안내)은 명세 v0.3을 따라 범위에서 제외(결정 2026-11-08).
- 남은 작업·위험: `selection_facts_json`/`contract_facts_json` 적재 형태는 최소형(`{status, recordedAt}`)이다. 화면에 쓸 때 필드가 더 필요하면 후속으로 넓힌다.
- 전달 상태: 커밋 전. push·MR·머지는 아직 하지 않았다. 머지는 사람이 한다.
