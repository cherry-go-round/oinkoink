# ADR 0002: 공개 API 성공 응답을 Controller에서 명시적으로 래핑

- 상태: Accepted
- 날짜: 2026-10-31
- 관련 티켓: [S15P31A303-53](https://ssafy.atlassian.net/browse/S15P31A303-53)
- 대체 관계: 없음. ADR 0001의 Python 계약과 구체 Client 의존 결정은 유지한다.

## 배경

공개 API에 공통 응답 형식을 적용하면서 성공 응답을 만드는 위치와 방식을 정해야 한다. Controller가 직접 감싸는 방법과 ResponseBodyAdvice가 반환값을 자동으로 감싸는 방법을 비교한다. Actuator 응답과 Python 연동 계약은 기존 형식을 유지해야 한다.

## 결정

공개 API의 Controller가 `ApiResponse.success(result)`를 호출하고 반환 타입에 `ApiResponse<T>`를 명시한다. ResponseBodyAdvice를 이용한 성공 응답 자동 래핑은 도입하지 않는다. 래핑은 HTTP 응답을 만드는 지점에만 적용한다.

응답 필드·업무 상태·예외 처리 책임·로깅 정책의 사용 규칙은 [백엔드 README](../../README.md#공통-api-응답예외-처리)에서 관리한다.

## 검토한 대안과 이유

| 대안 | 검토 결과 |
| --- | --- |
| Controller의 명시적 래핑 | 공개 계약과 적용 지점이 반환 타입에 보이고 Actuator·외부 계약에 영향이 없어 선택했다. 새 Controller 작성 시 래핑을 지켜야 한다. |
| ResponseBodyAdvice 자동 래핑 | Controller 반복은 줄지만 적용 제외 조건과 이중 래핑 방지, 문서화·반환 타입 불일치 비용이 생겨 도입하지 않는다. |

## 결과

응답 래핑 여부가 Controller의 코드와 반환 타입에 드러나고, Actuator·외부 연동을 위한 자동 래핑 제외 조건이 필요하지 않다. application 결과 DTO에도 HTTP 래퍼가 전파되지 않는다.

대신 각 Controller에 래핑 코드가 반복되고, 신규 API에서 적용을 빠뜨릴 수 있다. 이 비용을 수용하며 코드 리뷰와 HTTP 응답 테스트에서 확인한다.

공통 응답 적용으로 기존 공개 판정 응답의 필드가 data 아래로 이동하므로 소비자는 읽기 위치를 맞춰야 한다. 이는 자동·명시적 방식 모두에서 발생하는 계약 변경 비용이다.

## 재검토 조건

- 공개 API가 늘어 명시적 래핑 누락이나 반복 코드가 실제 문제로 반복된다.
- 파일 다운로드·스트리밍 등 공통 래퍼를 적용하기 어려운 공개 응답이 추가되어 적용 기준을 다시 정해야 한다.
