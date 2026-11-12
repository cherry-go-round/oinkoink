# S15P31A303-734 — 애그리거트 경계를 유지하며 세부 패키지 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-734](https://ssafy.atlassian.net/browse/S15P31A303-734)
- 브랜치: `refactor/S15P31A303-734-aggregate-subpackages`
- 기준: `origin/develop`의 `48d4ff8d`. 검토 기준 `c92fbd21`과 백엔드 차이가 없다.
- 크기: 큼. 세 업무 모듈의 패키지와 공통 배치 규칙을 함께 정리한다.
- 완료 기준:
  - [ ] 신청 기록의 루트·상태·제출·체크 핵심 타입은 함께 두고 주변 계산을 분리한다.
  - [ ] 신청 기록 application·presentation을 합의한 다섯 사용 사례로 나눈다.
  - [ ] 프로필의 루트·사람·답은 함께 두고 온보딩·항목 정의·이력을 분리한다.
  - [ ] 엔진 DTO를 요청·응답 및 응답 구성요소별로 정리한다.
  - [ ] 애그리거트 경계·저장 책임·트랜잭션·URL·HTTP 상태·JSON·외부 타입 이름을 보존한다.
  - [ ] 배치 검사·지침·ADR·README·애그리거트 구조도를 실제 코드와 맞춘다.
  - [ ] 백엔드 build, OpenAPI 전후 비교, 엔진·저장 JSON 호환 검증을 통과한다.

## 왜 필요한가

신청 기록 domain·application·presentation, 프로필 domain, 엔진 계약 DTO에 여러 책임의 파일이 모여 있어 탐색하기 어렵다. 파일 수를 고르게 줄이기보다 루트가 지키는 상태와 구성원을 가까이 두고, 주변 계산·사용 사례·외부 계약 구조를 드러낸다.

애그리거트 경계와 저장 책임은 ADR [0025](../../../backend/docs/adr/0025-application-record-aggregate.md)·[0028](../../../backend/docs/adr/0028-profile-root-single-save.md)을 따른다. 영역과 계층은 ADR [0027](../../../backend/docs/adr/0027-area-packages-in-modules.md)을 바탕으로 계층 내부 묶음만 보완한다. 같은 모듈의 영역 간 참조는 현행 규칙대로 허용한다.

## 할 일 — 파일 단위

아래 Java 파일명은 `.java`를 생략했다. 경로는 `backend/src/main/java/com/oinkoink/domain/` 기준이다. 이동 파일의 package·import·Javadoc 참조와 소비자의 import를 함께 수정한다.

### 1. 신청 기록 domain

기준 경로: `housingapplication/applicationrecord/domain/`. 아래 이동 대상 외의 기존 파일은 루트에 둔다.

| 현재 루트의 파일 | 이동할 하위 패키지 | 역할 |
| --- | --- | --- |
| `DocumentDeadlineRule`, `DocumentDecision`, `DocumentListRule`, `DocumentProgress`, `DocumentStageRule`, `IssueCriteria`, `IssuedOnWarning` | `document/` | 서류 선별·단계·기한·발급·진행률 계산 |
| `ApplicationFlowRule`, `ScheduleEntry`, `SchedulePoint`, `NextScheduleRule`, `NextTaskGuide`, `NextTaskRule` | `schedule/` | 공고 일정에서 신청 흐름·다음 일정·할 일 계산 |
| `ConfirmationAnswer`, `ConfirmationHide`, `StatusConfirmationKey`, `StatusConfirmationRule` | `confirmation/` | 상태 확인 안내·숨김 설정 |
| `MultipleApplicationRule`, `ReserveReplacementRule`, `MoveInClearRule`, `SameNoticeDateRule` | `multipleapplication/` | 여러 기록의 중복·예비 지위 대조 |

루트에는 다음 22개를 함께 둔다.

- 루트·상태·제출: `HousingApplicationRecord`, `ApplicationStatus`, `ApplicationFlow`, `StatusChange`, `TerminationReason`, `SubmissionStage`.
- 서류 체크 핵심 값: `DocumentStage`, `DocumentCheckState`, `DocumentTargetKey`.
- 기록 값·입력 규칙: `ManualNotice`, `AppliedHouse`, `CurrentHouses`, `RecordAnswer`, `RecordAnswerState`, `AnswerBasis`, `PriorityRegionRule`, `PrioritySubjectRule`.
- 루트의 변경 제약: `ApplicationClosedException`, `ApplicationNotClosedException`, `InvalidApplicationRecordException`, `StatusNotInFlowException`, `DocumentStageSubmittedException`.

