# ADR 0004: 표시한 패키지의 JSpecify 계약을 NullAway로 검사

- 상태: Accepted
- 날짜: 2026-10-31
- 관련 티켓: [S15P31A303-169](https://ssafy.atlassian.net/browse/S15P31A303-169)
- 대체 관계: ADR 0001~0003의 의존·응답·오류 계약을 유지한다. Error Prone 검사 범위는 [ADR 0011](0011-java-time-default-zone-check.md)이 일부 바꾼다.

## 배경

공통 응답·예외 처리와 판정 application 결과 DTO는 상태에 따라 null을 사용한다. 기존 동작을 유지하면서 의도된 부재와 잘못된 역참조를 구분해야 한다. 일반 javac는 JSpecify 계약 위반을 차단하지 않는다. 팀과 CI에서 재현할 분석 방식을 선택해야 한다.

## 결정

사용자가 2026-10-31 승인한 계획에 따라 세 패키지(global.response, global.error, judgment.application.dto.response)에 개별 package-info.java로 NullMarked를 선언한다. 기본 non-null에 Nullable 예외를 표현하고, 배열 자체·원소·타입 변수의 계약을 구분한다. 정확한 적용·확장 규칙은 [백엔드 README](../../README.md#null-계약과-정적-검사)에 둔다.

main 컴파일에서 Gradle Error Prone 플러그인 5.1.1, Error Prone 2.51.0, NullAway 0.14.3을 사용한다. OnlyNullMarked와 Spring Contract 연동을 활성화하고, 제네릭 계약 확인을 위해 JSpecifyMode도 활성화한다. 다른 Error Prone 검사와 JSpecifyExperimental, 테스트 컴파일 분석은 비활성화한다. JSpecify는 직접 implementation 의존성으로 선언하고 Boot BOM의 버전을 사용한다.

기존 assemble/test의 main 컴파일에 검사를 연결하며 별도 CI job은 만들지 않는다. API·JSON 포함 정책·DB·업무 규칙을 바꾸거나 null을 임의 기본값으로 대체하지 않는다.

## 검토한 대안과 이유

| 대안 | 판단 |
| --- | --- |
| IDE 검사만 사용 | 빌드 의존성은 줄지만 개발자별 IDE 버전·설정 차이와 CI에서의 누락이 남는다. 현재 설치된 IntelliJ 2024.3만으로 Java 25 분석 성공을 보장할 수 없어 선택하지 않는다. |
| NullAway 기본 모드만 사용 | Spring이 권장하는 첫 단계이고 설정이 단순하지만 이번 제네릭 타입 사용의 검사 범위를 충분히 다루지 못한다. |
| NullAway JSpecifyMode를 제한된 패키지에 적용 | 컴파일에서 계약 위반을 차단하고 제네릭 null 사용도 확인할 수 있어 선택한다. 미지원 영역과 도구 호환성 비용을 수용한다. |
| 모든 패키지 또는 Error Prone 전체 검사 활성화 | 초기 범위를 넘어 JPA·외부 DTO·무관한 코드 변경을 유발할 수 있어 제외한다. |

## 결과

동일한 Gradle 명령으로 로컬과 CI에서 표시한 패키지를 검사한다. 실제 Java 25 컴파일 및 임시 오류 주입으로 nullable 역참조와 nullable 제네릭 원소의 축소를 차단하는지 확인한다. 검사 결과는 티켓 결과 문서에 기록한다.

플러그인·분석기 의존성과 컴파일 비용이 늘고 JDK·Gradle·분석기의 버전 호환성을 관리해야 한다. 테스트 및 미표시 패키지 본문은 분석하지 않는다. 외부 DTO의 미지정 nullness와 데이터 역직렬화 내용은 분석으로 보장하지 못한다. JSpecifyMode는 일부 제네릭 추론·구현 검사에 한계가 있으므로 회귀 테스트와 계약 검토를 병행한다. 일괄 경고 억제는 추가하지 않는다.

## 재검토 조건

- Java·Gradle·Spring·분석기 업데이트로 호환성이나 오탐이 발생한다.
- JSpecifyMode의 미지원 기능이나 컴파일 비용이 실제 개발을 방해한다.
- JPA·외부 DTO·서비스/조립 코드로 확장할 때 생성·복원·역직렬화 계약이 구체화된다.
- 분석 범위를 늘리거나 테스트 컴파일까지 강제할 필요가 생긴다.

## 참고 자료

- [Spring null-safety](https://docs.spring.io/spring-framework/reference/core/null-safety.html): OnlyNullMarked, Spring Contract와 단계적 JSpecifyMode 적용.
- [JSpecify 적용 가이드](https://jspecify.dev/docs/applying/): 패키지별 도입과 nullable 타입 변수 상한.
- [NullAway JSpecify 지원](https://github.com/uber/NullAway/wiki/JSpecify-Support): JDK 요구 사항과 미지원 영역.
- [Gradle Error Prone 플러그인](https://github.com/tbroyer/gradle-errorprone-plugin): 컴파일러 통합과 버전 호환성.
