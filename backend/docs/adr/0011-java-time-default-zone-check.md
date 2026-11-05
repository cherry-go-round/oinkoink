# ADR 0011: 시간대 없는 now()를 Error Prone으로 main·test에서 막음

- 상태: Accepted
- 날짜: 2026-11-05
- 관련 티켓: [S15P31A303-427](https://ssafy.atlassian.net/browse/S15P31A303-427)
- 대체 관계: [ADR 0004](0004-jspecify-nullness-checking.md)의 "다른 Error Prone 검사와 테스트 컴파일 분석은 비활성화한다"를 이 검사에 한해 바꾼다. NullAway 결정은 그대로다.

## 배경

서비스의 날짜 판단은 KST가 기준이다. 시간대 없는 `LocalDate.now()` 같은 호출은 시스템 기본 시간대를 쓰므로, 운영(`TZ=Asia/Seoul`)에서는 맞고 시스템 시간대가 UTC인 CI·로컬에서만 틀린다. S15P31A303-449의 문제도 테스트 코드에서 이렇게 드러났다. 재발을 막으려면 제품 코드와 테스트 코드를 모두 검사해야 한다.

## 결정

사용자가 승인한 계획에 따라 Error Prone의 `JavaTimeDefaultTimeZone`을 `compileJava`와 `compileTestJava`에서 오류로 켠다. `compileTestJava`는 `disableAllChecks`로 다른 검사를 끈 채 이 검사만 켠다. 테스트의 NullAway는 계속 꺼져 있다.

`Instant.now()`처럼 시간대와 무관한 호출과 `LocalDate.now(zone)`처럼 시간대를 명시한 호출은 검사 대상이 아니다.

## 검토한 대안과 이유

- ArchUnit: 코딩 규칙도 다룰 수 있고 이미 쓰고 있다. 다만 대상 API 목록을 직접 써야 하고, 테스트 코드를 보려면 별도 분석 클래스가 필요하며, 테스트를 실행해야 실패를 안다.
- forbidden-apis: 같은 대상을 바이트코드에서 막는다. 새 Gradle 플러그인이 필요하고, 번들 `jdk-unsafe`는 시간 외 항목도 함께 막으므로 목록을 따로 관리해야 한다.
- Checkstyle: main·test를 이미 검사한다. 문자열 정규식이라 타입을 모른다.

## 결과

시간대 없는 `now()`가 작성 시점의 컴파일에서 실패한다. 대상 API 목록은 Error Prone이 관리한다. 테스트 컴파일에 Error Prone이 다시 연결되어 컴파일 비용이 늘어나는 것을 수용한다. `LocalDate.now(zone)`처럼 Clock을 거치지 않는 호출은 날짜가 틀어지지 않으므로 막지 않고, `backend/AGENTS.md`의 규칙으로만 다룬다.

## 재검토 조건

- 테스트 컴파일 비용이 실제 개발을 방해한다.
- SonarQube 등 다른 정적 분석을 도입해 같은 규칙을 차단 단계에서 맡긴다.
- Clock을 거치지 않는 호출까지 강제할 필요가 생긴다.

## 참고 자료

- [Error Prone JavaTimeDefaultTimeZone](https://errorprone.info/bugpattern/JavaTimeDefaultTimeZone): 검사 대상과 이유.
- [ArchUnit GeneralCodingRules](https://www.javadoc.io/static/com.tngtech.archunit/archunit/1.2.1/com/tngtech/archunit/library/GeneralCodingRules.html): ArchUnit의 코딩 규칙.
- [forbidden-apis Gradle 플러그인](https://plugins.gradle.org/plugin/de.thetaphi.forbiddenapis): 바이트코드 기반 API 금지.
