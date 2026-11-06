# ADR 0014: 요청 DTO는 presentation에 두고 서비스에 넘기지 않는다

- 상태: Accepted
- 날짜: 2026-11-06
- 관련 티켓: S15P31A303-436
- 대체 관계: 없음

## 배경

HTTP 요청 DTO의 위치가 모듈마다 달랐다. `member`는 `application/dto/request`에 두고 서비스가 그대로 받았다. `judgment`·`notice`·`preparation`은 `presentation`에 두었고, `preparation`은 Controller 안에 record로 선언했다.

요청 DTO에는 Bean Validation, `@JsonFormat`, `@Schema`처럼 HTTP 입력을 해석하고 문서화하는 애너테이션이 붙는다. 한편 [의존 규칙](../../AGENTS.md#의존과-계약)은 application이 `presentation`을 참조하지 못하게 한다. 요청 DTO를 `presentation`에 두면 서비스가 그 타입을 받을 수 없으므로, 위치와 전달 방식을 함께 정해야 했다.

## 결정

- 요청 DTO(`*Request`)는 모두 `presentation/dto`에 둔다. Controller 안에 선언하지 않는다.
- 요청 DTO를 서비스에 넘기지 않는다. application은 `presentation`을 참조하지 않으며 예외를 두지 않는다.
- 넘길 값이 적으면 Controller가 값을 꺼내 서비스에 넘긴다.
- 넘길 값이 많으면 요청 DTO의 `toServiceRequest()`가 서비스 입력(`*ServiceRequest`)을 만들어 넘긴다. 서비스 입력은 `application/dto/request`에 둔다. 요청 DTO 안의 중첩 타입도 함께 바꾼다.
- application에서 `Request`로 끝나는 타입은 모두 `ServiceRequest`로 끝난다.

도메인 값을 만드는 변환은 대상이 아니다. 예를 들어 `preparation`의 `TaskRequest.toInput()`은 도메인 값 `CustomTaskInput`을 만든다.

## 검토한 대안과 이유

| 안 | 내용 | 고르지 않은 이유 |
| --- | --- | --- |
| 요청 DTO를 application에 둔다 | `member`의 기존 방식. 서비스가 요청 DTO를 그대로 받는다 | HTTP 입력의 검증·직렬화·문서 애너테이션이 application에 들어온다. `presentation`에 두는 모듈과 위치가 갈린다 |
| application이 `presentation/dto`만 참조하게 허용한다 | 변환 없이 서비스가 요청 DTO를 받는다 | 의존 규칙에 예외가 생긴다. 서비스의 입력이 HTTP 요청 모양에 묶인다 |
| 쓰는 계층에 따라 위치를 정한다 | 서비스가 받는 DTO는 application, 아닌 것은 `presentation`에 둔다 | 타입마다 판단해야 하고 같은 종류의 타입이 두 곳에 흩어진다 |

서비스 입력의 이름도 비교했다.

| 이름 | 고르지 않은 이유 |
| --- | --- |
| `*Input` | 결과 DTO인 `*Response`와 짝이 맞지 않는다. 도메인 값 `CustomTaskInput`과 뜻이 겹친다 |
| `*Command` | 변경 요청을 뜻하는 말이라 조회 입력에 쓸 수 없다 |
| `*Condition` | `AssessmentCondition`, `RentCondition`처럼 업무 용어로 이미 쓴다 |

`*ServiceRequest`는 `*Response`와 짝이 맞고 HTTP 요청 DTO와 이름으로 구분된다.

## 결과

- 요청 DTO의 위치가 모든 모듈에서 같아지고, application에서 HTTP 입력 애너테이션이 빠진다.
- 값이 많은 요청은 타입이 둘(`*Request`, `*ServiceRequest`)이 되고 변환 코드가 생긴다. 필드를 그대로 옮기는 변환도 생긴다. 이 비용을 받아들인다.
- `member`는 서비스의 메서드 시그니처와 테스트를 고쳐야 한다. 모듈별 적용은 S15P31A303-436의 MR에서 순서대로 한다.
- 위치와 이름은 [패키지 배치 테스트](../../src/test/java/com/oinkoink/architecture/PackagePlacementRulesTest.java)가 검사한다. "값이 적으면 꺼내 넘긴다"의 기준은 테스트로 검사하지 못한다.

## 재검토 조건

- application이 `presentation`을 참조하지 않는다는 의존 규칙을 바꿀 때
- 필드를 그대로 옮기기만 하는 `*ServiceRequest`가 대부분이 되어 유지 비용이 문제가 될 때

## 참고 자료

- [의존 규칙 테스트 결과 문서](../../../docs/result/backend/S15P31A303-426-archunit-rules.md): `presentation`을 다른 계층이 참조하지 않는다는 규칙을 정한 경위
- 박우빈, 「Practical Testing: 실용적인 테스트 가이드」: 요청 DTO의 `toServiceRequest()`와 `*ServiceRequest` 이름
