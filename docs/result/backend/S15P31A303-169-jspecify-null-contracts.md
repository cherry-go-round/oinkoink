# S15P31A303-169 — JSpecify 기반 null 계약 단계적 적용

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-169
- 브랜치: `chore/S15P31A303-169-jspecify-null-contracts`
- 계획서: [구현 계획](../../plan/backend/S15P31A303-169-jspecify-null-contracts.md)
- 한 줄 요약: 공통 응답·예외 및 판정 application DTO의 null 계약을 표시하고, 세 패키지를 NullAway로 검사한다. 전체 114개 테스트는 일회성 로컬 agent 우회를 사용한 실행에서 통과했다.

## 2. 구조

- 세 패키지에 개별 package-info.java를 추가했다: global.response, global.error, domain.judgment.application.dto.response. 하위 패키지로 자동 전파된다고 가정하지 않는다.
- build.gradle에 JSpecify 직접 의존성과 Error Prone/NullAway main 컴파일 검사를 연결했다. 테스트 컴파일의 정적 분석은 비활성화한다.
- 백엔드 README에 nullable 배열·컬렉션·제네릭 사용, 분석·확장 기준과 보장 범위를 기록했다.
- [ADR 0004](../../../backend/docs/adr/0004-jspecify-nullness-checking.md)에 IDE 검사와 빌드 검사의 대안·선택·비용을 기록하고 ADR 목록에 연결했다. 계획 승인에 따라 Accepted다.

## 3. 코드

