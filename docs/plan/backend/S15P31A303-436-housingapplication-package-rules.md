# S15P31A303-436 — housingapplication 모듈에 패키지 배치·명칭 규칙 적용 (MR 4/5)

## 티켓·완료 기준

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436), 현재 진행 중. 담당자는 비어 있다.
- 브랜치: `refactor/S15P31A303-436-housingapplication-package-rules` (`origin/develop` 6c0aa0ab에서 분리). 열려 있던 !270, !273이 모두 머지된 뒤다. 열린 MR은 없다.
- 작업 크기: 큼. `housingapplication` main 파일 96개 가운데 약 40개를 옮기거나 이름을 바꾸고, 서비스 2개의 공개 메서드 5개의 시그니처를 바꾼다. 다른 모듈 main 파일 10개와 테스트 약 20개를 함께 고친다.
- 이 계획서의 범위: 티켓의 MR 다섯 개 중 네 번째다. 규칙은 첫 MR에서 정했고 여기서는 `housingapplication`에 적용한다. 규칙 문서와 ADR은 고치지 않는다.
- 이 MR에서 채우는 완료 기준(티켓):
  - [ ] ArchUnit 배치·명칭 규칙의 적용 모듈에 `housingapplication` 추가, 통과
  - [ ] ArchUnit 동결 목록에 새 항목 없음(이름·패키지 변경만 반영)
  - [ ] 화면 이름 변경: `HomeApplicationsService`, `HomeApplicationsResponse`
  - [ ] 전체 테스트 통과, JSON 응답 변화 없음. OpenAPI는 응답 클래스 이름 변경에 따른 스키마 이름만 바뀜
- 이 MR에서 채우지 않는 기준: `judgment` 적용, 적용 모듈 목록 제거, MR 다섯 개 머지.

## 왜 필요한가

적용 모듈에 `housingapplication`을 넣고 `PackagePlacementRulesTest`를 돌리면 아래처럼 실패한다(6c0aa0ab 기준).

| 규칙 | 내용 | 위반 |
| --- | --- | --- |
| P2 | application의 `*Response`는 `application.dto.response`에 있다 | 6 |
| P3 | application의 `*Exception`은 `application.exception`에 있다 | 5 |
| P4 | application의 `*Request`는 모두 `*ServiceRequest`이고 `application.dto.request`에 있다 | 10(클래스 5개가 이름과 패키지 둘 다) |
| P7 | `*Api`·`*Examples`는 `presentation.api`에 있다 | 9 |
| P8 | `presentation` 루트는 `io.swagger`를 참조하지 않는다 | 362(애너테이션 참조 수) |
| P9 | `@ResponseStatus`를 쓰지 않는다 | 2 |

최근 머지된 신규 코드(`StatusConfirmation*`, `ConfirmationHideRequest`, `ConfirmationPreferenceQueryRepository`)는 이미 규칙을 따른다. 위반은 그 전에 만든 코드와 !270이 더한 요청 DTO에 있다.

이름으로 못 잡는 것도 있다. 조회 계약 다섯 개가 `*Query`이고, 다른 모듈이 선언한 조회 계약 둘(`ClosedApplicationQuery`, `AffectedApplicationCountQuery`)을 이 모듈이 구현한다. 이들은 이름을 바꾼 뒤에야 P5가 검사한다.

## 할 일 — 파일 단위

경로의 `H`는 `backend/src/main/java/com/oinkoink/domain/housingapplication`, `T`는 `backend/src/test/java/com/oinkoink`다.

### 1. 조회 계약 이름 변경

| 지금 | 바꾼 뒤 | 위치 |
| --- | --- | --- |
| `ActiveApplicationNoticeQuery` | `ActiveApplicationNoticeQueryRepository` | `H/application` |
| `ApplicationCardQuery` | `ApplicationRecordQueryRepository` | `H/application` |
| `DocumentSubmissionQuery` | `DocumentSubmissionQueryRepository` | `H/application` |
| `MultipleApplicationReviewQuery` | `MultipleApplicationReviewQueryRepository` | `H/application` |
| `NoticeRecordCountQuery` | `NoticeRecordCountQueryRepository` | `H/application` |
| `JdbcActiveApplicationNoticeQuery` 등 위 다섯 개의 구현 | 각각 뒤에 `Repository`를 붙임. `JdbcApplicationCardQuery`는 `JdbcApplicationRecordQueryRepository` | `H/infrastructure` |
| `member`의 `AffectedApplicationCountQuery`와 `JdbcAffectedApplicationCountQuery` | 각각 뒤에 `Repository`를 붙임 | `member/application`, `H/infrastructure` |
| `judgment`의 `ClosedApplicationQuery`와 `JdbcClosedApplicationQuery` | 각각 뒤에 `Repository`를 붙임 | `judgment/application`, `H/infrastructure` |

