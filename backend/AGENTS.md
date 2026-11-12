# 백엔드 작업 지침

적용 범위: `backend/` 전체. [루트 공통 지침](../AGENTS.md)을 함께 따른다.

## DDD 적용 범위

업무 모델링과 코드 구성에 DDD 원칙을 적용한다. 용어사전과 애그리거트 구조를 기준으로 업무 개념·책임·불변 조건을 표현한다. 애그리거트는 일관성 경계이며, 업무 패키지나 DB 테이블과 반드시 일대일로 대응하지 않는다. DDD 적용이 헥사고날·CQRS·이벤트 소싱 도입을 의미하지는 않는다.

## 패키지 배치

업무 모듈 안에 영역을 두고, 영역 안에 계층을 둔다. 바깥 `domain/`은 업무 모듈의 모음이고, 영역 안의 `domain/`은 업무 모델 계층이다.

```text
com/oinkoink/
├── OinkoinkApplication.java
├── domain/<모듈>/<영역>/
│   ├── presentation/
│   ├── application/
│   ├── domain/
│   └── infrastructure/
└── global/
```

- 영역은 모듈 안의 업무 단위다. 애그리거트가 있는 업무는 애그리거트 하나가 영역 하나이고(`member/savedplace`, `housingapplication/applicationrecord`), 애그리거트가 없는 업무는 기능 하나가 영역 하나다(`notice/search`, `notification/device`). 어느 쪽인지는 [애그리거트 구조](docs/애그리거트구조.mmd)와 [도메인 구조](src/main/java/com/oinkoink/domain/README.md)에 적는다.
- 모듈 바로 아래에는 영역만 둔다. 모듈과 이름이 같은 영역도 `member/member`처럼 영역으로 둔다. 여러 영역이 함께 쓰는 코드를 모으는 `common` 영역은 만들지 않는다.
- 영역에는 필요한 계층만 만든다.
- 근거는 [ADR 0027](docs/adr/0027-area-packages-in-modules.md)이다. [패키지 배치 테스트](src/test/java/com/oinkoink/architecture/PackagePlacementRulesTest.java)가 모든 타입이 영역의 네 계층 중 하나에 있는지 검사한다.

| 위치 | 책임 |
| --- | --- |
| `presentation/` | Controller, HTTP 입력 검증·변환, HTTP 전용 요청·응답 처리 |
| `application/` | 사용 사례의 실행 순서·트랜잭션·협력 조율, 사용 사례 결과 DTO·조립 |
| `domain/` | 애그리거트 루트·Entity·VO와 업무 규칙 |
| `infrastructure/` | DB 접근·외부 API 클라이언트·계약 DTO·직렬화·파일 접근과 전용 설정 |
| `global/` | 특정 업무에 속하지 않는 실제 공통 기술 코드 |

실제 모듈·주요 클래스와 구현 여부는 [도메인 구조](src/main/java/com/oinkoink/domain/README.md), 업무 용어는 [용어사전](../docs/용어사전.md), 모델 구성은 [애그리거트 구조](docs/애그리거트구조.mmd)를 참고한다. 클래스 목록을 이 파일에 중복하지 않는다.

### 계층 안의 하위 패키지

각 영역의 `presentation`과 `application`은 아래 하위 패키지로 나눈다. 사용 사례가 많으면 계층 바로 아래에 업무 묶음 한 단계를 두고 같은 표를 적용한다(`application/document/dto/response`, `presentation/document/api`). [패키지 배치 테스트](src/test/java/com/oinkoink/architecture/PackagePlacementRulesTest.java)가 루트와 업무 묶음 한 단계를 검사한다. 근거는 [ADR 0029](docs/adr/0029-aggregate-aware-subpackages.md)다.

| 위치 | 두는 것 |
| --- | --- |
| `presentation/` | Controller, 예외 핸들러 |
| `presentation/api/` | `*Api`(HTTP 계약과 OpenAPI 문서), `*Examples` |
| `presentation/dto/` | 요청 DTO(`*Request`) |
| `application/` | 서비스, 조립 클래스, 조회 계약(`*QueryRepository` interface)과 그 결과 타입 |
| `application/dto/request/` | 서비스 입력(`*ServiceRequest`) |
| `application/dto/response/` | 사용 사례 결과 DTO(`*Response`) |
| `application/exception/` | 업무 예외 |
| `domain/` | 애그리거트 루트·Entity·VO·규칙, 루트와 규칙이 던지는 예외. `entity/` 같은 종류별 하위 패키지를 두지 않는다 |
| `infrastructure/` | DB 접근(`*Repository`, `Jdbc*QueryRepository`, `*Dao`, `Jdbc*Writer`·`*Writer`)과 그 매핑. `persistence/`를 두지 않는다 |
| `infrastructure/client/` | 외부 호출. 외부 계약 DTO는 `client/dto/` |
| `infrastructure/file/` | 파일 읽기 |
| `infrastructure/config/` | 영역 전용 설정 |

