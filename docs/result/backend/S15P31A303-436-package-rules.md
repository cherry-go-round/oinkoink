# S15P31A303-436 — 패키지 배치·명칭 규칙 확정과 preparation 적용 (MR 1/5)

## 1. 머리말

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436)
- 브랜치: `refactor/S15P31A303-436-package-rules` (`origin/develop` cda1231에서 분리, 커밋 뒤 6fa8f9b 위로 rebase)
- 계획서: [docs/plan/backend/S15P31A303-436-package-rules.md](../../plan/backend/S15P31A303-436-package-rules.md)
- 한 줄 요약: `presentation`과 `application`의 하위 패키지·타입 이름 규칙을 문서, ADR 3건, ArchUnit 검사 10개로 만들고 `preparation` 모듈에 적용했다. 공개 API의 OpenAPI 문서와 JSON 응답은 그대로다.

## 2. 구조

`preparation` 모듈의 바뀐 배치다. 괄호 안에 새로 생기거나 옮긴 것을 적었다.

```text
preparation/
├── presentation/
│   ├── CustomTaskController, PreparationScheduleController, CustomTaskExceptionHandler
│   ├── api/   CustomTaskApi, PreparationScheduleApi            (새 파일)
│   └── dto/   TaskRequest, CompletionRequest                    (Controller 안에서 꺼냄)
├── application/
│   ├── CustomTaskService, PreparationScheduleService
│   ├── dto/response/   CustomTask, PreparationScheduleResponse  (application 루트에서 옮김)
│   └── exception/      CustomTaskNotFoundException              (application 루트에서 옮김)
├── domain/           (변경 없음)
└── infrastructure/   (import만 변경)
```

| 종류 | 파일 |
| --- | --- |
| 새 검사 | `backend/src/test/java/com/oinkoink/architecture/PackagePlacementRulesTest.java` |
| 새 ADR | `backend/docs/adr/0014-request-dto-in-presentation.md`, `0015-query-repository-with-jdbc.md`, `0016-response-dto-in-application.md` |
| 규칙 문서 | `backend/AGENTS.md`(하위 패키지 절 추가), `docs/conventions/backend/function-naming.md`(7절 추가) |
| 안내 문서 | `backend/README.md`, `backend/docs/adr/README.md`, `backend/src/main/java/com/oinkoink/domain/README.md` |
| 테스트 수정 | `OpenApiDocumentationTest`(201 단언), `preparation` 테스트 4개(import) |

`backend/config/archunit/`의 동결 목록은 바꾸지 않았다.

## 3. 코드

### 검사 규칙

`PackagePlacementRulesTest`의 규칙 10개다. P1과 P10은 모든 모듈에 적용하고, 나머지는 `APPLIED_MODULES` 목록의 모듈에만 적용한다. 이 MR에서는 목록이 `preparation` 하나다.

| 번호 | 규칙 | 테스트 |
| --- | --- | --- |
| P1 | OpenAPI 애너테이션은 `presentation`에서만 쓴다 | `OPEN_API_ANNOTATIONS_ARE_USED_ONLY_IN_PRESENTATION` |
| P2 | application의 `*Response`는 `application.dto.response`에 있다 | `applicationResponsesResideInDtoResponse` |
| P3 | application의 `*Exception`은 `application.exception`에 있다 | `applicationExceptionsResideInException` |
| P4 | application의 `*Request`는 `*ServiceRequest`이고 `application.dto.request`에 있다 | `applicationRequestsAreServiceRequestsInDtoRequest` |
| P5 | `*QueryRepository` interface는 application 루트에 있다. 구현 클래스는 `infrastructure`에 있고 조회 계약을 구현한다 | `queryContractsResideInApplicationRoot`, `queryRepositoriesImplementAQueryContractInInfrastructure` |
| P6 | presentation의 `*Request`는 `presentation.dto`에 있다 | `presentationRequestsResideInDto` |
| P7 | `*Api`, `*Examples`는 `presentation.api`에 있다 | `httpContractsAndExamplesResideInApi` |
| P8 | `presentation` 루트는 OpenAPI 애너테이션을 쓰지 않는다 | `presentationRootDoesNotUseOpenApiAnnotations` |
| P9 | `@ResponseStatus`를 쓰지 않는다 | `responseStatusAnnotationIsNotUsed` |
| P10 | `presentation`에 `*Response` 타입이 없다 | `PRESENTATION_HAS_NO_RESPONSE_TYPES` |

- 동결(`FreezingArchRule`)을 쓰지 않는다. 기존 위반은 모듈을 옮기는 MR에서 없앤다.
- 대상 타입이 없는 모듈에서도 통과하도록 `allowEmptyShould(true)`를 걸었다. `preparation`에는 P4·P5의 대상이 없다.
- P5의 구현 클래스는 다른 모듈의 조회 계약을 구현해도 통과한다. 앞 순서 모듈이 정의한 계약을 뒤 모듈이 구현하는 경우(S15P31A303-443)를 막지 않기 위해서다.
- P9는 `@ResponseStatus`에 대한 의존으로 검사한다. 클래스와 메서드 어디에 붙여도 한 규칙으로 잡힌다.