- 마지막 두 줄의 계약은 다른 모듈이 선언하고 구현만 이 모듈에 있다. 구현 이름이 계약 이름을 따라가므로 이 MR에서 함께 바꾼다. (열린 질문 3)
- `ApplicationCardQuery`의 "Card"는 화면 컴포넌트를 부르는 말이다. 이 계약은 회원의 신청 기록 원자료를 읽고, 짝인 저장 계약이 `ApplicationRecordWriter`라서 신청 기록 기준으로 이름을 바꾼다. 어차피 `*QueryRepository`로 바꾸는 계약이라 지금 최종 이름을 정해 같은 파일(main 14개, 테스트 9개)을 두 번 고치지 않는다. 중첩 record와 메서드도 함께 바꾼다. `Record`는 `java.lang.Record`와 겹쳐 쓰지 않는다.

| 지금 | 바꾼 뒤 |
| --- | --- |
| 중첩 `Card` | `RecordSummary` |
| 중첩 `RecordedCard`(필드 `card()`) | `RecordDetail`(필드 `summary()`) |
| `findActiveCards` | `findActiveSummaries` |
| `findCards`, `findCard` | `findRecords`, `findRecord` |

- 이름만 바꾼다. SQL과 결과 필드는 그대로다. `notice`의 `NoticeListResponse.Card`는 다른 타입이라 건드리지 않는다.
- 계약을 쓰는 다른 모듈 main 파일 10개는 타입 이름과 import만 바꾼다: `preparation` 4(`CustomTaskService`, `DocumentCheckService`, `NextTaskService`, `PreparationScheduleService`), `notice` 2(`ApplicationNoticeSearchService`, `HomeScheduleService`), `member` 2(`AffectedApplicationCountQuery`, `ProfileChangePreviewService`), `judgment` 2(`ClosedApplicationQuery`, `MemberProfileSnapshotReader`).
- 변수·필드 이름은 바꾸지 않는다.
- 하지 않는 것: `ApplicationRecordWriter`, `ApplicationStatusWriter`(저장 계약), `ConfirmationPreferenceRepository`(저장용 클래스)는 조회 객체가 아니라서 대상이 아니다. `MultipleApplicationNoticeQuery`는 interface를 지운다(4절).

### 2. application 하위 패키지

- `H/application/dto/response/`(이미 있음): 루트의 `*Response` 6개를 옮긴다. `ApplicationCreatedResponse`, `HousingApplicationFormResponse`, `MultipleApplicationNoticeResponse`, `MyApplicationDetailResponse`, `MyApplicationListResponse`, 그리고 이름이 바뀌는 `HomeApplicationsResponse`(아래 4절).
- `H/application/exception/`(새 패키지, `package-info.java` 포함): 예외 5개를 옮긴다. `ApplicationClosedException`, `ApplicationNotClosedException`, `ApplicationNotFoundException`, `ApplicationOptionNotAvailableException`, `StatusNotInFlowException`. `domain`의 `InvalidApplicationRecordException`은 대상이 아니다.
- application 루트에 남는 것: 서비스, `ApplicationCardParts`, `MultipleApplicationNoticeAssembler`, 조회·저장 계약, `ApplicationAnswers`(저장한 답을 나르는 record), `ApplicationScope`.

### 3. 요청 DTO를 presentation으로

요청 DTO 5개를 `H/presentation/dto/`(이미 있음)로 옮기고, 서비스가 받는 방식을 아래처럼 바꾼다. 기준은 member MR과 같다. 중첩 타입이 없고 값이 네 개 이하이면 Controller가 꺼내 넘긴다.

