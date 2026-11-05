# 어디살까 — Backend

Spring Boot 기반 REST API 서버다. 앱(Expo)이 `https://oinkoink.kr/api`로 호출한다.

## 설계 문서

- [아키텍처 결정 기록(ADR)](docs/adr/README.md): 설계 선택의 배경·대안·결과와 현재 결정 상태.

- [용어사전](../docs/용어사전.md): 공공임대와 서비스에서 사용하는 한글·영문 명칭, 의미와 사용 범위.
- [애그리거트 구조](docs/애그리거트구조.mmd): 회원·판정 기록·신청 기록·공고의 애그리거트 경계와 Entity·VO 구성, ID 참조 관계를 나타낸 Mermaid 도식.

## 요구 버전

| 항목 | 버전 | 비고 |
| --- | --- | --- |
| Java | Eclipse Temurin 25 LTS | Gradle toolchain으로 버전·배포판 고정. **PC에 없으면 Gradle이 자동으로 내려받는다** |
| Spring Boot | 4.1.2 | 라이브러리 버전은 Boot BOM이 관리 |
| Gradle | 9.8.2 | Wrapper(`./gradlew`) 사용. 따로 설치하지 않는다 |
| Checkstyle | 14.3.0 | 네이버 핵데이 Java 컨벤션 + 들여쓰기 스페이스 4칸 |

Gradle을 실행할 JDK(17 이상)만 PC에 있으면 된다. 빌드·실행은 toolchain의 JDK 25로 한다.

## 로컬 실행

```bash
cd backend
./gradlew bootTestRun      # Windows PowerShell: .\gradlew.bat bootTestRun
```

앱은 PostgreSQL 없이는 뜨지 않는다. `bootTestRun`은 테스트용 PostgreSQL(Testcontainers)을 띄워 붙인 뒤 앱을 실행한다(`src/test/java/.../TestOinkoinkApplication.java`). **Docker Desktop이 켜져 있어야 하고**, 앱을 끄면 DB 데이터도 사라진다. 내 PC에 PostgreSQL을 설치하지 않아도 된다.

- `test` 프로필로 뜨므로 판정 API 주소가 테스트용 가짜 주소다. 로컬 판정 API에 붙이려면 `./gradlew bootTestRun --args='--oinkoink.judgment.base-url=http://localhost:8000'`
- `bootRun`은 DB 접속 정보(`SPRING_DATASOURCE_URL`·`_USERNAME`·`_PASSWORD`)를 직접 넣을 때만 쓴다.
- **DB 데이터를 남기며 개발하려면** 루트 `compose.yaml`로 DB만 띄우고(`docker compose up -d postgres`, 루트 README "로컬 개발 환경") `bootRun`에 `SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/oinkoink`, `SPRING_DATASOURCE_USERNAME=oinkoink`, `SPRING_DATASOURCE_PASSWORD=<내 .env 값>`을 넣는다(IntelliJ 실행 설정의 Environment variables).

처음 실행하면 JDK 25와 의존성을 내려받느라 몇 분 걸린다. 서버가 뜨면 상태를 확인한다.

```bash
curl http://localhost:8090/actuator/health
# {"status":"UP", ...}
```

actuator(상태·지표)는 API 포트 8080이 아니라 관리 포트 8090에만 열린다. 열린 엔드포인트는 `health`, `prometheus`(Prometheus 수집용 지표) 두 개다([infra/monitoring/README.md](../infra/monitoring/README.md)).

구성: web·actuator·validation + DB(JPA·Flyway·PostgreSQL 드라이버). 인증·배치 등은 해당 기능 티켓에서 추가한다.

## API 문서 (OpenAPI · Swagger UI)

현재 구현된 공개 API를 springdoc-openapi로 문서화한다. 업무 규칙·목표 계약·미결정 사항은
[공고 상세 API 명세](../docs/api/notice-analysis-api.md)를 기준으로 관리한다.

| 환경 | Swagger UI | OpenAPI JSON |
| --- | --- | --- |
| 로컬 | `http://localhost:8080/swagger-ui.html` | `http://localhost:8080/v3/api-docs` |
| 개발 서버 | `https://oinkoink.kr/swagger-ui.html` | `https://oinkoink.kr/v3/api-docs` |

