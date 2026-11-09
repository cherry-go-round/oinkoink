# S15P31A303-436 — housingapplication 모듈에 패키지 배치·명칭 규칙 적용 (MR 4/5)

## 1. 머리말

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436)
- 브랜치: `refactor/S15P31A303-436-housingapplication-package-rules` (`origin/develop` 6c0aa0ab에서 분리)
- 계획서: [docs/plan/backend/S15P31A303-436-housingapplication-package-rules.md](../../plan/backend/S15P31A303-436-housingapplication-package-rules.md)
- 한 줄 요약: `housingapplication` 모듈의 조회 계약 이름, 요청 DTO 위치와 서비스 입력, application·presentation 하위 패키지, 201 응답 지정 방식을 규칙에 맞추고 검사의 적용 모듈에 넣었다. JSON 응답은 그대로이고 OpenAPI는 응답 클래스 이름을 바꾼 스키마 이름 두 개만 달라졌다.

## 2. 구조

`housingapplication` 모듈의 바뀐 배치다. 괄호 안에 옮기거나 새로 만든 것을 적었다.

```text
housingapplication/
├── presentation/
│   ├── Controller 8개, 예외 핸들러 3개
│   ├── api/   *Api 5개, *Examples 4개                                                  (presentation 루트에서 옮김)
│   │          HomeApplicationsApi, MyApplicationApi                                    (새 파일)
│   └── dto/   LinkedApplicationRequest, ManualApplicationRequest, ApplicationAnswersRequest,
│              ManualNoticeRequest, StatusChangeRequest                                    (application에서 옮김)
├── application/
│   ├── 서비스, 조립 클래스, 저장 계약 2개
│   ├── ApplicationRecordQueryRepository                      (ApplicationCardQuery에서 이름 변경)
│   ├── ActiveApplicationNoticeQueryRepository, DocumentSubmissionQueryRepository,
│   │   MultipleApplicationReviewQueryRepository, NoticeRecordCountQueryRepository   (이름 변경)
│   ├── ActiveApplicationService                              (HomeApplicationsService에서 이름 변경)
│   ├── dto/request/    LinkedApplicationServiceRequest, ManualApplicationServiceRequest,
│   │                   ApplicationAnswersServiceRequest, StatusChangeServiceRequest        (새 파일)
│   ├── dto/response/   응답 6개                              (application 루트에서 옮김)
│   └── exception/      예외 5개                              (application 루트에서 옮김)
├── domain/             (변경 없음)
└── infrastructure/     Jdbc* 구현 7개가 계약 이름을 따라 Repository를 붙임
```

| 종류 | 수 |
| --- | --- |
| 옮기거나 이름을 바꾼 파일(main 40, test 3) | 43 |
| 지운 파일(`MultipleApplicationNoticeQuery`) | 1 |
| 새 파일(서비스 입력 4, `*Api` 2, `package-info.java` 2) | 8 |
| 고친 `housingapplication` main 파일 | 23 |
| 이름·import만 바뀐 다른 모듈 main 파일(`preparation` 7, `notice` 2, `judgment` 1, `member` 1) | 11 |
| 고친 테스트 파일(`housingapplication` 18, `preparation` 6, `notice` 1, 검사 1) | 26 |
| 문서(도메인 README, `notice`·`judgment` README) | 3 |
| 동결 목록(`backend/config/archunit/`) | 1 |

## 3. 코드

### 조회 계약

| 전 | 후 |
| --- | --- |
| `ActiveApplicationNoticeQuery`, `DocumentSubmissionQuery`, `MultipleApplicationReviewQuery`, `NoticeRecordCountQuery` | 각각 뒤에 `Repository`를 붙임 |
| `ApplicationCardQuery` / `JdbcApplicationCardQuery` | `ApplicationRecordQueryRepository` / `JdbcApplicationRecordQueryRepository` |
| `member`의 `AffectedApplicationCountQuery`, `judgment`의 `ClosedApplicationQuery`와 이 모듈의 구현 `Jdbc*` | 각각 뒤에 `Repository`를 붙임 |