| 요청 DTO | 서비스 메서드 | 바꾼 뒤 |
| --- | --- | --- |
| `LinkedApplicationRequest`(중첩 `Answers`, `FieldAnswer`) | `HousingApplicationRecordService.createLinked` | `LinkedApplicationServiceRequest` |
| `ManualApplicationRequest`(값 5개) | `createManual` | `ManualApplicationServiceRequest` |
| `ApplicationAnswersRequest`(중첩 `Answers` 하나) | `replaceAnswers` | `ApplicationAnswersServiceRequest` |
| `ManualNoticeRequest`(값 3개) | `replaceManualNotice` | `name`, `agency`, `url` |
| `StatusChangeRequest`(열거형 2개) | `HousingApplicationStatusService.changeStatus` | `StatusChangeServiceRequest` |

- 새 서비스 입력 4개는 `H/application/dto/request/`(새 패키지)에 둔다. 필드와 중첩 record는 요청 DTO와 같고 검증 애너테이션은 없다. 요청 DTO의 `toServiceRequest()`가 중첩 타입까지 옮겨 담는다. 변환에는 조건이나 예외가 없다.
- 서비스 본문은 바꾸지 않는다. 입력을 검사하고 예외를 던지는 순서도 그대로다. member에서 변환을 Controller로 옮겨 예외 순서가 바뀔 뻔한 일이 있어서 이번에는 변환을 복사만 하는 것으로 제한했다. `createLinked`, `createManual`, `replaceAnswers`는 Controller가 값을 옮기기만 하고 검사는 서비스에서 한다.
- `StatusChangeRequest`의 열거형 `TargetStatus`, `TerminationReasonInput`은 서비스가 `switch`에 쓴다. 열거형은 `StatusChangeServiceRequest` 안에 두고, 요청 DTO는 그 열거형을 필드 타입으로 쓴다. presentation이 application을 참조하는 방향이라 허용된다. 열거형이 OpenAPI에서 인라인 스키마로 나오므로 문서는 같아야 한다. 이 가정은 OpenAPI 전후 비교로 확인한다.
- `H/presentation/dto/`에 있는 `ConfirmationHideRequest`는 이미 규칙을 따른다. 건드리지 않는다.

### 4. 화면 이름 변경

`HomeApplicationsService`, `HomeApplicationsResponse`는 홈 화면 이름이다. 내용은 이렇다.

- `findApplications(memberId)`가 회원의 **진행 중 신청 기록 카드**를 모두 읽는다(`ApplicationCardQuery.findActiveCards`). 카드마다 신청자 유형·공급구분, 판정 요약(`assessment`), 중복신청 안내(`multipleApplicationNotice`)를 붙여 돌려준다.
- 같은 모듈의 `MyApplicationService`는 진행 중·종료 탭을 `ApplicationScope`로 나눠 더 많은 칸(다음 일정, 선정순위 등)을 돌려준다. 그래서 홈 쪽은 "진행 중 카드 목록"이 핵심이다.

새 이름은 `ActiveApplicationService`, `ActiveApplicationsResponse`다. 이 모듈이 "진행 중"을 이미 Active라고 부른다. `ApplicationScope.ACTIVE`는 공개 API 값(`scope=ACTIVE`)이라 바꿀 수 없고, `ActiveApplicationNoticeQueryRepository`와 `findActiveSummaries`도 같은 말을 쓴다. 그래서 말을 하나로 통일한다. Ongoing도 검토했으나 API 값과 말이 갈라져 쓰지 않는다. 서비스와 응답의 Javadoc에 "진행 중. `ApplicationScope.ACTIVE`"를 적는다.

- 응답 클래스 이름이 바뀌므로 OpenAPI 스키마 이름 두 개(`HomeApplicationsResponse`, `ApiResponseHomeApplicationsResponse`)가 바뀐다. 의도한 변경이다. 중첩 record `Item`, `Assessment`, `Rank`는 그대로다.
- `HomeApplicationsController`와 경로 `/api/me/home/applications`는 presentation이라 그대로 둔다.

#### `MultipleApplicationNoticeQuery` interface 삭제