`ApplicationFlow`는 루트가 쓰는 흐름 값이고, `ApplicationFlowRule`은 일정을 해석하는 계산이므로 구별한다. `ApplicationFlowRule`과 `ScheduleEntry`를 같이 옮겨 `fixed()`·`period()`의 패키지 전용 접근을 유지한다. `ReserveReplacementRule`과 `MoveInClearRule`도 함께 이동한다.

### 2. 신청 기록 application

기준 경로: `housingapplication/applicationrecord/application/`.

| 현재 루트의 파일 | 이동할 하위 패키지 |
| --- | --- |
| `DocumentCheckService`, `DocumentCheckQueryRepository`, `DocumentListService`, `DocumentListQueryRepository`, `DocumentProgressService`, `DocumentStageFinder`, `SavedDocumentChecks` | `document/` |
| `HousingApplicationStatusService`, `ApplicationStatusWriter`, `DocumentSubmissionQueryRepository` | `status/` |
| `StatusConfirmationService`, `ConfirmationPreferenceQueryRepository` | `confirmation/` |
| `MultipleApplicationGuidanceService`, `MultipleApplicationGuidanceAssembler`, `NoticeMultipleApplicationService`, `RestrictionMatchService`, `RestrictionMatchQueryRepository` | `multipleapplication/` |
| `NextTaskService`, `PreparationScheduleService` | `schedule/` |

기본 기록 등록·수정·조회와 기반 계약 14개는 루트에 둔다: `ActiveApplicationService`, `ApplicationAnswers`, `ApplicationNoticeSearchService`, `ApplicationRecordQueryRepository`, `ApplicationRecordWriter`, `ApplicationScope`, `ApplicationTargetQueryRepository`, `CurrentHousesService`, `HousingApplicationFormService`, `HousingApplicationRecordService`, `LinkedNoticeService`, `MyApplicationService`, `NoticeRecordCountQueryRepository`, `RecordAssessmentService`.

| 현재 하위 경로와 파일 | 새 하위 경로 |
| --- | --- |
| `dto/request/DocumentCheckServiceRequest` | `document/dto/request/` |
| `dto/request/StatusChangeServiceRequest` | `status/dto/request/` |
| `dto/response/DocumentCheckResponse`, `DocumentDetailResponse`, `DocumentListResponse`, `DocumentProgressResponse` | `document/dto/response/` |
| `dto/response/StatusConfirmationResponse` | `confirmation/dto/response/` |
| `dto/response/MultipleApplicationGuidanceResponse` | `multipleapplication/dto/response/` |
| `dto/response/NextTaskResponse`, `PreparationScheduleResponse` | `schedule/dto/response/` |
| `exception/DocumentRequirementNotFoundException`, `DocumentStageNotCurrentException` | `document/exception/` |

나머지 DTO·예외는 기존 위치에 둔다. `HousingApplicationFormService.findChoices`·`FormChoices`와 소비자는 같은 패키지에 둔다. 여러 사용 사례가 호출하는 `LinkedNoticeService`는 클래스·호출 메서드·결과 타입 중 하위 패키지에서 필요한 선언만 공개한다. 공개 범위 조정에 따른 동작 변경은 하지 않는다.

### 3. 신청 기록 presentation

기준 경로: `housingapplication/applicationrecord/presentation/`.

| 현재 루트의 파일 | 이동할 하위 패키지 |
| --- | --- |
| `DocumentCheckController`, `DocumentCheckExceptionHandler`, `DocumentListController`, `DocumentListExceptionHandler`, `DocumentProgressController` | `document/` |
| `HousingApplicationStatusController` | `status/` |
| `StatusConfirmationController`, `StatusConfirmationExceptionHandler` | `confirmation/` |
| `MultipleApplicationGuidanceController`, `NoticeMultipleApplicationController` | `multipleapplication/` |
| `NextTaskController`, `NextTaskExceptionHandler`, `PreparationScheduleController` | `schedule/` |

각 Controller와 이름이 대응하는 기존 `api/*Api`, `api/*Examples`도 해당 묶음의 `api/`로 함께 이동한다.