- `ApplicationCardQuery`의 "Card"는 화면 컴포넌트를 부르는 말이라 신청 기록 기준으로 바꿨다. 이 계약은 회원의 신청 기록 원자료를 읽고, 짝인 저장 계약이 `ApplicationRecordWriter`다. 중첩 record와 메서드도 함께 바꿨다. `Record`는 `java.lang.Record`와 겹쳐 쓰지 않았다.

| 전 | 후 |
| --- | --- |
| 중첩 `Card` | `RecordSummary` |
| 중첩 `RecordedCard`(필드 `card()`) | `RecordDetail`(필드 `summary()`) |
| `findActiveCards` | `findActiveSummaries` |
| `findCards`, `findCard` | `findRecords`, `findRecord` |

- SQL, 결과 필드는 그대로다. `notice`의 `NoticeListResponse.Card`와 `NoticeListService.findCard`는 다른 타입·메서드라 건드리지 않았다.
- 같은 이름의 말을 정리하지 않은 곳: `ApplicationCardParts`(홈·목록·상세가 공유하는 조립 클래스)와 `notice`의 `NoticeCardResponse`(공개 OpenAPI 스키마)는 후속으로 둔다.

### application

- 응답 6개(`ApplicationCreatedResponse`, `HousingApplicationFormResponse`, `MultipleApplicationNoticeResponse`, `MyApplicationDetailResponse`, `MyApplicationListResponse`, `ActiveApplicationsResponse`)를 `dto/response`로, 예외 5개를 `exception`으로 옮겼다. 본문은 그대로다.
- `HomeApplicationsService` / `HomeApplicationsResponse` → `ActiveApplicationService` / `ActiveApplicationsResponse`. 이 모듈이 "진행 중"을 `ApplicationScope.ACTIVE`(공개 API 값 `scope=ACTIVE`)로 이미 부르므로 Active로 통일했다. Ongoing도 검토했으나 API 값과 말이 갈라져 쓰지 않았다. 서비스와 응답 Javadoc에 "진행 중(`ApplicationScope.ACTIVE`)"을 적었다.
- `MultipleApplicationNoticeQuery` interface를 지웠다. 홈 카드(-375)가 구현이 없는 동안 `ObjectProvider.getIfAvailable()`로 안내 없이 카드를 내려 주려고 먼저 만든 것이고, 구현 `MultipleApplicationNoticeService`는 다음 날 -376에서 생겼다. 지금은 구현이 같은 패키지에 하나뿐이라 `ActiveApplicationService`가 서비스를 직접 받는다. 안내를 읽다 실패해도 카드를 유지하는 `try/catch`는 그대로 뒀다.
- `HousingApplicationFormResponse.Field.hidden()`을 `public`으로 바꿨다. 응답이 `application` 루트에서 `dto/response`로 옮겨져 서비스와 패키지가 달라졌기 때문이다.

### 요청 DTO와 서비스 입력

요청 DTO 5개를 `presentation/dto`로 옮겼다. 서비스는 아래처럼 받는다.

| 요청 DTO | 서비스 메서드 | 받는 것 |
| --- | --- | --- |
| `LinkedApplicationRequest`(중첩 `Answers`, `FieldAnswer`) | `HousingApplicationRecordService.createLinked` | `LinkedApplicationServiceRequest` |
| `ManualApplicationRequest`(값 5개) | `createManual` | `ManualApplicationServiceRequest` |
| `ApplicationAnswersRequest` | `replaceAnswers` | `ApplicationAnswersServiceRequest` |
| `ManualNoticeRequest`(값 3개) | `replaceManualNotice` | `name`, `agency`, `url` |
| `StatusChangeRequest` | `HousingApplicationStatusService.changeStatus` | `StatusChangeServiceRequest` |