- 이력: 홈 카드(-375, 11-04)가 interface만 먼저 만들었고 구현 `MultipleApplicationNoticeService`는 다음 날 -376에서 생겼다. 구현이 없는 동안 `ObjectProvider.getIfAvailable()`로 안내 없이 카드를 내려 주려는 임시 장치였다. 지금은 구현이 같은 패키지에 하나뿐이다.
- 바꾸는 것: `ActiveApplicationService`가 `MultipleApplicationNoticeService`를 직접 받는다. `ObjectProvider`와 interface 파일을 지우고, 서비스의 `findNotices`에서 `@Override`를 뺀다. 안내를 읽다 실패해도 카드를 유지하는 `try/catch`는 그대로 둔다.
- 테스트: `ObjectProvider`를 mock하던 `HomeApplicationsServiceTest` 3곳과 interface를 mock하던 `MultipleApplicationNoticeIntegrationTest`를 서비스 클래스 mock으로 바꾼다.

### 5. presentation 하위 패키지와 상태 코드

- `H/presentation/api/`(이미 있음): `*Api` 4개와 `*Examples` 3개 중 루트에 있는 9개를 옮긴다. `HousingApplicationFormApi`·`Examples`, `HousingApplicationRecordApi`·`Examples`, `HousingApplicationStatusApi`·`Examples`, `MultipleApplicationNoticeApi`, `NoticeMultipleApplicationApi`·`Examples`.
- `H/presentation/api/HomeApplicationsApi.java`, `MyApplicationApi.java`(새 파일): `HomeApplicationsController`, `MyApplicationController`의 매핑·`@Operation`·`@Parameter`·바인딩을 옮긴다. Controller는 `implements`와 `@Override`만 남긴다. 바인딩 이름은 명시한다(`@RequestParam("scope")` 등).
- `@ResponseStatus(HttpStatus.CREATED)`를 `HousingApplicationRecordApi`의 두 메서드(`createLinkedApplication`, `createManualApplication`)에서 지운다. 반환 타입을 `ResponseEntity<ApiResponse<ApplicationCreatedResponse>>`로 바꾸고 Controller가 `ResponseEntity.status(HttpStatus.CREATED).body(...)`를 돌려준다. 두 메서드는 이미 `@ApiResponse(responseCode = "201", useReturnTypeSchema = true)`를 갖고 있어 문서의 201은 유지될 것이다. 이 가정은 OpenAPI 전후 비교와 `OpenApiDocumentationTest`로 확인한다.
- presentation 루트에 남는 것: Controller 8개와 예외 핸들러 3개(`StatusConfirmationController` 포함).

### 6. 검사와 동결 목록

- `T/architecture/PackagePlacementRulesTest.java`: `APPLIED_MODULES`에 `"housingapplication"`을 추가한다.
- `backend/config/archunit/`의 동결 목록은 이름으로 클래스를 적는다. `./gradlew test --tests "*DependencyRulesTest" -PrefreezeArchRules`로 다시 적고, 줄 수가 그대로이며 차이가 이름·패키지 변경과 줄 번호뿐인지 확인한다.

### 7. 테스트

- 이름과 import를 바꾸는 테스트 15개: `HomeApplicationsServiceTest` → `ActiveApplicationServiceTest`, `JdbcAffectedApplicationCountQueryTest` → `JdbcAffectedApplicationCountQueryRepositoryTest`, `JdbcMultipleApplicationReviewQueryTest` → `JdbcMultipleApplicationReviewQueryRepositoryTest`, `housingapplication`의 나머지 9개, `notice` 1개, `preparation` 2개. `Card`·`findActiveCards`를 쓰는 테스트도 같은 이름 변경에 든다.
- 요청 DTO를 쓰는 테스트 3개: `HousingApplicationRecordRulesTest`, `StatusConfirmationIntegrationTest`, `preparation`의 `NextTaskIntegrationTest`. 서비스를 직접 부르는 26곳을 새 시그니처로 바꾼다. 단언은 고치지 않는다.
- 이 밖에 Controller 테스트의 서비스 스텁 인자는 컴파일 오류가 나는 곳만 고친다.
- `OpenApiDocumentationTest`는 스키마 이름을 문자열로 확인하는 단언이 있으면 새 이름으로 바꾼다.

### 8. 문서

지금 상태를 설명하는 문서만 고친다. 과거 계획서·결과 문서는 기록이라 고치지 않는다.