- `dto/DocumentCheckRequest` → `document/dto/`.
- `dto/StatusChangeRequest` → `status/dto/`.
- `dto/ConfirmationHideRequest` → `confirmation/dto/`.
- 기본 기록·홈·목록·입력 폼·공고 검색의 Controller·API·DTO는 기존 위치에 둔다.
- `HousingApplicationExceptionHandler`는 루트에서 기존 `assignableTypes`와 예외 매핑을 보존한다.
- 하위 API에서 공유하는 `HousingApplicationFormExamples`의 클래스와 오류 예제 상수 두 개(`UNAUTHORIZED`, `NOTICE_NOT_FOUND`)만 공개한다. 예제 JSON은 보존한다.
- `housingapplication/applicationrecord/infrastructure/`의 15개 저장·조회 구현은 같은 위치에서 새 계약을 import한다.

### 4. 프로필 domain

기준 경로: `member/profile/domain/`.

| 현재 루트의 파일 | 이동할 하위 패키지 |
| --- | --- |
| `OnboardingProfile`, `OnboardingMemberSlots`, `ChildListChange`, `OnboardingStepNotFoundException` | `onboarding/` |
| `ProfileCatalog`, `ProfileField`, `ProfileSection`, `ProfileValueType` | `field/` |
| `FactHistory`, `FactRecord` | `history/` |

`Profile`, `ProfilePerson`, `ProfileAnswer`, `AnswerState`, `ChildProfile`, `HouseholdMember`, `HouseholdPerson`과 프로필·세대원 변경 예외는 루트에 둔다. 기존 `question/`은 유지한다. `ProfilePerson` 생성·변경 메서드와 `Profile.findChangedAnswers`의 패키지 전용 접근을 보존한다. 이력은 계속 `ProfileRepository.save`가 처리한다.

### 5. 엔진 계약 DTO

기준 경로: `judgment/assessment/infrastructure/client/dto/`. 현재 루트의 35개를 다음처럼 옮긴다.

| 새 하위 경로 | 파일 |
| --- | --- |
| `request/` | `JudgmentDetailRequest`, `JudgmentBatchRequest`, `NoticeContext`, `NoticeAnswers`, `Person`, `Member`, `History`, `FactHistoryEntry` |
| `response/` | `JudgmentDetailResponse`, `JudgmentBatchResponse`, `BatchItem`, `NoticeStatus`, `Judged`, `BaseDate`, `NoticeResult`, `Applies` |
| `response/track/` | `Track`, `TrackSummary`, `Identification`, `ScopeUnit`, `ScopeUnitResult`, `UnitResult`, `Rank`, `Points`, `PointItem` |
| `response/condition/` | `Condition`, `AskField`, `NoticeAskField`, `CheckGuide` |
| `response/display/` | `Display`, `DisplayPart`, `Threshold`, `ThresholdRef` |
| `response/document/` | `Documents`, `DocItem` |

외부 타입 이름·record 구성요소·Jackson 계약은 보존한다. `JudgmentJsonMapper`와 `AssessmentRecordMapper` 등 소비자의 참조를 갱신한다. `AssessmentRecord`는 JSON 문자열을 저장하며 DTO를 자식 엔티티로 취급하지 않는다.

### 6. 배치 검사·null 계약·기존 테스트

- `backend/src/test/java/com/oinkoink/architecture/PackagePlacementRulesTest.java`: application·presentation의 루트 또는 업무 묶음 한 단계 아래에서 기존 `api`, `dto/request`, `dto/response`, `exception` 위치를 인식한다. 업무 묶음에서 Controller의 OpenAPI 애너테이션 금지와 요청·응답·조회 계약 배치를 계속 검사한다. 무제한 하위 경로 허용으로 풀지 않는다.
- `backend/src/test/java/com/oinkoink/architecture/DependencyRulesTest.java`: 기존 모듈 순서·계층 규칙을 유지하며 이동한 타입에도 검사 적용을 확인한다.
- `backend/src/test/java/com/oinkoink/`의 이동 대상 단위 테스트: 대응하는 패키지로 옮기고, 통합 테스트·HTTP 테스트·fixture의 참조를 갱신한다. 테스트 목적과 검증 내용을 유지한다.
- 새 내부 패키지마다 `package-info.java`에 기존 `@NullMarked` 계약을 이어간다. 엔진 외부 계약 DTO에는 일괄 적용하지 않는다.
- 패키지 문자열·리플렉션·스캔·정적 import·중첩 타입 참조를 검색하여 누락을 확인한다.

