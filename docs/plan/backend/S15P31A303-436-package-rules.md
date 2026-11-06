# S15P31A303-436 — 패키지 배치·명칭 규칙 확정과 preparation 적용 (MR 1/5)

## 티켓·완료 기준

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436), 현재 진행 중. 상위 에픽은 S15P31A303-424. 담당자는 비어 있다.
- 브랜치: `refactor/S15P31A303-436-package-rules` (`origin/develop` cda1231에서 분리).
- 작업 크기: 큼. 모든 모듈에 적용되는 배치 규칙과 검사를 추가한다.
- 이 계획서의 범위: 티켓의 MR 다섯 개 중 첫 번째다. 규칙을 문서와 테스트로 만들고, 가장 작은 `preparation` 모듈에 적용한다. `notice`, `housingapplication`, `judgment`, `member`는 MR마다 계획서를 따로 쓴다.
- 이 MR에서 채우는 완료 기준(티켓):
  - [ ] `backend/AGENTS.md` "패키지 배치" 표와 인터페이스 문구, `docs/conventions/backend/function-naming.md`의 명칭·화면 이름 규칙 반영
  - [ ] 결정 근거와 버린 대안을 ADR로 기록
  - [ ] ArchUnit에 배치·명칭·`@ResponseStatus` 규칙 추가. 이 MR에서는 `preparation`에만 적용한다
  - [ ] ArchUnit 동결 목록에 새 항목 없음
  - [ ] 전체 테스트 통과, OpenAPI·JSON 변화 없음
- 이 MR에서 채우지 않는 기준: 다섯 모듈 전체 적용, 화면 이름 변경, MR 다섯 개 머지.

## 왜 필요한가

모듈마다 응답 DTO·요청 DTO·예외·조회 객체의 위치와 이름이 다르다. 규칙이 문서에 없어서 새 코드도 제각각으로 들어온다.

규칙을 정한 뒤에는 기존 코드에 적용해 실제로 지켜지는지 확인해야 한다. 그래서 규칙 문서와 검사를 만드는 MR에서 모듈 하나를 함께 옮긴다. `preparation`은 application 파일 6개, Controller 2개로 가장 작고, 이번 규칙의 대부분이 걸린다.

## 확정한 규칙

티켓 본문의 규칙과 같다. 논의에서 정한 내용이며 근거는 ADR에 적는다.

| 위치 | 두는 것 |
| --- | --- |
| `presentation/` | Controller, 예외 핸들러 |
| `presentation/api/` | `*Api`(HTTP 계약과 OpenAPI 문서), `*Examples` |
| `presentation/dto/` | 요청 DTO(`*Request`) |
| `application/` | 서비스, 조립 클래스, 조회 계약(`*QueryRepository` interface). 조회 구현은 `infrastructure/`에 둔다 |
| `application/dto/request/` | 서비스 입력(`*ServiceRequest`) |
| `application/dto/response/` | 사용 사례 결과 DTO(`*Response`) |
| `application/exception/` | 업무 예외 |

- 요청 DTO는 서비스에 넘기지 않는다. 값이 적으면 Controller가 꺼내 넘기고, 많으면 요청 DTO의 `toServiceRequest()`가 `*ServiceRequest`를 만들어 넘긴다. 중첩 타입도 함께 바꾼다.
- application의 `*Request`는 모두 `*ServiceRequest`다. HTTP 요청 DTO와 이름으로 구분한다.
- `presentation`에 응답 타입을 두지 않는다. 서비스가 돌려준 `*Response`가 응답 본문이고, Controller는 `ApiResponse`로 감싸기만 한다. 그래서 `application/dto/response`에는 Jackson 애너테이션(`@JsonFormat`, `@JsonInclude`)을 허용한다. OpenAPI 애너테이션은 허용하지 않는다.
- Controller에 OpenAPI 애너테이션을 직접 달지 않는다. `presentation/dto`의 요청 DTO 필드에는 `@Schema`를 허용한다.
- `@ResponseStatus`를 쓰지 않는다. 200이 아닌 응답은 `ResponseEntity`로 지정한다.
- DB를 읽기만 하는 조회 객체는 `*QueryRepository`로 부르고 interface로 제공한다. 저장용 Repository는 대상이 아니다.
- `*QueryService`는 한 업무의 조회와 변경 서비스를 나눌 때 조회 쪽에만 붙인다.
- `presentation` 밖에서는 화면 이름(Home 등)을 쓰지 않는다.