- ApiResponse는 `<T extends @Nullable Object>`와 `@Nullable T data`, nullable error로 성공·실패·데이터 없는 성공을 표현한다. 팩터리도 nullable 타입 인자와 null 데이터를 허용하며 기존 NON_NULL 직렬화 정책을 유지한다.
- GlobalExceptionHandler는 Spring Framework 7.0.10의 상위 소스와 대조해 nullable body와 nullable ResponseEntity 반환을 명시했다. 이를 전달하는 재정의 메서드·예외 처리 메서드도 같은 계약이다. 응답 객체를 지역 변수로 한 번 읽고 기존 committed 분기를 유지한다.
- InputError의 검증 코드 배열은 배열 자체만 nullable이다. Spring MessageSourceResolvable.getCodes()의 원소 계약에 맞춰 원소는 non-null로 둔다. ApiError.errors는 기존처럼 non-null 빈 목록이 허용되므로 별도 Nullable을 붙이지 않았다.
- NoticeJudgmentResponse/Summary의 상태별 결과·실패 사유·이전 기준·시각·신청일 기준 값, ConditionLine의 선택 label, TrackJudgment의 식별·결과·모집단위·사유·순위와 TrackView의 상태별 선택 값을 표시했다. 기존 팩터리에서 null을 받거나 반환하는 위치도 함께 표시했다.
- URL·HTTP 상태·JSON 필드와 포함 애너테이션, Python 계약·판정·기록 저장 코드는 변경하지 않았다. 기존 null을 기본값으로 바꾸거나 런타임 검증을 새로 추가하지 않았다.
- GlobalExceptionHandlerTest에 데이터 없는 성공의 data/error 생략과 이미 전송된 응답에서 null 반환·추가 본문/로그 없음의 두 회귀 테스트를 추가했다. 기존 판정·저장·HTTP 회귀 테스트는 그대로 사용했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat dependencyInsight --dependency jspecify --configuration compileClasspath` | 성공. Boot BOM에서 JSpecify 1.0.1, Spring Framework 7.0.10 확인. JSpecify는 직접 의존성으로 명시하고 버전은 BOM에 맡겼다. |
| `.\gradlew.bat compileJava` | Java 25·Gradle 9.8.2에서 Error Prone 플러그인 5.1.1 / Error Prone 2.51.0 / NullAway 0.14.3 조합 성공. |
| 임시 NullnessProbe 추가 후 `.\gradlew.bat compileJava` | 의도한 실패. ApiResponse.data 역참조, NoticeJudgmentSummary.unitCountLabel 역참조, List의 nullable String 원소를 non-null String 원소로 축소하는 반환을 NullAway가 3건 모두 차단했다. nullable ApiResponse 타입 인자와 success(null)에는 오류가 없었다. 임시 소스와 클래스가 남지 않은 것을 확인했다. |
| `.\gradlew.bat build` | 최초 일반 실행 실패. JAR 생성과 Checkstyle은 성공했으나 Mockito 동적 agent가 한글 사용자 경로의 byte-buddy-agent JAR를 열지 못했다. 총 114개 중 42개 실패: 기록 19, 서비스 17, Controller 6. 공통 예외 14개와 조립 9개 등 나머지 72개 성공. |
| `.\gradlew.bat --init-script build/verification/mockito-agent.init.gradle build` | 성공(29초). 아래 일회성 agent 우회로 전체 114개 테스트 통과, 실패·오류·생략 0. NullAway main 컴파일, JAR 생성, Checkstyle main/test도 성공. |
| JUnit XML·Checkstyle XML 확인 | 13개 테스트 스위트, 114개 테스트, 실패·오류·생략 0. 스타일 위반 0. 서비스·기록·Controller·DB/Flyway 회귀 포함. |
| `git diff --check` 및 diff 검토 | 성공. 공개 계약·무관한 설정·비밀값 변경 없음. 신규 문서의 상대 링크와 대상 파일 존재를 확인했다. |
| 검증 후 `git fetch origin`, `git rev-list --left-right --count HEAD...origin/develop` | 성공, 0/0. 기준 develop `8f24c1b75d9b7a45de1d821daa26568e710c5612`와 같아 추가 rebase가 필요하지 않았다. |

### 로컬 agent 우회와 한계

기존 캐시의 Mockito 5.23.0 JAR를 ASCII 경로인 backend/build/verification/mockito-agent.jar로 복사했다. 같은 디렉터리에 아래 임시 init script를 생성해 test JVM에만 적용했다. build/는 Git에서 제외되며 두 파일은 커밋 대상이 아니다. 저장소의 Mockito agent·CI 설정은 수정하지 않았다.

```groovy
allprojects {
  tasks.withType(Test).configureEach {
    jvmArgs "-javaagent:${project.layout.buildDirectory.file('verification/mockito-agent.jar').get().asFile.absolutePath}"
  }
}
```

일반 build가 이 PC에서 바로 성공한다고 기록하지 않는다. Mockito 동적 agent의 로컬 경로 문제는 별도 후속 범위이며, 위 일회성 실행이 전체 회귀 결과의 조건이다. CI는 이번 작업에서 실행하지 않았다.

분석은 OnlyNullMarked=true, Spring Contract 연동, JSpecifyMode=true로 실행했다. JSpecifyExperimental은 사용하지 않았다. 테스트·미표시 application 코드·JPA·외부 DTO 내부와 역직렬화 데이터 전체를 정적으로 보장하지 않으며, 제네릭 추론/클래스 구현의 일부는 도구의 미지원 영역이다.

- 생략·실행 불가 항목과 이유: IDE 수동 검사와 원격 CI는 실행하지 않았다. 승인된 빌드 분석 방식을 사용했다. 일반 로컬 build의 Mockito 문제를 고치는 설정 변경은 티켓 범위 밖이다.
- 최신 기준 브랜치 반영 여부: 검증 후 fetch 기준 HEAD와 origin/develop 동일. 실제 push/MR 전 원격 변경이 생기면 다시 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 전체 빌드·테스트의 성공에는 위 일회성 로컬 agent 우회 조건이 있다.
- 남은 작업·위험: 일반 로컬 build의 Mockito agent 경로 문제, 미표시 패키지 및 외부 데이터의 분석 한계. 팀 공용 코드 변경이므로 실제 머지에는 담당자 승인이 필요하다.
- 전달 상태: 구현·검증·문서 작성 완료. 사용자가 단위별 커밋을 승인했다. 아래 목록을 개별 stage하고 status/cached diff 확인 후 세 커밋으로 기록한다. 이 문서는 커밋 직전의 검증과 승인 범위를 기록한다. push·MR·머지는 아직 수행하지 않으며 Jira는 진행 중을 유지한다. push/MR은 별도 승인, 머지는 사람이 한다.
- 후속 요청 반영: backend/AGENTS.md에 향후 JSpecify 작성·확장·검증 규칙을 추가했다. 상세 문법은 README, 설계 근거는 ADR을 참조해 중복을 줄였다. 추가 변경은 문서 전용이어서 애플리케이션 검사를 반복하지 않고 링크·내용·diff를 검토했다.

### 승인된 단위별 커밋

개별 add 대상은 저장소 루트 기준, 총 19개다. 기존 제안 파일 18개를 목적별로 나누고 사용자 요청의 AGENTS.md를 추가했다.

1. `chore: [S15P31A303-169] NullAway 기반 null 계약 검사 구성`

- `backend/build.gradle`

2. `refactor: [S15P31A303-169] 공통 응답과 판정 DTO null 계약 명시`

- `backend/src/main/java/com/oinkoink/global/response/package-info.java`
- `backend/src/main/java/com/oinkoink/global/response/ApiResponse.java`
- `backend/src/main/java/com/oinkoink/global/error/package-info.java`
- `backend/src/main/java/com/oinkoink/global/error/GlobalExceptionHandler.java`
- `backend/src/main/java/com/oinkoink/global/error/InputError.java`
- `backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/ConditionLine.java`
- `backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/NoticeJudgmentResponse.java`
- `backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/NoticeJudgmentSummary.java`
- `backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/TrackJudgment.java`
- `backend/src/main/java/com/oinkoink/domain/judgment/application/dto/response/TrackView.java`
- `backend/src/test/java/com/oinkoink/global/error/GlobalExceptionHandlerTest.java`

3. `docs: [S15P31A303-169] JSpecify 적용 지침과 검증 결과 기록`

- `backend/AGENTS.md`
- `backend/README.md`
- `backend/docs/adr/0004-jspecify-nullness-checking.md`
- `backend/docs/adr/README.md`
- `docs/plan/backend/S15P31A303-169-jspecify-null-contracts.md`
- `docs/result/backend/S15P31A303-169-jspecify-null-contracts.md`

## 후속 문서 정리 — 2026-10-31

### 구조·변경

사용자가 공식 가이드 비교에서 제안한 네 가지 정리를 승인했다. backend/AGENTS.md에는 ADR 조회·작성 조건과 상세 문서 참조를 남겼다. ADR 상태·작성 항목·이력 보존 규칙은 backend/docs/adr/README.md의 운영 규칙으로 이동했다. 판정 application DTO와 외부 계약 타입, 기존 404 예외의 호환성 규칙은 판정 모듈 README로 이동하고 모듈 변경 시 읽도록 연결했다.

Java 코드·빌드 설정을 변경하기 전 README의 검사 명령과 테스트 조건을 읽도록 진입점을 추가했다. docs/agents-guide.md의 역할 표와 빌드 도구 미확정 설명을 현재 문서·설정 참조로 정정했다. 루트 승인 절차, JSpecify 적용 기준과 기존 결정의 의미는 유지했다. 새 AGENTS나 설계 결정은 추가하지 않았다.

### 문서 검증

- 변경한 여섯 문서의 로컬 Markdown 링크 대상과 헤딩을 검사하는 PowerShell 스크립트 실행: 24개 모두 성공.
- `git diff --check`: 성공. 이동 전후 diff에서 ADR의 상태·이력 규칙과 판정 호환성 규칙 보존 확인.
- backend/AGENTS.md: 86줄 유지, 8,173바이트에서 7,339바이트로 834바이트(약 10.2%) 감소. 검사 참조 섹션을 추가해 줄 수는 같지만 상시 상세 지침은 줄였다.
- 애플리케이션 검사 생략: 문서만 변경했으며 이전 코드·빌드 설정·테스트를 변경하지 않았다. 이번 문서 수정에 대해 새 빌드 성공을 주장하지 않는다.
- 새 세션의 Codex/Claude 자동 로딩 실험은 수행하지 않았다. 파일 계층·참조·규칙 보존만 검증했다.

### 전달·커밋 확인

선행 작업은 3222c89(빌드 검사), 2844f66(null 계약·회귀), 4b73bd8(사용 지침·설계·결과)로 커밋되어 있다. 이번 후속 문서 여섯 개는 미stage·미커밋이며, push/MR/머지는 수행하지 않았다. 미충족 후속 문서 기준은 없다.

커밋 제안: `docs: [S15P31A303-169] 에이전트 지침의 상세 규칙과 참조 정리`

개별 add 대상(저장소 루트 기준):

- `backend/AGENTS.md`
- `backend/docs/adr/README.md`
- `backend/src/main/java/com/oinkoink/domain/judgment/README.md`
- `docs/agents-guide.md`
- `docs/plan/backend/S15P31A303-169-jspecify-null-contracts.md`
- `docs/result/backend/S15P31A303-169-jspecify-null-contracts.md`

사용자가 이번 변경의 커밋을 확인하면 위 파일만 개별 stage하고 status/cached diff를 검토한다. 이전 단위별 커밋 승인을 이 후속 범위의 자동 승인으로 확대하지 않는다.
