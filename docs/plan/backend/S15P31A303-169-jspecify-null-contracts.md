# S15P31A303-169 — JSpecify 기반 null 계약 단계적 적용

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-169
- 브랜치: `chore/S15P31A303-169-jspecify-null-contracts`
- 작업 크기: 큼. 공통 계약과 빌드 정적 검사 설정을 다룬다.
- 기준: `origin/develop`의 `8f24c1b`. 선행 S15P31A303-53의 실제 머지를 확인했다. 작업 시작 시 기존 변경은 없었다.
- 완료 기준:
  - [ ] 공통 응답·예외 처리 및 내부 application DTO의 적용 패키지와 null 계약을 명시한다.
  - [ ] 대상 패키지에 `@NullMarked`, 의도된 null 위치와 제네릭 사용에 `@Nullable`을 적용한다.
  - [ ] Spring 재정의 계약을 유지하고 선택한 분석 도구에서 확인한 위반을 해결한다.
  - [ ] URL·HTTP 상태·JSON 필드·null/생략 의미·판정 및 저장 동작을 보존한다.
  - [ ] 관련 회귀 테스트·전체 빌드·Checkstyle 결과와 분석의 한계를 기록한다.
  - [ ] README에 적용·검사·제외 및 후속 확장 규칙을 남긴다.

## 왜 필요한가

현재 공통 응답은 성공·실패에 따라 data 또는 error가 null이고, 판정 DTO는 상태별 선택 필드가 null이다. 전역 예외 처리기는 이미 전송된 응답에서 null을 반환한다. 이 계약을 타입에 표현하고 재현 가능한 빌드 검사로 확인한다. 일반 javac의 컴파일 성공을 null 안전성 검증으로 간주하지 않는다.

## 할 일 — 파일 단위

아래 경로는 별도 표시가 없으면 backend/ 기준이다.

### 적용 패키지와 타입 계약

다음 세 패키지에만 `package-info.java`를 추가한다. `@NullMarked`는 하위 패키지로 전파되지 않으므로 상위 global/application 패키지를 표시하는 것으로 대체하지 않는다.

- `src/main/java/com/oinkoink/global/response/package-info.java`
- `src/main/java/com/oinkoink/global/error/package-info.java`
- `src/main/java/com/oinkoink/domain/judgment/application/dto/response/package-info.java`

변경할 기존 소스:

- `src/main/java/com/oinkoink/global/response/ApiResponse.java`: data와 error의 부재를 표현한다. `success(null)`과 실패 응답의 빈 data를 보존하며 타입 변수의 nullable 상한, `@Nullable T`, `Void` 및 팩터리 메서드의 타입 추론을 함께 확인한다. 기존 호출자의 소스 호환성과 JSON NON_NULL 정책을 유지한다.
- `src/main/java/com/oinkoink/global/error/GlobalExceptionHandler.java`: `handleExceptionInternal`의 nullable body·반환값과 이를 반환하는 재정의/처리 메서드의 계약을 맞춘다. Spring 상위 메서드는 실제 해석된 Framework 버전의 소스/계약과 대조한다. 분석기가 반복 getter의 null 검사를 인식하지 못하면 지역 변수로 한 번 읽는 최소 변경만 한다.
- `src/main/java/com/oinkoink/global/error/InputError.java`: 검증 코드 배열의 null 허용을 `String @Nullable []`처럼 배열 자체의 계약으로 표현한다. 원소의 null 허용 여부는 Spring 호출 계약을 확인해 구분한다.
- `src/main/java/com/oinkoink/global/error/ApiError.java`: code/message/errors의 기존 생성·사용을 확인한다. 현재 내부 팩터리는 오류 목록 부재를 빈 목록으로 표현하므로 JSON 생략만을 이유로 errors를 nullable로 만들지 않는다.
- `src/main/java/com/oinkoink/domain/judgment/application/dto/response/NoticeJudgmentResponse.java`: failureReason, notice, unitCountLabel, tracks, fieldsToAsk, previousBasisLabel, judgedAt, usesApplyDate의 상태별 null과 관련 팩터리 인자·반환 계약을 표현한다.
- `src/main/java/com/oinkoink/domain/judgment/application/dto/response/NoticeJudgmentSummary.java`: 상태별 선택 필드, `judged`의 nullable tracksSummary 인자를 표현한다.
- `src/main/java/com/oinkoink/domain/judgment/application/dto/response/ConditionLine.java`: 외부 display가 없을 때의 subjectLabel/sourceLabel 부재를 표현한다.
- `src/main/java/com/oinkoink/domain/judgment/application/dto/response/TrackJudgment.java`: 식별·판정·대표 모집단위·사유·순위의 실제 부재 가능성을 외부 계약과 조립 코드에 대조한다. 기존에 항상 채우는 fieldsToAsk/view까지 임의로 nullable로 넓히지 않는다.
- `src/main/java/com/oinkoink/domain/judgment/application/dto/response/TrackView.java`: 상태에 따라 비는 headline/summary/metConditions/askCount/reviewReason/unmetCondition/otherRankHint를 표시한다.
- 같은 패키지의 `JudgmentStatus`·`JudgmentFailureReason`, global/error의 `ErrorCode`·`ApiErrorLogger`도 패키지 기본 계약의 적용 대상이다. 조사에서 확인한 계약 위반만 최소 수정한다.