### 7. 문서

- `backend/docs/adr/0030-aggregate-aware-subpackages.md`: 계층 내부 업무 묶음과 루트·구성원 인접 배치의 선택, 대안, 공개 범위 조정 비용을 기록한다. ADR 0027의 영역·계층 결정과 0025·0028의 저장 경계를 보완한다. 생성 시 번호 중복을 다시 확인한다.
- `backend/docs/adr/README.md`: 새 ADR을 등록한다.
- `backend/AGENTS.md`: 업무 묶음 아래의 기존 기술별 배치 규칙과 참조 지침을 반영한다.
- `docs/conventions/backend/function-naming.md`: 타입 접미사 표의 application·presentation 위치도 업무 묶음 아래에 적용된다는 설명을 맞춘다.
- `backend/src/main/java/com/oinkoink/domain/README.md`: 실제 패키지 배치와 애그리거트 핵심·주변 기능의 관계를 설명한다.
- `backend/src/main/java/com/oinkoink/domain/judgment/README.md`: 엔진 요청·응답 경로와 JSON 호환성 설명을 맞춘다.
- `backend/docs/애그리거트구조.mmd`: 실제 객체 보유·DB 자식·조회 계산·외부 계약 해석을 구별한다. 다음 할 일을 신청 기록의 내부 보유 VO로 표현하지 않고, 프로필 이력과 판정 JSON도 실제 저장 방식에 맞게 표시한다.
- `backend/README.md`: API 하위 경로 설명을 새 규칙에 맞춘다.
- `docs/result/backend/S15P31A303-734-aggregate-subpackages.md`: 구조·코드·실제 검증·미충족 기준과 전달 상태를 결과 템플릿으로 작성한다.

## 검증 — 단계 → 확인 방법

1. 구현 전 기준 확보 → Docker와 JDK 환경을 확인하고, 변경 전 `backend`에서 `.\gradlew.bat bootTestRun`으로 로컬 테스트 앱을 실행해 `/v3/api-docs` JSON을 임시 경로에 보관한다. 기존 엔진 요청·상세/묶음 응답 및 저장 판정 JSON fixture와 회귀 검사를 확인한다.
2. 이동 후 컴파일·정적 검사·전체 회귀 → `backend`에서 `.\gradlew.bat build`. Checkstyle main/test, NullAway main 컴파일, ArchUnit, 단위·HTTP·DB 통합 테스트와 실행 jar 생성을 확인한다. 빌드 통과 후 같은 상태의 검사는 반복하지 않는다.
3. 공개 API → 변경 후 `bootTestRun`의 `/v3/api-docs`를 받아 객체 키 순서를 정규화해 변경 전과 비교한다. 경로·메서드·상태·스키마·예제가 같은지 확인한다. HTTP 회귀 검사로 advice 적용 범위·오류 코드·Bean Validation도 확인한다.
4. 엔진·저장 JSON → 기존 fixture의 상세·묶음 요청 직렬화, 상세·묶음 응답 역직렬화, 저장된 판정 요청/응답 복원을 검증한다. snake_case·null 생략·알 수 없는 필드 무시·중첩 응답 구조를 확인한다. 필요한 계약 검증이 기존 테스트에 없을 때 해당 회귀 검사만 보강한다.
5. 최종 검토 → `git diff --check`, 이동 전후 파일 대응과 옛 패키지 참조 검색, 문서 링크·구조도 검토. 루트에서 변경·저장까지의 흐름과 새 공개 멤버의 최소 범위를 읽고 가독성 근거를 기록한다.
6. 최신 기준 반영 → 커밋 전 `git fetch origin`으로 확인한다. 기준 브랜치가 바뀌었고 미커밋 변경이 있으면 임의 stash·임시 커밋 없이 상태를 알리고, 커밋 승인 이후 rebase와 영향받은 검사를 수행한다.

실행 불가·기존 실패는 실제 사유와 영향을 기록한다. OpenAPI 비교나 JSON 검증을 못 했으면 build 성공으로 대체하지 않고 미충족 완료 기준으로 남긴다. 검증 산출물은 저장소 밖 임시 경로 또는 build 아래에 둔다.

## 하지 않을 것