- 서비스 입력 4개는 요청 DTO와 필드가 같고 검증 애너테이션이 없다. 요청 DTO의 `toServiceRequest()`가 중첩 타입까지 옮겨 담는다. 변환에는 조건이나 예외가 없다.
- 서비스 본문과 검사·예외 순서는 그대로다. `replaceManualNotice`는 값 세 개를 받도록 시그니처만 바꿨고, 기록 조회 뒤에 `toManualNotice`가 검사하는 순서가 같다.
- 상태 변경의 열거형 `TargetStatus`, `TerminationReasonInput`은 서비스가 쓰므로 `StatusChangeServiceRequest` 안에 두고, 요청 DTO는 그 열거형을 필드 타입으로 쓴다. 복제하거나 이름으로 옮겨 매핑하지 않는다. 열거형은 OpenAPI에서 인라인 스키마라 문서는 바뀌지 않았다(아래 비교로 확인).

### presentation과 상태 코드

- `*Api` 5개와 `*Examples` 4개, 모두 9개를 `api`로 옮겼다. `HomeApplicationsApi`, `MyApplicationApi`를 새로 만들어 `HomeApplicationsController`, `MyApplicationController`의 매핑·`@Operation`·`@Parameter`·바인딩을 옮겼다. 바인딩 이름은 명시했다(`@RequestParam(name = "scope", ...)`). Controller에는 `implements`와 `@Override`만 남았다.
- `*Api`의 주석에 있던 `{@link …Controller}` 5곳을 `{@code …Controller}`로 바꿨다. 링크를 유지하려면 `api` 패키지가 Controller를 import해야 한다.
- `@ResponseStatus(CREATED)` 2곳(`createLinkedApplication`, `createManualApplication`)을 지우고 반환 타입을 `ResponseEntity<ApiResponse<ApplicationCreatedResponse>>`로 바꿨다. 두 메서드는 이미 `@ApiResponses`에 201을 명시하고 있어 문서의 201이 유지됐다.

### 계획과 달라진 점

- 다른 모듈 main 파일: 계획서는 계약 이름 변경 2개(`judgment`, `member`)를 포함해 10개로 셌다. 실제로는 13개다. `preparation`의 예외 핸들러 3개(`CustomTaskExceptionHandler`, `DocumentCheckExceptionHandler`, `NextTaskExceptionHandler`)가 옮겨진 예외의 import를 바꿔야 했다.
- 새 이름 `ActiveApplicationService`/`ActiveApplicationsResponse`: 계획서 초안은 `ActiveApplicationCardService` 등을 제안했으나, "Card"가 화면에 묶인 말이라 논의 끝에 위 이름으로 정했다.
- `MultipleApplicationNoticeQuery`: 계획서 초안은 이름을 그대로 둔다고 했다가, 이력을 확인하고 interface를 지우기로 바꿨다.
- 테스트 수정: 계획서는 서비스를 직접 부르는 26곳을 새 시그니처로 바꾼다고 했다. 실제로는 테스트가 요청 DTO를 직접 만들던 곳(`HousingApplicationRecordRulesTest`, `StatusConfirmationIntegrationTest`, `NextTaskIntegrationTest`)이 서비스 입력 타입을 쓰도록 바꾸는 것으로 끝났다. `ActiveApplicationServiceTest`와 `MultipleApplicationNoticeIntegrationTest`는 `ObjectProvider` mock을 서비스 mock으로 바꿨다. 단언 값은 고치지 않았다.
- `PackagePlacementRulesTest`의 `APPLIED_MODULES` 줄이 121자가 되어 두 줄로 나눴다.

### 가독성 검토

- 서비스와 계약의 이름이 길어져 120자를 넘긴 줄 3곳을 줄바꿈했다.
- 남은 한계: `ApplicationRecordQueryRepository`를 쓰는 서비스들의 필드 이름이 아직 `cards`다. 다른 모듈에서도 변수 이름은 바꾸지 않는 원칙이라 그대로 뒀다. `ApplicationCardParts`가 `RecordSummary`를 받는 모양이 된 것도 같은 이유로 후속에서 정리한다.

## 4. 검증 결과