### 의존성·정적 검사 제안

- `build.gradle`: JSpecify를 직접 사용하는 의존성으로 명시한다. Boot BOM 관리 여부와 실제 dependencyInsight를 확인해 버전 선언을 결정한다.
- `build.gradle`: `net.ltgt.errorprone` 플러그인과 Error Prone·NullAway의 고정 버전을 추가한다. 일반 Error Prone 검사는 끄고 NullAway만 오류로 처리한다. `OnlyNullMarked=true`, `CustomContractAnnotations=org.springframework.lang.Contract`, `JSpecifyMode=true`를 사용한다. 실험 옵션의 추가 일괄 활성화는 하지 않는다.
- 분석은 main 컴파일의 위 세 패키지를 중심으로 수행하고 테스트 컴파일에서는 비활성화한다. 미표시 패키지 본문·외부 DTO·JPA는 이번 null 분석의 보장 범위가 아니다.
- Java 25·Gradle 9.8.2와의 호환성은 고정한 조합을 실제 컴파일해 확인한다. 설치된 IntelliJ 2024.3.2.2만으로 Java 25 분석을 검증했다고 주장하지 않는다. 의존성 추가·컴파일러 통합 및 빌드 시간 증가를 수용하는 안이다.
- 기존 CI의 assemble/test가 main 컴파일을 실행하므로 같은 분석을 실행한다. 루트 `.gitlab-ci.yml`이나 CI job을 추가 변경하지 않는다.
- `docs/adr/0004-jspecify-nullness-checking.md`, `docs/adr/README.md`: IDE 검사만 수행하는 대안과 빌드 검사 도입의 선택·범위·비용·재검토 조건을 기록한다. 이 계획의 사용자 확인 전에는 결정이 승인되었다고 기록하지 않는다.

### 문서·회귀 확인

- `README.md`: 세 적용 패키지, 새 패키지마다 필요한 package-info, nullable 배열/컬렉션/타입 변수 사용법, Bean Validation과의 역할 차이, 분석 실행 방법과 한계를 기록한다.
- `src/test/java/com/oinkoink/global/error/GlobalExceptionHandlerTest.java`: 기존 HTTP·오류·민감값 비노출 검증을 재사용하고, 부족한 경우에만 이미 전송된 응답의 null 반환 회귀 검증을 보완한다.
- `src/test/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentControllerTest.java`: 성공/실패 래퍼와 판정 결과의 null/생략 정책 검증을 재사용·보완한다. 성공 데이터 없는 응답의 기존 생략 정책도 확인한다.
- `src/test/java/com/oinkoink/domain/judgment/application/TrackJudgmentAssemblerTest.java`, `NoticeJudgmentServiceTest.java`, `NoticeJudgmentRecordTest.java`: 상태별 선택 필드·이전 결과·저장 재사용 동작의 기존 회귀 검증을 재사용한다. 단순 애너테이션 존재를 복제하는 테스트는 만들지 않는다.
- 저장소 루트 `docs/result/backend/S15P31A303-169-jspecify-null-contracts.md`: 실제 검사와 한계·미충족 기준·전달 상태를 기록한다.

