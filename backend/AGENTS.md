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

## 메서드 네이밍

메서드를 추가하거나 변경할 때 [Java/Spring 메서드 네이밍](../docs/conventions/backend/function-naming.md)을 읽고 따른다. 이름·반환 계약·계층별 예외는 해당 문서에서 관리한다.

## 구조 참고 자료

이 저장소의 패키지 이름은 팀의 적용 규칙이다. 아래 자료는 업무 모듈과 계층 책임을 구분하는 근거로 사용하며, Spring Modulith 의존성 도입을 뜻하지 않는다.

- [Spring Boot 코드 구조](https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html)
- [Spring Modulith 모듈의 공개 인터페이스와 내부 구현](https://docs.spring.io/spring-modulith/reference/fundamentals.html)
- [Microsoft DDD 계층 책임](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/ddd-oriented-microservice): .NET의 프로젝트 구성을 복사하지 않고 계층 원칙을 참고한다.