- `backend/src/main/java/com/oinkoink/domain/README.md`, `notice/README.md`, `judgment/README.md`: 바뀐 클래스 이름.
- `docs/result/backend/S15P31A303-436-housingapplication-package-rules.md`(새 파일): 결과 문서.

### 커밋 단위(예정)

1. `refactor`: 코드 전체(이름 변경, 하위 패키지, 요청 DTO와 서비스 입력, `*Api` 분리, 201 처리, 동결 목록). 세 변경이 같은 서비스·Controller 파일을 고쳐서 나누지 않는다.
2. `test`: 검사의 적용 모듈에 `housingapplication` 추가
3. `docs`: README의 이름 갱신
4. `docs`: 계획서와 결과 문서

## 검증 — 단계 → 확인 방법

- 전체 검사 → `./gradlew build` 성공. 테스트 애너테이션 수(768)와 테스트 파일 수(129)가 작업 전과 같다.
- 규칙 적용 → `./gradlew test --tests "*PackagePlacementRulesTest"` 통과(`APPLIED_MODULES`가 `preparation`, `notice`, `member`, `housingapplication`일 때).
- application이 요청 DTO를 모르는지 → `H/application`에서 `presentation` import와 `ServiceRequest`가 아닌 `*Request` 타입을 검색해 0건인지 확인한다.
- 이름으로 못 잡는 것 → `H/application`, `H/infrastructure`에서 `*Query.java`(저장 계약 제외) 검색 0건. presentation 밖에서 `Home` 검색 0건. `Card`는 `ApplicationCardParts`와 `notice`의 `NoticeCardResponse`·`NoticeListResponse.Card`만 남는다.
- 동결 목록 → `DependencyRulesTest` 통과. `backend/config/archunit/`의 diff가 줄 수 그대로이고 이름·패키지 변경과 줄 번호뿐이다.
- 공개 API → `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 작업 전후로 저장하고 키를 정렬해 비교한다. 차이는 스키마 이름 `HomeApplicationsResponse` → `ActiveApplicationsResponse`, `ApiResponseHomeApplicationsResponse` → `ApiResponseActiveApplicationsResponse`와 그 참조뿐이어야 한다. 두 이름을 바꿔 적용하면 차이 0건이다. 201 응답과 상태 변경 요청의 열거형이 그대로인지도 이 비교로 본다.
- 입력 검증과 JSON → Controller 테스트와 통합 테스트가 단언 수정 없이 통과한다.
- 옮긴 파일 → 옮기기 전 내용과 대조해 package·import·이름 말고 달라진 파일을 가려낸다.

## 하지 않을 것

- 규칙 문서와 ADR 수정.
- `judgment` 적용, 적용 모듈 목록 제거. 다음 MR에서 한다. 다만 `ClosedApplicationQuery`의 이름 변경(1절)은 이 MR에서 한다.
- `ApplicationRecordWriter`, `ApplicationStatusWriter`, `ConfirmationPreferenceRepository` 정리.
- `domain`의 `InvalidApplicationRecordException` 이동.
- `HomeScheduleService`, `HomeScheduleResponse`(S15P31A303-443).
- `ApplicationCardParts`(홈·목록·상세가 공유하는 조립 클래스)와 `notice`의 `NoticeCardResponse`(공개 OpenAPI 스키마)의 `Card` 이름. 후속으로 둔다.
- 요청 필드, 검증 규칙, 응답 필드, 서비스 로직, SQL 변경.

## 열린 질문

없음. 아래는 사용자와 정한 내용이다.

- 새 이름: `HomeApplicationsService`/`Response` → `ActiveApplicationService`/`ActiveApplicationsResponse`. Active로 통일한다(`scope=ACTIVE`가 공개 API 값이라 Ongoing을 쓰면 말이 갈라진다).
- `MultipleApplicationNoticeQuery`: interface를 지우고 서비스를 직접 받는다. 이유는 4절에 적었다.
- 다른 모듈의 조회 계약 두 개(`ClosedApplicationQuery`, `AffectedApplicationCountQuery`): 이 MR에서 계약과 구현을 함께 바꾼다.
- `Card`: 조회 계약 범위(`ApplicationCardQuery`와 그 중첩 record·메서드)는 이번에 신청 기록 기준으로 바꾼다. `ApplicationCardParts`, `NoticeCardResponse`는 후속으로 둔다.