모두 6c0aa0ab 위의 작업 트리에서 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` | 성공(3분 9초). 테스트 126개 묶음 1,201건 중 실패·오류·건너뜀 0건. Checkstyle `main`·`test` 위반 0건. 첫 실행은 `PackagePlacementRulesTest`의 121자 줄로 `checkstyleTest`가 실패해 고친 뒤 다시 실행한 결과다 |
| `PackagePlacementRulesTest`(`APPLIED_MODULES`가 `preparation`, `notice`, `member`, `housingapplication`) | 11건 통과. 옮기기 전에는 P2 6건, P3 5건, P4 10건, P7 9건, P8 362건, P9 2건으로 실패했다 |
| `DependencyRulesTest` | 5건 통과. `-PrefreezeArchRules`로 동결 목록을 다시 적은 뒤의 결과다 |
| 동결 목록을 옮기기 전과 대조 | 79줄 그대로, 6줄 변경. 옮기기 전 목록에 `NoticeRecordCountQuery`, `ActiveApplicationNoticeQuery`의 이름 변경을 적용하고 줄 번호를 지워 비교하니 차이 0건이다 |
| `housingapplication` 테스트 29개 묶음 | 567건 통과 |
| 테스트 애너테이션·파일 수를 작업 전후로 세어 비교 | 768개, 129개로 같다 |
| `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 작업 전후로 저장하고 키를 정렬해 비교 | 경로 59개, 스키마 193개로 같다. 차이는 스키마 이름 `HomeApplicationsResponse` → `ActiveApplicationsResponse`, `ApiResponseHomeApplicationsResponse` → `ApiResponseActiveApplicationsResponse`와 그 참조 1곳뿐이다. 두 이름을 바꿔 적용하면 차이 0건이다. 201 응답과 상태 변경의 열거형은 그대로다 |
| 옮기거나 이름을 바꾼 파일 43개를 옮기기 전 내용과 대조(package·import 줄을 빼고 이름 변경을 적용해 공백 무시 비교) | 29개는 같다. 14개는 의도한 변경이다: 요청 DTO 4개(`toServiceRequest`, `StatusChangeRequest`는 열거형 이동), `ApplicationRecordQueryRepository`(필드 `summary`, 주석), `ActiveApplicationService`·`ActiveApplicationsResponse`(interface 삭제, 주석), `HousingApplicationFormResponse`(`public`), `*Api` 5개(주석 링크, 등록 Api는 201 처리), `ActiveApplicationServiceTest`(mock) |
| `housingapplication`의 application에서 `presentation` import와 `ServiceRequest`가 아닌 `*Request` 검색 | 0건 |
| `application`·`infrastructure`에서 `*Query.java` 검색 | 0건 |
| `housingapplication`의 presentation 밖에서 `Home…` 이름 검색 | 0건 |
| `@ResponseStatus` 검색 | `judgment`의 `NoticeVersionNotFoundException`과 `judgment` README만 남았다(다음 MR 대상) |
| 풀리지 않는 주석 링크, 쓰지 않는 import, 120자를 넘는 줄 검색 | 0건 |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: **아직 반영하지 않았다.** `origin/develop`은 6c0aa0ab 그대로이고 이 브랜치와 차이가 없다. 미커밋 변경이 있어 rebase하지 않았다. 커밋 뒤에 다시 확인하고, develop이 움직였으면 rebase한 뒤 `backend/` 내용이 달라졌을 때 빌드를 다시 실행한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 이 MR의 기준은 모두 충족했다. 티켓 전체로는 `judgment` 적용, 적용 모듈 목록 제거, MR 하나가 남아 있다.
- 남은 작업·위험:
  - 열려 있는 !315(S15P31A303-517, 내 정보 프로필)는 `member` 파일만 고치고 이번 변경과 겹치는 파일이 없다. 다만 이 MR이 머지되기 전에 `housingapplication`·`preparation`의 조회 계약 이름을 쓰는 새 브랜치는 rebase할 때 import 충돌이 난다.
  - `*Query`·`*Reader` 이름을 막는 검사는 없다. 새로 그런 이름이 들어와도 테스트가 잡지 못한다.
  - `Card` 이름은 `ApplicationCardParts`, `notice`의 `NoticeCardResponse`·`NoticeListResponse.Card`에 남아 있다. 후속으로 둔다.
  - 과거 계획서·결과 문서에는 옛 이름이 그대로 있다. 기록이라 고치지 않았다.
- 전달 상태: 커밋하지 않았다. 커밋·push·MR 모두 승인이 필요하다.