개발 서버 주소는 이 변경을 백엔드·Nginx에 배포한 뒤 사용할 수 있다. UI는 `/swagger-ui/index.html`로
이동하며 `/swagger-ui/` 하위 리소스와 `/v3/api-docs/swagger-config`도 백엔드가 제공한다.
Nginx 연결은 [설정 안내](../infra/nginx/README.md#api-문서-REDACTED-178)를 따른다.

### 사용 방법

1. 로컬은 Docker Desktop을 켜고 `.\gradlew.bat bootTestRun`으로 실행한다.
2. Swagger UI에서 API 계약(경로·응답 예시)을 확인한다. `/api/auth/**` 외의 API는 액세스 토큰이 필요한데, 문서에 토큰 입력(보안 스키마)이 아직 없어 **Try it out**은 401이다.
3. 판정 API(`/api/me/notices/{noticeId}/assessment`)는 카카오 로그인으로 받은 토큰을 `Authorization: Bearer <토큰>` 헤더로 붙여 호출한다. `noticeId`는 실제 적재된 공고 ID(`notice.service_notice_id`)다.
4. HTTP 상태와 `success`, `data.assessmentState`를 확인한다. 판정 실패(`FAILED`)도 HTTP 200이다.

`bootTestRun`의 기본 테스트 설정은 실제 Python API에 연결되지 않으며, 빈 로컬 DB에는 공고·회원이 없다.
정상 판정까지 확인하려면 테스트용 데이터와 Python 판정 API가 필요하다. 없는 공고 ID를 임의로 넣어
`JUDGED`가 나올 것으로 기대하지 않는다. 회원·프로필이 없으면 `NOT_EVALUATED`가 먼저 반환된다.
판정 POST(A2)는 새 판정과 기록 저장을 실행하므로 개발용 회원·공고로 호출한다. GET(A1)은 판정을 실행하지 않는다.

### 활성화와 문서 작성 기준

- 로컬·개발 서버는 기본 활성화다. 환경변수 `API_DOCS_ENABLED=false`를 지정하고 앱을 재시작하면
  OpenAPI와 Swagger UI를 모두 끈다. 개발 서버는 환경 파일 변경 후 컨테이너를 재생성한다.
- 현재 개발 서버의 문서는 인증 없이 접근한다. Swagger UI는 같은 서버의 API를 호출한다.
- `/api/**`의 공개 업무 API만 문서에 포함한다. Actuator는 문서 대상이 아니며 기존 관리 포트를 유지한다.
- 문서 애너테이션이 요청 처리 코드를 가리는 API는 `presentation`의 `<대상>Api` 인터페이스로
  HTTP 계약을 분리한다. Controller는 그 인터페이스를 구현하고 서비스 호출·응답 생성을 담당한다.
  판정 조회·실행은 `NoticeAssessmentApi`와 `NoticeAssessmentController`를 참고한다.
- API 인터페이스에 매핑(`@GetMapping` 등)·바인딩(`@RequestHeader`, `@PathVariable` 등)·입력 제약
  (`@Pattern`, `@Valid` 등)·반환 타입과 Swagger 설명을 함께 둔다. 구현체에는 중복하지 않는다.
  경로 변수·헤더 이름은 명시한다. DTO 자체의 Bean Validation은 DTO에 유지한다.
- 긴 JSON 예시는 해당 `presentation` 패키지의 `<대상>Examples` 클래스에서 컴파일타임 문자열
  상수로 관리하고 `@ExampleObject(value = ...)`에서 참조한다. 예시는 선언부에서 분리하되 내용은 유지한다.
  예시만을 위해 런타임 파일 로더나 API별 커스텀 애너테이션을 추가하지 않는다.
- API마다 다른 응답·예시는 해당 업무 모듈에 둔다. 실제 반복되는 공통 응답이 생기면
  OpenAPI `components.responses`·`components.examples`와 `$ref`로 재사용한다.
  모든 API에 같은 상태 코드를 일괄 추가하지 않는다.
- DTO·Bean Validation에서 추론 가능한 타입·제약을 불필요하게 중복하지 않는다.
- 성공 스키마는 실제 `ApiResponse<T>` 반환 타입을 사용한다. 오류는 `ApiFailure` 스키마와 공개 오류 코드를
  사용하고, 업무 실패 상태와 HTTP 오류를 구분한다. 예시에 실제 개인정보·비밀값을 넣지 않는다.
- 스키마·헤더·UI 설정은 `OpenApiDocumentationTest`, 비활성화는 `OpenApiDisabledTest`에서 검증한다.
  문서 생성은 동작 검증을 대체하지 않으며 기존 API 회귀 테스트도 유지한다.

### 인터페이스 분리의 근거와 검증

springdoc은 [인터페이스 애너테이션을 지원](https://springdoc.org/#does-this-library-supports-annotations-from-interfaces)한다.
Spring은 [Controller 인터페이스에 매핑을 일관되게 선언](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/web/bind/annotation/RequestMapping.html)하도록 안내한다.
Jakarta Validation은 [구현 메서드의 파라미터 제약 추가·재선언을 금지](https://jakarta.ee/specifications/bean-validation/3.1/jakarta-validation-spec-3.1.html#constraintdeclarationvalidationprocess-methodlevelconstraints-inheritance)하므로
문서만 옮기고 구현체에 검증 제약을 남기지 않는다.
응답·예시 재사용은 [OpenAPI Components](https://spec.openapis.org/oas/v3.1.0.html#components-object)와
[Swagger ExampleObject.ref](https://docs.swagger.io/swagger-core/v2.2.39/apidocs/io/swagger/v3/oas/annotations/media/ExampleObject.html)를 따른다.

이 배치는 업무 계층·의존성 구조를 추가하는 목적이 아니라 HTTP 계약과 실행을 나누기 위한 선택이다.
분리할 때 기존 Controller 테스트로 헤더 누락·잘못된 입력의 HTTP 상태와 오류 코드를 확인하고,
생성 OpenAPI의 필수 파라미터·제약·성공 스키마·오류·예시가 유지되는지 함께 검사한다.

## DB 마이그레이션

테이블은 Flyway 마이그레이션으로만 만든다. 앱이 시작할 때 `src/main/resources/db/migration`의 SQL 중 아직 적용하지 않은 것을 적용하고, Hibernate(`ddl-auto: validate`)가 엔티티와 테이블이 맞는지 검사한다. 어긋나면 앱이 시작되지 않는다.

- 파일 이름 `V<yyyyMMddHHmm>__<설명>.sql`, 머지된 파일은 고치지 않는다. 자세한 규칙은 [db/migration/README.md](src/main/resources/db/migration/README.md)
- 엔티티를 추가·변경하면 대응하는 마이그레이션을 같은 MR에 넣는다. `./gradlew test`(`FlywayMigrationTest` 등)가 테스트 DB에 적용하고 검사한다
- 개발 서버 DB 접속 정보는 서버의 `backend.env`에만 있다([infra/db/README.md](../infra/db/README.md) "백엔드가 연결할 때")

## 검사 명령

| 명령 | 역할 | CI job |
| --- | --- | --- |
| `./gradlew checkstyleMain checkstyleTest` | 코드 스타일 검사 (위반이 하나라도 있으면 실패) | `be-lint` |
| `./gradlew assemble` | 빌드 (실행 jar 생성) | `be-build` |
| `./gradlew test` | 테스트 | `be-test` |
| `./gradlew build` | 위 전부 | - |

커밋 전에 `./gradlew build`를 한 번 돌린다.

## Null 계약과 정적 검사

JSpecify의 `@NullMarked`를 아래 패키지의 `package-info.java`에 선언한다. 기본값은 non-null이고, 실제로 비어 있을 수 있는 타입 사용 위치에만 `org.jspecify.annotations.Nullable`을 쓴다. `@NonNull`을 반복해서 붙이지 않는다.

| 적용 패키지 | 선택 값의 예 |
| --- | --- |
| `com.oinkoink.global.response` | 성공·실패에 따라 없는 `ApiResponse.data`와 `error` |
| `com.oinkoink.global.error` | 검증 코드 배열, Spring 예외 처리의 body와 이미 전송된 응답의 반환값 |
| `com.oinkoink.domain.judgment.application.dto.response` | 판정 상태별 결과·실패 사유·이전 기준·순위·조건 화면 값 |

`@NullMarked`는 하위 패키지에 전파되지 않는다. 적용 범위에 새 패키지를 추가할 때 해당 패키지에도 `package-info.java`를 만들고 생성자·팩터리·호출자의 실제 null 사용을 함께 확인한다. 객체 필드가 JSON에서 생략된다는 이유만으로 nullable로 만들지 않는다. 예를 들어 `ApiError.errors`는 non-null 빈 목록으로도 생략된다.

- `@Nullable List<String>`: 목록 자체는 null일 수 있지만 원소는 non-null이다.
- `List<@Nullable String>`: 목록은 non-null이고 원소는 null일 수 있다.
- `String @Nullable []`: 배열 자체만 null일 수 있다. `@Nullable String[]`은 원소의 null 허용을 뜻한다.
- `<T extends @Nullable Object>`: nullable 타입 인자도 허용한다. `ApiResponse`의 `@Nullable T data`는 타입 인자와 관계없이 데이터 부재를 허용하므로 `ApiResponse<Void>`와 `success(null)`도 지원한다.

Spring 메서드를 재정의할 때는 해당 Spring 버전의 인자·반환값·제네릭 null 계약을 유지한다. JSpecify는 정적 계약이며 Bean Validation의 `@NotNull`·`@NotBlank`와 실행 시점 입력 검증을 대체하지 않는다. JSON 포함 정책이나 런타임 null 처리를 자동 변경하지 않는다.

### 검사 실행과 보장 범위

`./gradlew compileJava`가 Error Prone의 NullAway를 실행한다. 전체 검사는 기존대로 `./gradlew build`를 쓴다(Windows는 `.\gradlew.bat`). 기존 CI의 assemble/test도 main 컴파일을 통해 같은 검사를 실행한다. 일반 javac나 애너테이션만으로 null 오류가 차단되는 것은 아니다.

검사 조합은 Gradle Error Prone 플러그인 `5.1.1`, Error Prone `2.51.0`, NullAway `0.14.3`으로 고정했다. JSpecify는 직접 의존성을 선언하되 Boot BOM이 관리하는 버전(현재 `1.0.1`)을 사용한다. 버전 변경 때는 Java 25·Gradle Wrapper와 함께 다시 검증한다.

- `OnlyNullMarked=true`: 표시한 패키지의 main 코드 본문을 분석한다. 패키지 범위를 넓힐 때만 검사 범위도 넓어진다.
- `CustomContractAnnotations=org.springframework.lang.Contract`: Spring의 보조 계약을 인식한다.
- `JSpecifyMode=true`: nullable 타입 인자·배열 등도 검사한다. `JSpecifyExperimental`은 활성화하지 않는다.
- 다른 Error Prone 검사는 비활성화한다. 테스트 컴파일에서도 Error Prone을 비활성화하므로 테스트의 의도적인 null 입력은 허용된다.

초기 범위에서 JPA Entity, Python 외부 계약 DTO, application 서비스·조립 코드와 나머지 패키지는 일괄 표시하지 않는다. 미표시 코드 본문과 외부 데이터의 실제 내용은 이 분석만으로 보장하지 않는다. 외부 DTO의 null 허용 선언이 없는 값은 분석기가 non-null로 가정할 수 있으므로 기존 경계 검증과 회귀 테스트가 필요하다. 후속 확장은 생성·복원·역직렬화 계약과 호출자까지 조사해 패키지 단위로 진행한다.

JSpecifyMode도 제네릭 추론·제네릭 클래스 구현 검사 등에 미지원 영역이 있다. 분석 통과가 모든 NPE의 부재를 의미하지 않는다. 억제를 추가하기 전에 실제 선택 값인지, 지역 변수로 안전하게 확인할 수 있는지 검토하고, 불가피한 억제에는 구체적인 사유를 남긴다. 도입 대안과 비용은 [ADR 0004](docs/adr/0004-jspecify-nullness-checking.md)에 기록했다.

## 공통 API 응답·예외 처리

공개 API는 성공 응답을 `ApiResponse.success(result)`로 명시적으로 감싼다. 성공에는 `data`, 실패에는 `error`만 포함한다. 성공 데이터가 없는 경우 `data`도 생략된다. HTTP 상태 코드는 본문과 별도로 유지한다.

```json
{
  "success": true,
  "data": {
    "noticeVersionId": "NV-M08-1",
    "judgmentStatus": "JUDGED"
  }
}
```

위 예시는 판정 결과의 일부 필드만 나타낸다. 기존 판정 응답의 필드·업무 상태는 그대로이며 최상위 위치가 `data` 아래로 이동했다. FE는 `response.data.judgmentStatus` 등으로 읽는다(여기서 `response`는 JSON 본문). `FAILED`·`UPDATING` 등 판정 처리 상태도 정상적으로 전달한 업무 결과이므로 `success: true`, HTTP 200이다. Python 연동 DTO·내부 application 결과 DTO에는 래퍼를 적용하지 않는다.

```json
{
  "success": false,
  "error": {
    "code": "NOTICE_VERSION_NOT_FOUND",
    "message": "공고 버전이 없습니다."
  }
}
```

클라이언트는 `error.code`로 분기한다. `message`는 설명이며 분기 기준으로 쓰지 않는다. 입력 검증 실패에는 `error.errors` 배열로 `field`·`message`를 제공한다. 오류 항목이 없으면 `errors`를 생략한다. 거절된 값과 원래 검증 메시지는 응답에 넣지 않고, 검증 종류별로 정해진 설명을 사용한다.

오류 식별자는 문자열 code 하나로 유지하고 별도 숫자 식별자는 추가하지 않는다([ADR 0003](docs/adr/0003-string-error-identifiers.md)). code는 공개 계약이므로 의미를 바꾸거나 다른 오류에 재사용하지 않는다. 현재 기술 오류는 enum.name()을 사용하므로 enum 상수 이름 변경도 계약 변경으로 취급한다.

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "입력값을 확인해 주세요.",
    "errors": [
      { "field": "userId", "message": "입력 형식이 올바르지 않습니다." }
    ]
  }
}
```

| HTTP | code | 의미 |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | 요청 본문·메서드 인자의 검증 제약 위반 |
| 400 | `MALFORMED_REQUEST` | JSON 구문·본문 자료형 오류 또는 필수 본문 누락 |
| 400 | `MISSING_REQUIRED_HEADER` | 필수 헤더 누락 |
| 400 | `MISSING_REQUIRED_PARAMETER` | 필수 쿼리 파라미터 누락 |
| 400 | `TYPE_MISMATCH` | 경로·쿼리 등의 자료형 변환 실패 |
| 400 | `BAD_REQUEST` | 그 밖의 Spring MVC 잘못된 요청 |
| 404 | `NOTICE_VERSION_NOT_FOUND` | 판정 조회 대상 공고 버전 없음(업무 전용) |
| 404 | `RESOURCE_NOT_FOUND` | 매핑된 경로·리소스 없음 |
| 405 | `METHOD_NOT_ALLOWED` | 지원하지 않는 HTTP 메서드. `Allow` 헤더 유지 |
| 406 | `NOT_ACCEPTABLE` | 지원하지 않는 응답 형식을 요청 |
| 413 | `PAYLOAD_TOO_LARGE` | 업로드 요청 크기 초과 |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | 지원하지 않는 요청 콘텐츠 형식 |
| 그 밖의 4xx | `REQUEST_REJECTED` | Spring이 지정한 상태 유지, 내부 사유 미노출 |
| 503 | `SERVICE_UNAVAILABLE` | Spring MVC의 비동기 요청 시간 초과 등 |
| 그 밖의 5xx | `INTERNAL_SERVER_ERROR` | 예상하지 못한 오류·응답 생성 또는 반환값 검증 실패 |

`GlobalExceptionHandler`는 Spring MVC의 상태 코드와 표준 헤더를 보존하고 오류 본문을 JSON으로 제공한다. 406 오류도 오류 본문 자체는 `application/json`이다. 응답 전송이 이미 시작되었거나 연결이 끊긴 경우에는 공통 본문을 보장할 수 없다. 이 처리는 MVC 예외 대상이며 향후 인증 필터 등에서 발생하는 오류는 해당 경계에서 별도 연동해야 한다.

업무 전용 예외 매핑은 해당 모듈의 `presentation` advice에 두고 전역 처리기보다 먼저 적용한다. 현재 `JudgmentExceptionHandler`가 `NoticeVersionNotFoundException`을 404로 변환한다. `global`은 업무 예외를 import하지 않는다. 새 업무 예외도 HTTP 상태·공개 코드·안전한 설명을 명시하고 처리기에서 한 번 기록한다.

성공 응답을 자동으로 감싸는 `ResponseBodyAdvice`는 사용하지 않는다. Actuator의 `/actuator/health`·`/actuator/prometheus`와 Python 요청·응답 계약은 그대로 유지한다. 명시적 래핑을 선택한 이유와 비용은 [ADR 0002](docs/adr/0002-common-api-response-and-errors.md)를 참고한다.

### 예외 로깅 정책

- 기존 SLF4J와 Spring Boot 기본 콘솔 출력을 사용한다. Docker 환경에서는 `docker compose logs backend` 등으로 확인한다. 로그 파일·수집 인프라·JSON 출력·추적 ID는 추가하지 않는다.
- HTTP 예외는 최종 처리기에서 `ApiErrorLogger`를 통해 한 번 기록한다. 서비스에서 같은 예외를 로그에 남기고 다시 던지지 않는다. 예외로 전파하지 않고 복구하는 기존 WARN은 유지한다.
- 예상된 4xx는 INFO, 스택 트레이스 없음. 일반 입력 오류로 WARN이 쌓여 운영 이상 징후를 가리지 않도록 한다. 5xx는 ERROR, 스택 트레이스 포함. 서버 오류 응답에는 내부 예외 메시지·클래스·스택을 넣지 않는다.
- 공통 메시지 키는 `code`, `status`, `method`, `path`다. `path`에는 실제 URI 대신 매칭된 라우트 패턴을 사용하고, 패턴이 없으면 `<unmatched>`로 기록한다. 개행·탭 문자는 치환한다.
- 요청 본문·쿼리 문자열·인증 헤더·사용자 프로필·거절된 입력값·4xx 예외 메시지를 기록하지 않는다. 5xx의 스택에는 원래 예외 메시지가 포함되므로 하위 코드에서도 비밀값을 예외 메시지에 넣지 않는다. 모든 예외 메시지의 민감값을 자동 제거하는 기능은 없다.

```text
code=NOTICE_VERSION_NOT_FOUND status=404 method=GET path=/api/notices/{noticeVersionId}/judgment
```

## 테스트

**테스트를 돌리려면 Docker(로컬은 Docker Desktop)가 켜져 있어야 한다.** DB를 쓰는 테스트가 Testcontainers로 PostgreSQL을 직접 띄운다. Docker가 꺼져 있으면 `./gradlew test`·`build`가 실패한다(CI에서 실수로 건너뛰지 않도록 일부러 건너뛰지 않게 했다).

| 파일 | 역할 |
| --- | --- |
| `src/test/resources/application-test.yml` | 테스트 전용 설정. 모든 테스트가 쓴다(`build.gradle`이 `test` 프로필을 켬). 비밀값은 전부 가짜 값 |
| `src/test/java/.../support/TestcontainersConfiguration.java` | 테스트용 PostgreSQL 18.6을 띄우고 Spring에 연결. DB를 쓰는 테스트는 `@Import(TestcontainersConfiguration.class)` |
| `src/test/java/.../support/DatabaseConnectionTest.java` | 샘플 통합 테스트. 실제로 테스트 DB에 붙는지 확인 |
| `src/test/java/.../support/FlywayMigrationTest.java` | 마이그레이션이 모두 적용되고 기록과 파일이 일치하는지 확인. 엔티티·테이블 불일치는 컨텍스트 시작에서 실패 |
| `src/test/java/.../TestOinkoinkApplication.java` | 로컬 실행(`bootTestRun`) 진입점. 테스트용 PostgreSQL을 붙여 앱 실행 |
| `src/test/java/.../architecture/DependencyRulesTest.java` | 모듈·계층 의존 규칙 검사(ArchUnit). 규칙은 [AGENTS "의존과 계약"](AGENTS.md#의존과-계약) |

- 테스트 DB는 테스트마다 새로 뜨고 끝나면 지워진다. 내 PC에 PostgreSQL을 설치하거나 `docker compose up`을 하지 않아도 된다.
- 같은 설정을 쓰는 테스트끼리는 DB 컨테이너를 재사용해 한 번만 뜬다. 처음 실행은 이미지를 받느라 1~2분 걸린다.
- 외부 서비스 키가 생기면 `application-test.yml`에 `test-only-...` 가짜 값을 넣는다.

### 의존 규칙 테스트

`DependencyRulesTest`는 컴파일된 제품 코드의 참조 방향만 본다. Spring과 DB를 띄우지 않으므로 이 테스트만 따로 돌릴 수 있다.

```bash
./gradlew test --tests "*DependencyRulesTest"
```

규칙을 어기는 기존 참조는 `config/archunit/`의 동결 목록에 한 줄씩 적혀 있다. 테스트는 현재 위반을 이 목록과 대조한다. 목록에 있는 참조는 통과하고 없는 참조는 실패한다. 줄 번호는 비교하지 않고 클래스·메서드 이름은 비교한다. 설정은 `src/test/resources/archunit.properties`다.

목록은 테스트를 돌려도 저절로 바뀌지 않는다. 실패는 두 가지로 나타난다.

| 실패 메시지 | 뜻 | 할 일 |
| --- | --- | --- |
| `Architecture Violation ... was violated` | 목록에 없는 새 참조가 생겼다 | 참조를 없앤다. 규칙이 틀렸다면 [AGENTS](AGENTS.md#의존과-계약)와 테스트를 함께 고친다 |
| `StoreUpdateFailedException` | 목록에 있던 참조가 사라졌다. 위반을 없앴거나, 동결된 참조가 든 클래스·메서드의 이름을 바꾸거나 옮긴 경우다 | 아래 명령으로 목록을 다시 적는다 |

```bash
./gradlew test --tests "*DependencyRulesTest" -PrefreezeArchRules
```

- 이 명령은 현재 위반 전체를 목록으로 다시 적으므로 새 참조도 함께 받아들인다. `config/archunit/`의 diff가 삭제와 이름 변경뿐인지 확인하고 같은 MR에 넣는다. 리뷰에서도 이 diff를 본다.
- 목록 파일이 없을 때도 같은 명령으로 새로 만든다. 옵션 없이는 `StoreInitializationFailedException`으로 실패한다. 동결 규칙의 이름을 바꾸면 목록을 새로 만들어야 한다.

## Docker 이미지

저장소 루트에서 실행한다. Docker Desktop이 켜져 있어야 한다.

```bash
docker build -t oinkoink-backend:local backend
```

- 이미지만 `docker run`하면 DB 접속 정보가 없어 시작에 실패한다. 실행 확인은 `bootTestRun`으로 하고, 이미지 실행은 `SPRING_DATASOURCE_*`를 넣어 DB에 붙일 수 있을 때 한다.

- 빌드 단계(JDK 25 + Gradle)에서 jar를 만들고, 실행 단계(JRE 25)에는 jar 하나만 담는다.
- 테스트는 CI에서 실행하므로 이미지 빌드에서는 생략한다.
- 전용 사용자 `app`으로 실행하고, JVM 힙은 컨테이너 메모리의 75%까지 쓴다(`JAVA_TOOL_OPTIONS`로 바꿀 수 있음).

## IntelliJ 설정

Checkstyle과 같은 규칙으로 자동 정렬되도록 한 번만 설정한다.

1. **코드 스타일**: Settings → Editor → Code Style → Java → ⚙ → Import Scheme → IntelliJ IDEA code style XML → `backend/config/intellij/naver-intellij-formatter.xml`
2. **Checkstyle 플러그인** (선택): Plugins에서 `CheckStyle-IDEA` 설치 → Settings → Tools → Checkstyle → 버전 14.3.0, Configuration File에 `backend/config/checkstyle/naver-checkstyle-rules.xml` 추가 (`suppressionFile` 속성은 `backend/config/checkstyle/naver-checkstyle-suppressions.xml`)

저장소 루트의 `.editorconfig`도 Java 들여쓰기를 스페이스 4칸으로 맞춘다.

## 패키지 구조

```
src/main/java/com/oinkoink/
├── OinkoinkApplication.java
├── global/        # 업무에 종속되지 않는 실제 공통 기술 코드
└── domain/
    ├── member/
    ├── notice/
    ├── judgment/
    └── housingapplication/
        ├── presentation/
        ├── application/
        ├── domain/
        └── infrastructure/
```

각 업무 모듈 안에 위 네 계층을 둔다. 현재 `judgment`는 기존 코드가 있고 나머지 모듈은 빈 패키지다. 배치·의존 규칙은 [백엔드 AGENTS](AGENTS.md), 책임·주요 클래스와 구현 상태는 [도메인 README](src/main/java/com/oinkoink/domain/README.md)를 참고한다.

## 컨벤션

- 메서드 이름: [Java/Spring 메서드 네이밍](../docs/conventions/backend/function-naming.md)
- 코드 스타일: 네이버 핵데이 Java 컨벤션. 이 프로젝트는 들여쓰기만 탭 대신 스페이스 4칸을 쓴다. 바꾼 내용은 `config/checkstyle/naver-checkstyle-rules.xml` 머리 주석에 있다.