## 검증 — 단계 → 확인 방법

1. 의존성 확인 → `.\gradlew.bat dependencyInsight --dependency jspecify --configuration compileClasspath`로 해석된 버전과 경로를 확인한다.
2. 정적 분석 → main 컴파일에서 NullAway 실행을 확인한다. 임시 null 오용을 대상 코드에 넣어 컴파일이 실패하는지 확인하고 즉시 원복한다. 제네릭 nullable 타입과 Spring override 계약도 검토한다. 이 확인을 위한 잘못된 코드를 커밋하지 않는다.
3. 회귀·전체 검사 → `.\gradlew.bat build` 한 번으로 테스트·assemble·Checkstyle을 실행한다. Docker와 테스트용 PostgreSQL이 필요하다. 실패나 코드 변경이 있으면 영향받는 검사만 재실행한다.
4. 계약 확인 → 기존 응답 테스트에서 상태별 필드와 JSON null/생략, 4xx/5xx·표준 헤더·이미 전송된 응답 처리, 판정 기록 재사용이 유지되는지 확인한다.
5. 변경 검토 → `git diff --check`와 diff 검토, 문서 링크 확인. 실제 실행하지 못한 검사는 사유와 함께 결과에 남긴다.
6. 최신 develop 반영 → MR 전 원격 변경 여부를 확인한다. 미커밋 상태에서 임의 stash/임시 커밋을 만들지 않고 승인 절차에 맞춰 rebase 후 필요한 검사를 한다.

## 하지 않을 것

- JPA Entity·Python 계약 DTO·전체 application 서비스/조립 클래스의 패키지 일괄 표시.
- URL·상태·JSON·DB 스키마·판정·저장 규칙 변경, Bean Validation 대체.
- null을 지우기 위한 임의 기본값·빈 객체·새 Optional 계약 도입.
- Mockito agent 설정, 무관한 리팩터링, 모든 타입의 반복적인 @NonNull 선언.
- 기존 티켓 Blocks 관계의 재정리. 티켓 본문에 이전 작업에서 남은 연결이라고 명시되어 있어 별도 정리 대상으로 남긴다.
- 사용자 확인 전 구현, 커밋·push·MR, AI 머지.

## 열린 질문

- 제안한 세 패키지 범위와 NullAway 빌드 검사 도입을 함께 승인받는다. 호환성이나 JSpecifyMode의 분석 제약으로 이 구성을 유지할 수 없으면 계획을 수정해 다시 확인받는다. IDE 수동 검사만으로 임의 전환하지 않는다.

## 판단 근거

