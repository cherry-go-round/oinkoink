# 백엔드 작업 지침

적용 범위: `backend/` 전체. [루트 공통 지침](../AGENTS.md)을 함께 따른다.

## DDD 적용 범위

업무 모델링과 코드 구성에 DDD 원칙을 적용한다. 용어사전과 애그리거트 구조를 기준으로 업무 개념·책임·불변 조건을 표현한다. 애그리거트는 일관성 경계이며, 업무 패키지나 DB 테이블과 반드시 일대일로 대응하지 않는다. DDD 적용이 헥사고날·CQRS·이벤트 소싱 도입을 의미하지는 않는다.

## 패키지 배치

업무별 모듈 안에 계층을 둔다. 바깥 `domain/`은 업무 모듈의 모음이고, 모듈 안의 `domain/`은 업무 모델 계층이다.

```text
com/oinkoink/
├── OinkoinkApplication.java
├── domain/<업무>/
│   ├── presentation/
│   ├── application/
│   ├── domain/
│   └── infrastructure/
└── global/
```

| 위치 | 책임 |
| --- | --- |
| `presentation/` | Controller, HTTP 입력 검증·변환, HTTP 전용 요청·응답 처리 |
| `application/` | 사용 사례의 실행 순서·트랜잭션·협력 조율, 사용 사례 결과 DTO·조립 |
| `domain/` | 애그리거트 루트·Entity·VO와 업무 규칙 |
| `infrastructure/` | DB 접근·외부 API 클라이언트·계약 DTO·직렬화·파일 접근과 전용 설정 |
| `global/` | 특정 업무에 속하지 않는 실제 공통 기술 코드 |

실제 모듈·주요 클래스와 구현 여부는 [도메인 구조](src/main/java/com/oinkoink/domain/README.md), 업무 용어는 [용어사전](../docs/용어사전.md), 모델 구성은 [애그리거트 구조](docs/애그리거트구조.mmd)를 참고한다. 클래스 목록을 이 파일에 중복하지 않는다.

## 의존과 계약

- 같은 모듈의 `domain` 계층은 `presentation`, `application`, `infrastructure`를 import하지 않는다. 애그리거트 하나가 반드시 별도 모듈이나 바운디드 컨텍스트인 것은 아니다.
- 다른 모듈의 내부 Entity·Repository에 직접 의존하지 않고, 공개한 application 계약을 통해 협력한다. 필요한 조회 값은 DTO·VO로 전달할 수 있다.
- `presentation`은 application을 호출한다. application은 domain과 필요한 infrastructure 구현을 조합한다. infrastructure는 저장·복원할 domain 모델을 참조할 수 있다.
- 업무 규칙은 domain에 두고 application은 흐름을 조율한다. JSON 변환·재시도·DB 매핑은 infrastructure에 둔다.
- 공개 API의 URL·상태 코드·JSON 필드, 외부 API 계약 DTO의 이름·필드·반환 계약을 패키지 정리 때문에 바꾸지 않는다. 외부 계약 DTO를 공용 업무 Entity로 사용하지 않는다.
- 현재 JPA Entity의 매핑 애너테이션은 허용한다. 순수 모델과 영속 모델의 분리는 별도 범위로 다루며 계층을 채우기 위한 모델·인터페이스를 만들지 않는다.
- 기존 판정 조회는 application 결과 DTO를 API 응답으로 사용하며 그 안의 외부 판정 계약 타입도 유지한다. 기존 404 예외의 `@ResponseStatus`도 호환성을 위해 application에 남긴다. 새 HTTP 전용 표현을 application에 추가하는 근거로 삼지 않는다.

## 설정·공통 코드

| 코드의 범위 | 위치 |
| --- | --- |
| 특정 업무의 클라이언트·DB·직렬화 설정 | `domain/<업무>/infrastructure/config/` |
| 전체 애플리케이션에 적용되는 Spring·웹·보안 등의 설정 | `global/config/` |
| 실제로 공유하는 오류 처리·응답 형식 | `global/error/`, `global/response/` |
| 업무 지식이 없는 공통 유틸리티 | `global/util/` |
| 특정 업무만 쓰는 변환·검증·보조 함수 | 해당 모듈의 역할에 맞는 계층 |

- `config`, `util`, `common`이라는 이름만으로 global에 옮기지 않는다. 업무용 예외·상태·계산은 해당 모듈에 둔다.
- 같은 테이블·클라이언트를 쓴다는 이유로 도메인 모델·Repository를 통합하지 않는다. 공통화는 실제 공유 책임이 있을 때 한다.
- 필요한 패키지만 만든다. 빈 패키지를 보존할 때만 `.gitkeep`을 사용하고, 코드나 README가 들어가면 제거한다.
- 도메인별 AI 규칙이 다르지 않으면 AGENTS를 추가하지 않는다. 코드 책임·클래스 목록은 기존 README에 정리한다.

## ADR 작성과 참조

- 구조·계층 의존·외부 계약·저장 방식 등 설계 선택이 필요한 작업은 먼저 [ADR 목록](docs/adr/README.md)에서 관련 기록을 찾아 읽는다. 현재 적용할 결정은 `Accepted` 상태인지, 후속 ADR로 대체되었는지 확인한다. `Proposed`를 확정 규칙으로 적용하지 않는다.
- 대안을 비교해 중요한 설계 선택을 하거나 기존 결정을 바꾸면 `docs/adr/NNNN-영문-설명.md`에 한 결정씩 기록하고 목록을 갱신한다. 단순 파일 이동·클래스 목록·진행 상황은 README나 계획·결과 문서에 둔다.
- ADR에는 상태·날짜·관련 티켓, 배경·결정·대안과 이유·결과·재검토 조건을 적는다. 단점과 수용한 비용도 기록한다. 형식과 참고 자료는 ADR 목록 문서를 따른다.
- 미확정 결정은 `Proposed`, 사용자에게 확인받은 결정은 `Accepted`로 기록한다. 거절은 `Rejected`, 후속 결정으로 대체되면 `Superseded`, 대안 없이 폐기되면 `Deprecated`로 표시한다. 문서 작성 자체를 결정 승인으로 간주하지 않는다.
- 확정된 결정의 의미를 바꿀 때는 새 ADR을 작성한다. 이전 기록은 보존하고 상태·대체 링크를 갱신한다. 오탈자·깨진 링크 수정은 같은 문서에서 할 수 있다.
- AGENTS에는 적용·참조 규칙을, ADR에는 선택의 배경과 근거를 둔다. 현재 Python 판정 연동의 의존 방식은 [ADR 0001](docs/adr/0001-python-judgment-client.md)을 따른다.

## 메서드 네이밍

메서드를 추가하거나 변경할 때 [Java/Spring 메서드 네이밍](../docs/conventions/backend/function-naming.md)을 읽고 따른다. 이름·반환 계약·계층별 예외는 해당 문서에서 관리한다.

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