## 검사할 규칙 (ArchUnit)

새 테스트 클래스 `PackagePlacementRulesTest`에 둔다. 기존 `DependencyRulesTest`는 고치지 않는다.

| 번호 | 규칙 | 적용 범위 |
| --- | --- | --- |
| P1 | `io.swagger`는 `presentation`과 `global`에서만 참조한다 | 전체 모듈(지금도 위반 0건) |
| P2 | application의 `*Response`는 `application.dto.response`에 있다 | 적용 모듈 |
| P3 | application의 `*Exception`은 `application.exception`에 있다 | 적용 모듈 |
| P4 | application의 `*Request`는 모두 `*ServiceRequest`이고 `application.dto.request`에 있다 | 적용 모듈 |
| P5 | `*QueryRepository` interface는 `application` 루트에 있고, infrastructure의 `*QueryRepository` 클래스는 그 interface를 구현한다 | 적용 모듈 |
| P6 | presentation의 `*Request`는 `presentation.dto`에 있다. Controller 안에 선언하지 않는다 | 적용 모듈 |
| P7 | presentation의 `*Api`·`*Examples`는 `presentation.api`에 있다 | 적용 모듈 |
| P8 | `presentation` 루트의 클래스는 `io.swagger`를 참조하지 않는다 | 적용 모듈 |
| P9 | `@ResponseStatus`를 클래스와 메서드에 쓰지 않는다 | 적용 모듈 |
| P10 | `presentation`에 `*Response` 타입을 두지 않는다 | 전체 모듈(지금도 위반 0건) |

- 적용 모듈은 테스트의 목록 상수로 둔다. 이 MR에서는 `preparation` 하나다. 이후 MR이 모듈을 하나씩 추가하고, 마지막 MR에서 목록을 없애 전체에 적용한다.
- 동결(`FreezingArchRule`)은 쓰지 않는다. `config/archunit/`에는 손대지 않는다.
- 해당 타입이 없는 모듈에서도 실패하지 않도록 `allowEmptyShould(true)`를 건다. `preparation`에는 P4·P5에 해당하는 타입이 없다.
- 이름으로 검사하므로 접미사가 없는 타입은 걸리지 않는다. 예를 들어 `CustomTask`는 결과 DTO지만 P2가 검사하지 않는다. application 루트에 둘 수 있는 타입(서비스, 조립 클래스, 조회 계약)도 테스트로 검사하지 못해 문서 규칙으로만 둔다.

## 할 일 — 파일 단위

### 규칙 문서

- `backend/AGENTS.md`
  - "패키지 배치"의 계층 표 아래에 위 하위 패키지 표와 규칙 목록을 추가한다. 새 테스트와 ADR을 링크한다.
  - 아직 옮기지 않은 모듈이 있으므로 한 줄을 덧붙인다. "아직 옮기지 않은 모듈에서도 새 코드는 이 표를 따른다. 테스트는 적용 모듈 목록에 든 모듈만 검사하며, 목록은 S15P31A303-436이 끝나면 없앤다."
  - "의존과 계약"의 "계층을 채우기 위한 모델·인터페이스를 만들지 않는다" 뒤에 "조회 계약(`*QueryRepository`)의 interface는 예외다."를 붙인다.