- [Spring null-safety](https://docs.spring.io/spring-framework/reference/core/null-safety.html): OnlyNullMarked·Spring Contract 연동, JSpecifyMode의 단계적 도입과 제네릭 분석 한계.
- [JSpecify 적용](https://jspecify.dev/docs/applying/), [사용자 가이드](https://jspecify.dev/docs/user-guide/): 작은 범위부터 표시하고 타입 변수 상한·nullable 사용을 구분한다.
- [NullAway JSpecify 지원](https://github.com/uber/NullAway/wiki/JSpecify-Support): JSpecifyMode의 JDK 요구 사항과 미지원 기능.
- [Error Prone 설치](https://errorprone.info/docs/installation), [Gradle 플러그인](https://github.com/tbroyer/gradle-errorprone-plugin): 컴파일러 통합과 버전별 JDK 요구 사항. 최소 버전 충족이 Java 25에서의 실제 성공을 보장한다고 가정하지 않는다.
## 승인 후 검증 보완 — 2026-10-31

- 사용자가 계획을 확인하고 구현 진행을 승인했다. 세 패키지와 NullAway 도입 범위는 동일하다.
- 도구 조합: Gradle Error Prone 플러그인 5.1.1, Error Prone 2.51.0, NullAway 0.14.3. JSpecify는 Boot BOM에서 1.0.1로 해석되어 직접 의존성에 버전을 반복하지 않는다.
- 첫 일반 build에서 Checkstyle·JAR 생성은 성공했으나, Mockito 동적 agent가 한글 사용자 경로의 JAR를 열지 못해 114개 중 42개 테스트가 실패했다. 공통 예외 테스트 14개와 조립 테스트 9개 등은 성공했다.
- 검증 방법만 보완한다. 무시되는 backend/build/verification/에 기존 Mockito 5.23.0 JAR를 ASCII 경로로 복사하고 일회성 Gradle init script에서 test JVM의 javaagent를 지정해 `.\gradlew.bat --init-script build/verification/mockito-agent.init.gradle build`를 실행한다. 임시 파일은 stage/커밋하지 않고 저장소의 Mockito·CI 설정은 변경하지 않는다. 최종 결과는 별도 결과 문서에 기록한다.

## 후속 사용자 요청 반영 — 2026-10-31

- 사용자가 단위별 커밋을 승인하고 향후 JSpecify 사용을 AGENTS에 명시하도록 요청했다.
- backend/AGENTS.md에 신규 내부 패키지의 NullMarked·Nullable 기준, 기존 범위 확장과 JPA/외부 계약 예외, 검증 및 README/ADR 참조 규칙을 추가한다.
- 커밋은 빌드 검사 기반 / null 계약과 회귀 테스트 / 사용 지침·설계·작업 기록의 세 단위로 나눈다. 파일별 배치는 결과 문서에 기록한다.
- 추가 변경은 문서 전용이다. 기존 전체 빌드 결과를 유지하고 링크·내용·diff를 검토한다.

## 지침 계층 정리 — 사용자 승인 2026-10-31

공식 가이드 비교 후 제안한 네 가지 문서 정리를 사용자가 승인했다. 규칙의 의미와 기존 승인 절차는 유지하며 새 설계 결정이나 하위 AGENTS를 추가하지 않는다.

- `backend/AGENTS.md`: ADR은 조회·작성 조건과 상세 문서 참조로 압축한다. 판정 예외의 상세 설명은 모듈 README로 이동하고 변경 시 읽을 조건을 남긴다. Java 코드·빌드 설정 변경 전 README의 검사 명령을 읽도록 연결한다.
- `backend/docs/adr/README.md`: 기존 AGENTS의 작성 항목·상태·변경 이력 보존 절차를 상세 원본으로 모은다.
- `backend/src/main/java/com/oinkoink/domain/judgment/README.md`: 기존 application DTO·외부 판정 타입·404 예외의 호환성 규칙을 보존한다.
- `docs/agents-guide.md`: 백엔드 지침 역할을 현재 내용에 맞추고 스택/빌드 도구 미확정 문구를 정정한다.
- 기존 계획·결과 문서에 승인 범위와 실제 검사·전달 상태를 추가한다. 기존 커밋 기록은 보존한다.
- 검증: 문서의 상대 경로와 로컬 헤딩 anchor, diff 공백, 이동 전후 규칙 보존을 확인한다. 문서 전용이므로 애플리케이션 검사는 반복하지 않는다. 새 세션의 자동 지침 로딩은 별도 실험을 수행하지 않으며 검증했다고 기록하지 않는다.
- 이번 문서 변경의 커밋·push/MR은 별도 확인 전 수행하지 않는다.
