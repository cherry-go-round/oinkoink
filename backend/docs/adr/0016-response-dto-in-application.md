# ADR 0016: 응답 타입은 application에만 두고 presentation에 따로 두지 않는다

- 상태: Accepted
- 날짜: 2026-11-06
- 관련 티켓: S15P31A303-436
- 대체 관계: 없음. [ADR 0002](0002-common-api-response-and-errors.md)(성공 응답을 Controller에서 감싼다)에 덧붙인다

## 배경

[ADR 0014](0014-request-dto-in-presentation.md)에서 요청은 HTTP 요청 DTO와 서비스 입력으로 나눴다. 응답도 같은 방식으로 나눌지 정해야 했다. 지금까지는 서비스가 돌려준 `*Response`를 Controller가 `ApiResponse`로 감싸 그대로 응답했는데, 이 방식은 기록된 적이 없다.

결정할 때 코드에서 확인한 내용이다.

| 확인한 것 | 결과 |
| --- | --- |
| Controller가 서비스 결과를 가공해서 응답하는 곳 | 0곳. 반환 52곳이 모두 그대로 감싼다 |
| application DTO의 OpenAPI 애너테이션 | 0개 |
| application DTO의 Jackson 애너테이션 | 4개 파일(`@JsonFormat`, `@JsonInclude`) |
| application의 `*Response` 파일 | 38개. 중첩 record는 세지 않았다 |
| 다른 모듈이 쓰는 응답 타입 | 3개(`AssessmentResponse`, `NoticeCardResponse`, `EvidencesResponse`) |

## 결정

- `presentation`에 응답 타입을 두지 않는다. 서비스가 돌려준 `*Response`가 응답 본문이고, Controller는 `ApiResponse`로 감싸기만 한다.
- `*Response`는 `application/dto/response`에 둔다.
- 응답 본문이므로 `application/dto/response`에는 Jackson 애너테이션을 허용한다.
- OpenAPI 애너테이션은 허용하지 않는다. 문서 애너테이션은 `presentation`에서만 쓴다.

## 검토한 대안과 이유

| 안 | 내용 | 고르지 않은 이유 |
| --- | --- | --- |
| `presentation`에 응답 타입을 따로 둔다 | 서비스는 결과 타입을 돌려주고 Controller가 응답 타입으로 바꾼다 | 가공하는 Controller가 없어 변환이 필드 복사뿐이다. 타입 38개와 중첩 record가 같은 모양으로 하나씩 더 생긴다 |
| 필요한 API에만 따로 둔다 | 응답 모양이 서비스 결과와 다를 때만 `presentation`에 응답 타입을 둔다 | 지금은 해당하는 API가 없다. 같은 종류의 타입이 두 곳에 흩어지고 API마다 판단해야 한다 |

응답 타입은 `presentation`으로 옮길 수 없다. 서비스가 돌려줄 타입이 application에 있어야 하기 때문이다. 그래서 선택지는 타입을 하나 더 만드느냐뿐이다.

요청과 다르게 정한 이유는 의존 방향이다. 요청 DTO를 서비스가 받으면 application이 `presentation`을 참조한다. 응답은 `presentation`이 application 타입을 쓰는 허용된 방향이다. 도메인 객체와 조회 결과를 응답 모양으로 바꾸는 일도 application의 조립 클래스가 이미 한다.

## 결과

- 응답 타입이 하나라 변환 코드가 없다.
- JSON 필드 이름이 application 타입에 묶인다. `*Response`의 필드 이름을 바꾸면 공개 API가 바뀐다.
- 응답 필드에 `@Schema` 설명을 달 수 없다. 응답 예시는 `presentation/api`의 `*Examples`로 문서화한다.
- 응답 타입 3개를 다른 모듈이 쓴다. 한 화면의 응답 모양을 바꾸면 그 모듈이 영향을 받는다.
- `presentation`에 `Response`로 끝나는 타입이 없는지, `presentation` 밖에서 OpenAPI 애너테이션을 쓰지 않는지는 [패키지 배치 테스트](../../src/test/java/com/oinkoink/architecture/PackagePlacementRulesTest.java)가 검사한다.

## 재검토 조건

- 한 서비스 결과를 API마다 다른 모양으로 내보내야 할 때
- 응답 필드 단위의 OpenAPI 설명이 필요해질 때
- 다른 모듈이 쓰는 응답 타입의 변경이 그 모듈을 자주 깨뜨릴 때