- `docs/conventions/backend/function-naming.md`
  - "참고 및 적용 기준" 앞에 "7. 타입 이름과 화면 이름" 절을 추가한다.
  - 접미사의 뜻을 표로 적는다. `*Request`, `*ServiceRequest`, `*Response`, `*QueryRepository`, `*Repository`, `*QueryService`, `*Api`, `*Examples`.
  - `presentation` 밖의 타입·메서드 이름에 화면 이름을 쓰지 않고 하는 일로 이름 짓는다는 규칙을 적는다.
- `backend/README.md`
  - "활성화와 문서 작성 기준"의 `<대상>Api`·`<대상>Examples` 위치를 `presentation/api`로 고친다. "문서 애너테이션이 요청 처리 코드를 가리는 API는 분리한다"를 "Controller에는 문서 애너테이션을 달지 않는다"로 고친다.
  - "테스트" 표에 `PackagePlacementRulesTest` 한 줄을 추가한다.
- `backend/src/main/java/com/oinkoink/domain/README.md`
  - "현재 판정 모듈의 결과 DTO는 `application/dto/response`" 문장을 모든 모듈의 규칙으로 고치고 AGENTS를 링크한다.

### ADR

`backend/docs/adr/README.md`는 결정 하나에 ADR 하나를 쓰라고 한다. 대안을 비교한 결정 세 건을 기록하고 목록을 갱신한다. 상태는 `Accepted`로 적는다. 논의에서 확인받은 결정이기 때문이다. 번호는 처음에 0013~0015로 잡았으나 `origin/develop`에 ADR 0013이 먼저 생겨 0014~0016으로 바꿨다.

- `backend/docs/adr/0014-request-dto-in-presentation.md`: 요청 DTO는 `presentation`에 두고 서비스는 값이나 `*ServiceRequest`를 받는다. 버린 대안은 요청 DTO를 application에 두는 방식, application이 `presentation/dto`만 참조하도록 허용하는 방식, 쓰는 계층에 따라 위치를 정하는 방식이다. 서비스 입력 이름으로 검토한 `*Input`, `*Command`, `*Condition`도 함께 적는다.
- `backend/docs/adr/0015-query-repository-with-jdbc.md`: DB 읽기 전용 조회는 `JdbcClient` 기반 `*QueryRepository`로 두고 interface로 제공한다. 버린 대안은 JPA `@Query` 전환, QueryDSL 도입, 다른 모듈이 쓸 때만 interface를 두는 방식이다.
- `backend/docs/adr/0016-response-dto-in-application.md`: 응답 타입은 application의 `*Response` 하나만 두고 `presentation`에는 두지 않는다. 버린 대안은 `presentation`에 응답 타입을 따로 두고 Controller가 변환하는 방식, 필요한 API에만 따로 두는 방식이다. 감수하는 점(JSON 필드 이름이 application 타입에 묶인다, 응답 필드에 `@Schema`를 달 수 없다, 응답 타입 3개를 다른 모듈이 쓴다)과 재검토 조건을 적는다. 이 결정은 지금까지 기록된 적이 없다. ADR 0002는 성공 응답을 Controller에서 감싸는 결정만 다룬다.

`@ResponseStatus` 금지와 `presentation/api` 분리는 ADR로 쓰지 않고 결과 문서에 이유를 적는다.

### ArchUnit

- `backend/src/test/java/com/oinkoink/architecture/PackagePlacementRulesTest.java`: 위 P1~P10.

### preparation 적용

| 지금 | 바꾼 뒤 |
| --- | --- |
| `presentation/CustomTaskController` 안의 `TaskRequest`, `CompletionRequest` | `presentation/dto/TaskRequest.java`, `CompletionRequest.java` |
| `CustomTaskController`의 매핑·바인딩 애너테이션 | `presentation/api/CustomTaskApi.java` (새 파일) |
| `PreparationScheduleController`의 매핑·`@Operation`·`@Parameter` | `presentation/api/PreparationScheduleApi.java` (새 파일) |
| `application/CustomTask.java`, `PreparationScheduleResponse.java` | `application/dto/response/` |
| `application/CustomTaskNotFoundException.java` | `application/exception/` |