- 하위 업무 묶음은 새 영역이나 애그리거트가 아니다. 계층마다 같은 묶음을 기계적으로 만들지 않는다.
- `domain`의 루트·핵심 상태·구성원·변경 예외는 가까이 두고, 주변 계산·정의 데이터를 업무별로 묶는다. 패키지 전용 협력은 함께 유지한다.
- 외부 계약 DTO는 `client/dto/request`, `client/dto/response` 및 응답 구성요소별 하위 패키지로 나눌 수 있다. DTO를 애그리거트 구성원으로 취급하지 않는다.

- 요청 DTO는 서비스에 넘기지 않는다. 값이 적으면 Controller가 꺼내 넘기고, 많으면 요청 DTO의 `toServiceRequest()`가 `*ServiceRequest`를 만들어 넘긴다. 중첩 타입도 함께 바꾼다. 근거는 [ADR 0014](docs/adr/0014-request-dto-in-presentation.md)이다.
- `presentation`에 응답 타입을 두지 않는다. 서비스가 돌려준 `*Response`가 응답 본문이고 Controller는 `ApiResponse`로 감싸기만 한다. `application/dto/response`에는 Jackson 애너테이션을 허용한다. 근거는 [ADR 0016](docs/adr/0016-response-dto-in-application.md)다.
- OpenAPI 애너테이션은 `presentation/api`와 `presentation/dto` 또는 업무 묶음 아래의 `api`·`dto`에서만 쓴다. Controller와 예외 핸들러, `presentation` 밖의 계층에는 달지 않는다.
- `@ResponseStatus`를 쓰지 않는다. 200이 아닌 응답은 `ResponseEntity`로 지정한다.
- DB를 읽기만 하는 조회 객체는 `*QueryRepository`로 부른다. `application` 루트 또는 업무 묶음 바로 아래에 interface를 두고 `infrastructure`가 구현한다. 조회 결과 타입은 계약 안에 중첩 record로 두거나 계약 옆에 별도 파일로 둔다. 저장용 Repository는 대상이 아니다. 근거는 [ADR 0015](docs/adr/0015-query-repository-with-jdbc.md)·[0029](docs/adr/0029-aggregate-aware-subpackages.md)다.
- DB에 쓰는 객체는 맡은 일로 이름을 나눈다. `*Repository`는 애그리거트를 저장하고 복원한다(Spring Data Repository 포함). `*Dao`는 애그리거트가 아닌 표의 행을 직접 SQL로 읽고 쓴다. `*Writer`는 쓰기를 드러낸 기존 이름이며 그대로 둔다. 쓰기 계약을 `application` 루트 또는 업무 묶음 바로 아래에 interface로 두면 구현은 `Jdbc*Writer`다(`ApplicationRecordWriter`). `domain`과 `infrastructure`의 이 배치는 테스트로 검사하지 않는다.
- 타입 이름의 접미사와 화면 이름 규칙은 [네이밍 문서](../docs/conventions/backend/function-naming.md#7-타입-이름과-화면-이름)를 따른다.

모든 모듈의 모든 영역이 이 표를 따르고, 테스트가 전체 모듈을 검사한다.

## 의존과 계약

아래 네 가지 금지 규칙은 [의존 규칙 테스트](src/test/java/com/oinkoink/architecture/DependencyRulesTest.java)가 검사한다. 여기에 걸리지 않는 참조는 허용한다. 모듈 순서는 [애그리거트 구조](docs/애그리거트구조.mmd)의 참조 방향을 따른다.

- `domain` 계층은 어느 영역의 것이든 `presentation`, `application`, `infrastructure`를 참조하지 않는다. 애그리거트 하나가 반드시 별도 모듈이나 바운디드 컨텍스트인 것은 아니다.
- `presentation`은 다른 계층과 다른 모듈에서 참조하지 않는다. 같은 모듈의 다른 영역 `presentation`은 참조할 수 있다.
- `global`은 업무 모듈(`domain/<모듈>`)을 참조하지 않는다.
- 모듈은 아래 순서에서 자기보다 앞에 있는 모듈만 참조한다. 같은 순서의 모듈끼리는 참조하지 않는다. 새 모듈은 아래 [업무 모듈 추가](#업무-모듈-추가)의 기준과 절차를 따른다.
  1. `member`, `notice`
  2. `judgment`
  3. `housingapplication`
  4. `notification`

앞 순서 모듈의 기능에 뒤 모듈의 정보가 필요하면, 앞 모듈이 인터페이스를 정의하고 뒤 모듈이 구현한다. 뒤 모듈의 기능이면 그 모듈로 옮긴다. 인터페이스 이름은 [네이밍 문서](../docs/conventions/backend/function-naming.md#7-타입-이름과-화면-이름)의 `*QueryRepository`·`*Port`를 따르고, 근거는 [ADR 0017](docs/adr/0017-notice-module-order-violations.md)이다. 순서 규칙은 위반을 동결하지 않고 바로 실패한다.

같은 모듈의 영역끼리는 위 규칙 말고는 참조를 제한하지 않는다. 영역은 모듈 안의 배치 단위이고 의존 방향의 단위는 모듈이다.

- 업무 규칙은 domain에 두고 application은 흐름을 조율한다. JSON 변환·재시도·DB 매핑은 infrastructure에 둔다.
- 공개 API의 URL·상태 코드·JSON 필드, 외부 API 계약 DTO의 이름·필드·반환 계약을 패키지 정리 때문에 바꾸지 않는다. 외부 계약 DTO를 공용 업무 Entity로 사용하지 않는다.
- 현재 JPA Entity의 매핑 애너테이션은 허용한다. 순수 모델과 영속 모델의 분리는 별도 범위로 다루며 계층을 채우기 위한 모델·인터페이스를 만들지 않는다. 조회 계약(`*QueryRepository`)의 interface는 예외다.
- 판정 모듈을 변경할 때는 [모듈 README의 호환성 규칙](src/main/java/com/oinkoink/domain/judgment/README.md#기존-계약의-호환성)을 읽고 따른다.

### 업무 모듈 추가

- 영역을 더하거나 나눌 때는 모듈 추가 절차를 밟지 않는다. 애그리거트 영역이면 [애그리거트 구조](docs/애그리거트구조.mmd)에, 기능 영역이면 [도메인 구조](src/main/java/com/oinkoink/domain/README.md)에 적는다.
- 애그리거트 하나는 한 모듈에만 둔다. 자식의 저장은 루트가 있는 모듈이 맡고, 다른 모듈은 조회 계약으로 읽기만 한다.
- 같은 업무 개념의 애그리거트는 한 모듈에 모은다. 애그리거트가 따로 있다는 것만으로 모듈을 나누지 않는다.
- 절차: 계획서의 열린 질문으로 사용자 확인 → ADR → 위 모듈 순서와 [의존 규칙 테스트](src/test/java/com/oinkoink/architecture/DependencyRulesTest.java)의 `MODULE_ORDER`에 등록. 모듈을 없애거나 합칠 때도 같은 절차를 따른다.

## 설정·공통 코드

| 코드의 범위 | 위치 |
| --- | --- |
| 특정 업무의 클라이언트·DB·직렬화 설정 | `domain/<모듈>/<영역>/infrastructure/config/` |
| 전체 애플리케이션에 적용되는 Spring·웹·보안 등의 설정 | `global/config/` |
| 실제로 공유하는 오류 처리·응답 형식 | `global/error/`, `global/response/` |
| 업무 지식이 없는 공통 유틸리티 | `global/util/` |
| 특정 업무만 쓰는 변환·검증·보조 함수 | 해당 영역의 역할에 맞는 계층 |

- `config`, `util`, `common`이라는 이름만으로 global에 옮기지 않는다. 업무용 예외·상태·계산은 해당 모듈에 둔다.
- 현재 날짜·시각은 주입받은 `Clock`으로 구한다. `Clock` 빈은 `global/config/ClockConfig`의 KST 시계 하나이며, 서비스에서 `withZone`으로 시간대를 다시 정하지 않는다. 시간대 없는 `now()`는 Error Prone이 컴파일 오류로 막는다.
- 같은 테이블·클라이언트를 쓴다는 이유로 도메인 모델·Repository를 통합하지 않는다. 공통화는 실제 공유 책임이 있을 때 한다.
- 필요한 패키지만 만든다. 빈 패키지를 보존할 때만 `.gitkeep`을 사용하고, 코드나 README가 들어가면 제거한다.
- 도메인별 AI 규칙이 다르지 않으면 AGENTS를 추가하지 않는다. 코드 책임·클래스 목록은 기존 README에 정리한다.

## ADR 작성과 참조

- 구조·계층 의존·외부 계약·저장 방식 등 설계 선택이 필요한 작업은 먼저 [ADR 목록](docs/adr/README.md)에서 관련 기록을 찾아 읽는다. 현재 적용할 결정은 `Accepted` 상태인지, 후속 ADR로 대체되었는지 확인한다. `Proposed`를 확정 규칙으로 적용하지 않는다.
- 중요한 설계 선택이나 기존 결정 변경은 ADR로 기록하고 목록을 갱신한다. 작성·상태·이력 관리의 상세 규칙은 [ADR 운영 규칙](docs/adr/README.md#운영-규칙)을 따른다.

## 메서드 네이밍

메서드를 추가하거나 변경할 때 [Java/Spring 메서드 네이밍](../docs/conventions/backend/function-naming.md)을 읽고 따른다. 이름·반환 계약·계층별 예외는 해당 문서에서 관리한다.

## 가독성

Java 코드를 변경하기 전에 [Java 코드 가독성](../docs/conventions/backend/readability.md)을 읽고 따른다.
변경 후에는 선언·생성·사용 흐름을 함께 검토하고, 결과 문서에 가독성 개선의 근거와 남은 한계를 검사 결과와 구분해 기록한다.
구체적인 판단 기준·Javadoc 원칙·실제 변경 전후 예시는 해당 문서에서 관리한다. 테스트·정적 검사 통과로 가독성 검토를 대체하지 않는다.

## 빌드·검사

Java 코드나 빌드 설정을 변경하기 전에 [README의 검사 명령](README.md#검사-명령)과 [테스트 실행 조건](README.md#테스트)을 읽고 따른다. 실제 명령과 환경 요건은 해당 문서와 Gradle·CI 설정에서 확인한다.

## Null 계약

- 새 내부 Java 패키지는 `package-info.java`에 JSpecify의 `@NullMarked`를 선언하고, 실제 null을 허용하는 타입 사용 위치에 `org.jspecify.annotations.Nullable`을 사용한다. 하위 패키지마다 별도 선언이 필요하며 `@NonNull`을 반복하지 않는다.
- 기존 적용 패키지를 변경할 때는 생성자·팩터리·호출자와 Spring 재정의 메서드의 null 계약을 함께 유지한다. 미적용 패키지로 확장할 때는 해당 패키지 전체의 null 사용과 분석 영향을 먼저 확인한다.
- JPA Entity·외부 API 계약 DTO는 생성·복원·역직렬화 계약을 확인한 별도 범위로 적용한다. 일괄 표시하거나 null을 임의 기본값으로 바꾸지 않는다. Bean Validation의 실행 시점 입력 검증도 유지한다.
- 검증은 NullAway가 연결된 Gradle 컴파일과 관련 회귀 테스트로 수행한다. 일반 javac의 성공만으로 null 계약 검증을 완료했다고 기록하지 않는다.
- 현재 적용 범위·배열/제네릭 사용법·검사 명령과 한계는 [README](README.md#null-계약과-정적-검사), 도입 결정은 [ADR 0004](docs/adr/0004-jspecify-nullness-checking.md)를 따른다.

## 구조 참고 자료

이 저장소의 패키지 이름은 팀의 적용 규칙이다. 아래 자료는 업무 모듈과 계층 책임을 구분하는 근거로 사용하며, Spring Modulith 의존성 도입을 뜻하지 않는다.

- [Spring Boot 코드 구조](https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html)
- [Spring Modulith 모듈의 공개 인터페이스와 내부 구현](https://docs.spring.io/spring-modulith/reference/fundamentals.html)
- [Microsoft DDD 계층 책임](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/ddd-oriented-microservice): .NET의 프로젝트 구성을 복사하지 않고 계층 원칙을 참고한다.
