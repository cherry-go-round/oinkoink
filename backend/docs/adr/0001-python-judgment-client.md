# ADR 0001: Python 판정 API에 구체 Client 직접 사용

- 상태: Accepted
- 날짜: 2026-10-30
- 관련 티켓: [S15P31A303-156](https://ssafy.atlassian.net/browse/S15P31A303-156)
- 대체 관계: 없음

## 배경

백엔드는 업무별 모듈 내부에 presentation·application·domain·infrastructure 계층을 둔다. 이번 패키지 정리에서는 헥사고날 아키텍처를 도입하지 않기로 했다. 기존 API·저장 동작과 Python 판정 API 계약을 보존한다.

판정 엔진 호출 구현은 현재 `JudgmentClient` 하나다. HTTP 호출은 이 클래스에 모여 있으며 사용 사례 테스트에서는 해당 클래스를 mock으로 대체한다. Application은 현재 Python 계약 DTO에도 의존한다. Client 인터페이스 하나를 추가하는 것만으로 이 계약 의존까지 제거되지는 않는다.

## 결정

`NoticeJudgmentService`가 구체 `JudgmentClient`를 주입받아 직접 사용한다. Client와 외부 계약 DTO는 `judgment/infrastructure/client` 및 그 하위에, 전용 설정은 `judgment/infrastructure/config`에 둔다.

현재 호출만 위임하는 인터페이스·어댑터와 내부 전용 요청·응답 모델을 추가하지 않는다. 이 결정은 현재 Python 판정 연동에 적용한다. 다른 외부 연동이나 Repository의 추상화 위치를 일괄 결정하지 않는다.

## 검토한 대안과 이유

| 대안 | 검토 결과 |
| --- | --- |
| 구체 Client 직접 사용 | 기존 동작과 테스트 방식을 유지하면서 호출 책임을 한곳에 모을 수 있어 선택했다. |
| 같은 메서드의 Client 인터페이스 추가 | 구현이 하나이고 구체 클래스도 mock으로 대체할 수 있다. 현재 계약 DTO 의존을 유지하면 얻는 분리 효과가 작아 보류했다. |
| Application 소유 포트·내부 모델과 Infrastructure 어댑터 도입 | 사용 사례를 Python 계약으로부터 분리할 수 있지만 추가 모델·변환·계약 설계가 필요하다. 현재 패키지 정리 범위에서는 도입하지 않는다. |

헥사고날을 도입하지 않는다고 인터페이스 사용이 금지되는 것은 아니다. 실제로 필요한 경계와 대체 가능성이 생기면 별도로 판단한다.

## 결과

호출 경로와 코드 구조를 단순하게 유지하며, 기존 테스트의 대체 방식도 그대로 사용할 수 있다. HTTP 연동 구현은 Infrastructure 안에서 찾을 수 있다.

Application은 구체 Infrastructure 클래스 및 Python 계약 타입에 결합된다. Python 계약 변경이 사용 사례·결과 조립 코드까지 전파될 수 있으며, 패키지 분리 자체가 이 결합을 없애주지는 않는다. 현재는 이 비용을 수용한다.

## 재검토 조건

- 다른 판정 엔진이나 실제로 교체 가능한 호출 구현이 필요해진다.
- Python 계약 변경이 Application 여러 곳으로 반복 전파된다.
- 사용 사례가 외부 계약과 독립된 입력·결과 모델을 가져야 할 요구가 생긴다.

조건이 발생하면 포트·어댑터와 내부 모델의 필요성을 새 ADR에서 검토한다. 구현이 하나라는 이유만으로 이 결정을 영구 유지하지 않는다.