- `CustomTaskController`: `CustomTaskApi`를 구현한다. `createTask`의 `@ResponseStatus(CREATED)`를 지우고 `ResponseEntity.status(CREATED)`로 201을 돌려준다.
- `CustomTaskApi`: OpenAPI 문서에 201이 그대로 나오도록 `createTask`에 201 응답을 명시한다. 그 밖의 문서 애너테이션은 추가하지 않는다.
- `PreparationScheduleController`: `PreparationScheduleApi`를 구현한다. 날짜 해석 로직과 로컬 예외 핸들러는 그대로 둔다.
- `TaskRequest.toInput()`: Controller와 패키지가 달라지므로 `public`으로 바꾼다. 만드는 타입이 도메인 값 `CustomTaskInput`이라 메서드 이름은 그대로 둔다.
- 새 패키지 네 곳(`presentation/api`, `presentation/dto`, `application/dto/response`, `application/exception`)에 `@NullMarked`를 선언한 `package-info.java`를 둔다.
- import 갱신: `CustomTaskService`, `PreparationScheduleService`, `CustomTaskRepository`, `CustomTaskExceptionHandler`, 테스트 5개.
- `OpenApiDocumentationTest`: `POST /api/me/custom-tasks`의 응답 코드가 201인지 확인하는 단언을 추가한다.

이름은 바꾸지 않는다. `TaskRequest`, `CompletionRequest`, `CustomTask`의 이름을 바꾸면 OpenAPI의 스키마 이름이 바뀐다.

## 검증 — 단계 → 확인 방법

- 규칙 검사가 통과한다 → `./gradlew test --tests "*PackagePlacementRulesTest"`
- 규칙이 실제로 위반을 잡는다 → 적용 모듈 목록을 다섯 모듈 전체로 잠시 바꿔 실행하고, 옮기지 않은 네 모듈에서 실패하는지 확인한다. 규칙별 위반 건수를 결과 문서에 적고 목록은 되돌린다.
- 동결 목록이 그대로다 → `git status`에서 `backend/config/archunit/`에 변경이 없다.
- OpenAPI가 그대로다 → 변경 전(cda1231)과 변경 후에 `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 저장하고, 키를 정렬해 비교한다. 차이가 없어야 한다.
- JSON 응답이 그대로다 → 기존 `CustomTaskControllerTest`(201 포함), `PreparationScheduleControllerTest`, `PreparationScheduleIntegrationTest`가 통과한다.
- 전체 검사 → `./gradlew build`. Docker가 켜져 있어야 한다.
- 문서 → 추가한 링크가 열리는지, AGENTS·네이밍 문서·README의 설명이 서로 어긋나지 않는지 읽어서 확인한다.

## 하지 않을 것

- `notice`, `housingapplication`, `judgment`, `member`의 이동과 이름 변경. 이후 MR에서 한다.
- 화면 이름의 ArchUnit 검사. `HomeScheduleService`·`HomeScheduleResponse`를 S15P31A303-443에서 다루므로 모듈 단위로 켤 수 없다. 문서 규칙으로만 둔다.
- `CustomTaskInput`의 이동과 이름 변경. 제목·메모·기한 규칙을 검증하는 도메인 값이라 `domain`에 그대로 둔다. 서비스 입력 DTO가 아니므로 `*ServiceRequest` 규칙의 대상이 아니다.
- `CustomTaskRepository`의 JPA 전환과 저장용 Repository의 interface화.
- `FileUrlSigner`처럼 조회가 아닌 interface의 위치 규칙. 조회 계약과 같이 application 루트에 있으므로 따로 정하지 않는다.
- S15P31A303-437~440 삭제. 사용자가 직접 한다.

## 열린 질문

- 436의 담당자가 비어 있다. Jira에서 지정해 주시거나, 지정할 계정을 알려 주시면 반영한다.
- 그 밖에는 없다.