### preparation 적용

- **요청 DTO**: `CustomTaskController` 안의 `TaskRequest`, `CompletionRequest`를 `presentation/dto`의 파일로 꺼냈다. 이름을 유지해 OpenAPI 스키마 이름이 그대로다. `TaskRequest.toInput()`은 패키지가 달라져 `public`으로 바꿨다. 만드는 타입이 도메인 값 `CustomTaskInput`이라 이름은 그대로 두었다.
- **HTTP 계약**: 매핑·바인딩·검증 애너테이션을 `CustomTaskApi`, `PreparationScheduleApi`로 옮겼다. Controller는 `@Override`와 서비스 호출만 남는다. 클래스 단위 `@RequestMapping("/api/me/custom-tasks")`는 지우고 기존 `*Api`처럼 메서드마다 전체 경로를 적었다. 경로 변수와 요청 파라미터 이름도 README 기준대로 명시했다.
- **201 응답**: `createTask`의 `@ResponseStatus(CREATED)`를 지우고 `ResponseEntity.status(CREATED)`로 돌려준다. springdoc은 `@ResponseStatus`에서 201을 읽어 문서를 만들었으므로, 지우면 문서가 200으로 바뀐다. 그래서 `CustomTaskApi.createTask`에 201 응답을 명시했다. 다른 문서 애너테이션은 추가하지 않았다.
- **결과 DTO와 예외**: `CustomTask`, `PreparationScheduleResponse`를 `application/dto/response`로, `CustomTaskNotFoundException`을 `application/exception`으로 옮겼다. 새 패키지 네 곳에 `@NullMarked` `package-info.java`를 두었다.
- `PreparationScheduleController`의 날짜 해석 로직과 예외 핸들러는 그대로다.

### ADR로 쓰지 않은 두 결정의 이유

- **`@ResponseStatus` 금지**: 상태 코드를 정하는 방법을 `ResponseEntity` 하나로 맞췄다. 쓰는 곳은 두 곳뿐이었다(`preparation`의 `createTask`, `judgment`의 `NoticeVersionNotFoundException`). 예외 클래스에 붙이면 application이 HTTP 상태를 알게 된다.
- **`presentation/api` 분리**: 문서 애너테이션을 일부 API만 `*Api`로 분리하면 Controller마다 모양이 달라진다. 전부 분리하고 위치를 `presentation/api`로 맞췄다.

### 계획과 달라진 점

- **ADR 번호**: 계획서는 0013~0015였다. `origin/develop`에 `0013-multiple-application-wording-owner.md`가 먼저 생겨 0014~0016으로 바꿨다. 계획서도 고쳤다.
- **네이밍 문서의 문장 하나**: 조회 계약의 구현 이름에 `Jdbc`를 앞에 붙인다는 문장을 넣었다. 기존 구현 8개(`JdbcNoticeQuery` 등)의 이름을 그대로 적은 것이고 계획서에는 없던 문장이다.
- **README의 예시**: 계획서대로 `<대상>Api`의 위치를 `presentation/api`로 고쳤다. 참고 예시는 문서 애너테이션이 많은 `NoticeAssessmentApi`를 유지하고, 아직 옮기지 않았다는 설명을 덧붙였다.

### 가독성 검토

- `CustomTaskController`는 88줄에서 61줄이 됐다. 애너테이션과 중첩 record가 빠져 메서드마다 서비스 호출 한 줄만 남는다.
- `CustomTaskApi`의 파라미터는 [가독성 문서](../../conventions/backend/readability.md)의 기준대로 애너테이션이 여러 개면 줄을 나눴다. Swagger의 `@ApiResponse`는 공통 응답 `ApiResponse<T>`와 이름이 겹쳐 전체 이름으로 적었다.
- `TaskRequest`는 필드별 한 줄로 바꾸고, `dueTime`·`applicationId`의 의미를 Javadoc에 적었다.
- 남은 한계: HTTP 계약을 보려면 `*Api`를, 실행을 보려면 Controller를 열어야 해서 따라갈 파일이 하나 늘었다. `PreparationScheduleController`의 날짜 해석 로직은 이번 범위가 아니라 정리하지 않았다.

## 4. 검증 결과