- 애그리거트·모듈·저장소 신설, 신청 기록 저장 진입점 통합, DB 스키마·SQL·트랜잭션 변경.
- `domain/status`, 프로필 `domain/household` 신설, `judgment/assessment/application`의 추가 분리.
- 같은 모듈의 영역 간 참조 제한, 새 프레임워크·의존성·추상화 도입.
- 공개 API·엔진 계약·업무 로직·타입 이름 변경, 무관한 리팩터링.
- 과거 계획·결과 문서의 옛 경로를 현재 경로로 일괄 치환.

## 열린 질문

- 없음. 사용자가 계획서 제시 후 “구현해”로 구현을 승인했다.

## 후속 운영 타입 분리와 테스트 정렬

- 이 절은 앞선 22개 루트 유지 결정을 보완하며, 후속 변경의 최종 배치를 정의한다.
- 기준 커밋은 `f070ca0f`다. 사용자가 2026-11-12에 아래 운영 타입 분리와 앞서 논의한 테스트 패키지 정렬을 승인했다.
- `applicationrecord/domain/answer`로 `RecordAnswer`, `RecordAnswerState`, `AnswerBasis`를 이동한다.
- `applicationrecord/domain/choice`로 `PriorityRegionRule`, `PrioritySubjectRule`을 이동한다.
- `applicationrecord/domain/house`로 `AppliedHouse`, `CurrentHouses`를 이동한다.
- 기존 `applicationrecord/domain/document`로 `DocumentCheckState`, `DocumentTargetKey`를 이동한다.
- 루트 직속 타입은 22개에서 13개가 된다. 새 세 패키지에는 `@NullMarked`를 선언한다. 기존 예외의 접근 범위를 보존한다.
- 백엔드 테스트 전체에서 단위 테스트는 검증 대상과 같은 패키지로 정렬한다. 컨트롤러·HTTP 통합 테스트는 대응 presentation으로, 서비스·저장소 통합 테스트는 주 대상의 application·infrastructure로 옮긴다. 여러 업무를 함께 검증하는 테스트는 주 사용 사례를 기준으로 배치한다.
- 구체적으로 housingapplication 최상위의 서류·일정 테스트 19개, applicationrecord의 상태·상태 확인 통합 테스트, notification 최상위 테스트 8개와 나머지 불일치 테스트를 조사·이동한다. 공용 support·architecture와 복수 DTO 계약 테스트는 역할에 맞는 공통 위치를 유지한다.
- package·import·FQCN·Javadoc 참조와 필요한 같은 패키지 타입 참조를 갱신한다. 테스트 메서드·SQL 및 JSON 리소스·업무 로직은 보존한다.
- ADR 0030, domain README, 구조도, 계획·결과 문서를 최종 위치와 개수에 맞춘다. 과거 실행 기록은 당시 기준으로 남긴다.
- 검증은 이동 전후 대응 및 본문 비교, 옛 FQCN 검색, `git diff --check`, Docker·JDK 확인 후 backend에서 `.\gradlew.bat cleanTest build` 단독 실행이다. 이전 1,674건 대비 테스트 검출·실행 건수를 확인한다.
- 완료 기준은 9개 운영 타입 이동, 루트 13개 확인, 테스트 위치 정렬, 메서드 수와 계약 보존, build 통과다. 이번 변경의 커밋·push·MR은 별도 승인 절차를 적용한다.
- 직접 호출하는 패키지 전용 서비스·메서드가 있는 `HousingApplicationRecordChangeIntegrationTest`, `HousingApplicationRecordIntegrationTest`, `MultipleApplicationGuidanceIntegrationTest`, `SavedHouseIntegrationTest`는 해당 application 패키지에 둔다. 총 테스트 이동은 43개다.

## 최신 develop 통합

사용자의 최신 반영 요청에 따라 `origin/develop`의 `f0b0a127` 위로 기존 커밋을 rebase하고 미커밋 변경을 복원한다. 북마크 애그리거트의 업무·저장 구조를 보존한다. 중복 ADR 번호는 기존 북마크 ADR 0029를 유지하고 패키지 배치 ADR을 0030으로 바꿔 참조를 갱신한다. 추가된 `NoticeBookmarkIntegrationTest`는 HTTP 중심 검증이므로 bookmark/presentation으로 옮긴다. 통합 후 전체 build와 이동 본문·패키지 감사를 수행한다.