첫 행만 rebase 뒤(`origin/develop` 6fa8f9b 위)에 실행했다. 나머지는 rebase 전 `origin/develop` cda1231 위의 작업 트리에서 실행했고 rebase 뒤에 다시 하지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| rebase 뒤 `./gradlew build` | 성공(4분 14초). 테스트 106개 묶음 1,074건 중 실패·오류·건너뜀 0건. Checkstyle `main`·`test` 위반 0건. `PackagePlacementRulesTest` 11건, `DependencyRulesTest` 5건, `OpenApiDocumentationTest` 3건, `preparation` 테스트 17건이 여기에 들어 있다 |
| rebase 전 `./gradlew build` | 성공(4분 8초). 테스트 103개 묶음 1,056건 중 실패·오류·건너뜀 0건. Checkstyle `main`·`test` 위반 0건 |
| `./gradlew test --tests "*PackagePlacementRulesTest"` | 11건 통과(`APPLIED_MODULES`가 `preparation`일 때) |
| `APPLIED_MODULES`를 나머지 네 모듈로 하나씩 바꿔 같은 명령 실행 | 네 모듈 모두 실패. 건수는 아래 표. 실행 뒤 목록을 `preparation`으로 되돌리고 파일이 원본과 같은지 `diff`로 확인했다 |
| 기존 코드로 걸리지 않는 P1·P5·P10을 임시 클래스 4개로 확인 | 4건 모두 실패(P1, P5의 두 규칙, P10). 임시 클래스는 삭제했다 |
| `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 변경 전후로 저장하고 키를 정렬해 비교 | 차이 0건. 두 파일 모두 102,942바이트이고 바이트 차이는 키 순서뿐이다 |
| `OpenApiDocumentationTest` | 3건 통과. `POST /api/me/custom-tasks`의 응답이 201 하나이고 스키마가 `ApiResponseCustomTask`인지 단언을 추가했다 |
| `CustomTaskControllerTest`, `PreparationScheduleControllerTest`, `PreparationScheduleIntegrationTest`, `CustomTaskServiceTest`, `PreparationScheduleTest` | 17건 통과. 단언은 고치지 않고 import만 바꿨다 |
| `git status`로 `backend/config/archunit/` 확인 | 변경 없음 |
| 추가한 링크의 대상 파일과 제목 앵커 확인 | 8개 파일과 앵커 2개가 모두 있다 |

옮기지 않은 모듈에서 규칙이 잡은 위반 건수다. P8은 클래스 수가 아니라 애너테이션 참조 수다.

| 모듈 | P2 | P3 | P4 | P6 | P7 | P8 | P9 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `member` | 0 | 12 | 9 | 0 | 4 | 227 | 0 |
| `notice` | 17 | 6 | 0 | 3 | 8 | 300 | 0 |
| `judgment` | 0 | 10 | 0 | 2 | 5 | 391 | 1 |
| `housingapplication` | 5 | 1 | 0 | 0 | 4 | 140 | 0 |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: **반영했다.** 커밋 네 개를 만든 뒤 `origin/develop` 6fa8f9b(분리 지점보다 74커밋 뒤) 위로 rebase했다. 충돌은 `backend/docs/adr/README.md` 한 곳이었다. develop이 추가한 0013 행과 이 작업의 0014~0016 행이 같은 자리에 들어가서 생겼고, 네 행을 모두 남겼다. `backend/README.md`, `backend/src/main/java/com/oinkoink/domain/README.md`, `OpenApiDocumentationTest`는 자동으로 합쳐졌다. develop은 `preparation`, `architecture` 테스트, `backend/config/archunit/`을 바꾸지 않았다. develop에 들어온 `housingapplication`의 새 파일 5개(`MultipleApplicationNotice*`)를 포함해 모든 모듈에 적용하는 P1·P10이 rebase 뒤 빌드에서 통과했다.
- rebase 뒤에 다시 하지 않은 확인: 모듈별 위반 건수, 임시 클래스 확인, `/v3/api-docs` 전후 비교. develop이 `preparation`을 바꾸지 않았고 이 작업이 `preparation` 밖의 API를 건드리지 않아 다시 하지 않았다. develop에 다른 모듈 코드가 들어왔으므로 아래 표의 건수는 지금과 다를 수 있다.

## 5. 남은 것·위험

- 미충족 완료 기준: 이 MR의 기준은 모두 충족했다. 티켓 전체로는 네 모듈(`notice`, `housingapplication`, `judgment`, `member`) 적용, 화면 이름 변경, MR 다섯 개 머지가 남아 있다.
- 남은 작업·위험:
  - 이름의 접미사로 검사하므로 접미사가 없는 타입은 걸리지 않는다. `CustomTask`는 결과 DTO지만 P2가 검사하지 않는다. application 루트에 둘 수 있는 타입의 종류도 검사하지 못한다.
  - "값이 적으면 Controller가 꺼내 넘긴다"의 기준과 화면 이름 규칙은 문서 규칙으로만 있다.
  - 모듈별 규칙을 반복문으로 검사하므로 한 모듈에서 실패하면 뒤 모듈의 위반은 같은 실행에서 보이지 않는다. 테스트는 어느 경우에도 실패한다.
  - `ResponseEntity`로 200이 아닌 상태를 돌려주는 API는 `*Api`에 응답 코드를 적지 않으면 OpenAPI 문서가 200으로 나온다. 이후 MR에서 같은 처리가 필요하다.
  - 아직 옮기지 않은 모듈은 새 규칙을 어긴 상태다. `backend/AGENTS.md`에 새 코드는 표를 따른다고 적었지만 테스트는 적용 모듈만 검사한다.
  - Jira 436 본문의 "확정한 규칙"에는 응답 타입 규칙(`presentation`에 응답 타입을 두지 않는다)이 없다. 본문에 한 줄을 더해야 한다.
  - 436의 담당자가 비어 있다.
- 전달 상태: 커밋하지 않았다. push와 MR도 하지 않았다. 커밋 계획을 확인받은 뒤 진행한다.
