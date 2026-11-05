# S15P31A303-427 — Clock 빈 통일과 날짜 판단 KST 기준 정리

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-427
- 브랜치: `refactor/S15P31A303-427-clock-kst`
- 완료 기준:
  - [ ] `@Bean Clock` 1개만 존재하고 `global/config`에 있다
  - [ ] 제품 코드의 `ZoneId.of("Asia/Seoul")` 중복 정의가 KST 한 곳으로 모인다
  - [ ] `AuthService`의 `OffsetDateTime.now()` 제거(Clock 주입)
  - [ ] `AuthServiceTest`의 `OffsetDateTime.now()`를 고정 Clock 기준으로 변경
  - [ ] UTC 시스템 시간대에서 테스트 통과: `JAVA_TOOL_OPTIONS=-Duser.timezone=UTC ./gradlew test`
  - [ ] `SecurityConfig`의 `JwtProvider`가 공유 Clock을 써도 동작이 같은지 확인
  - [ ] (추가) 시간대 없는 `now()`를 main·test 모두에서 막는 규칙이 있다. 426 계획서가 이 규칙을 427로 넘겼다

## 왜 필요한가

시간 처리가 모듈마다 달라 날짜 기준이 어긋날 수 있다. 운영은 `TZ=Asia/Seoul`이라 지금 어긋나는 곳은 없고, MR 180처럼 시스템 시간대가 UTC인 곳에서만 드러난다. 시계와 시간대 정의를 한 곳으로 모으고, 시간대 없는 `now()`가 다시 들어오지 못하게 막는다.

UTC 테스트는 변경 전에도 통과한다(518개, 실패 0). 이 기준은 개선 확인이 아니라 회귀 방지 확인이다.

## 결정

| 항목 | 결정 | 이유 |
| --- | --- | --- |
| KST 상수 위치 | `global/util/TimeZones` | `backend/AGENTS.md`가 업무 지식 없는 공통 유틸리티의 위치로 `global/util/`을 정했다 |
| `@Scheduled` 시간대 | `TimeZones.KST_ID` 문자열 상수를 쓴다 | 애너테이션 값은 컴파일 타임 상수만 받으므로 `ZoneId`는 못 쓰지만 `static final String`은 쓸 수 있다 |
| `${...}` 프로퍼티 방식 | 쓰지 않는다 | Spring 7.0.10 소스상 `zone`도 플레이스홀더를 풀어 주지만, KST는 배포별 설정이 아니고 프로퍼티로 빼면 Clock과 어긋날 수 있다 |
| `now()` 금지 수단 | Error Prone `JavaTimeDefaultTimeZone`을 main·test 컴파일에서 오류로 켠다 | 이 규칙을 그대로 제공하는 검사이고 이미 쓰는 도구다. 타입을 보고 판단하고, 대상 API 목록을 직접 관리하지 않으며, 컴파일에서 바로 실패한다. 현재 코드에 시험 적용하면 `AuthService` 4곳과 `AuthServiceTest` 5곳만 잡는다 |
| ArchUnit | 쓰지 않는다 | 코딩 규칙도 다룰 수 있지만 대상 API 목록을 직접 써야 하고, 테스트 코드를 보려면 별도 분석 클래스가 필요하며, 테스트를 돌려야 실패를 안다 |
| forbidden-apis | 쓰지 않는다 | 같은 대상을 막지만 새 Gradle 플러그인이 필요하다. 번들 `jdk-unsafe`는 시간 외 항목도 함께 막으므로 목록을 따로 관리해야 한다 |
| Checkstyle | 쓰지 않는다 | main·test를 이미 검사하지만 문자열 정규식이라 타입을 모른다 |
| 테스트의 Clock | 통합 테스트는 Clock 빈, 시각을 고정하는 테스트와 단위 테스트는 `support/TestClocks` | 통합 테스트는 제품 코드와 같은 시계를 쓴다. 단위 테스트는 컨텍스트가 없어 빈을 못 받으므로 Fixture로 한 곳에서 만든다 |
| ADR | 새 ADR 0011을 쓰고 ADR 0004와 서로 링크한다 | ADR 0004가 다른 Error Prone 검사와 테스트 컴파일 분석을 껐다. MR 180의 문제가 테스트 코드였으므로 이 결정을 일부 바꾼다. NullAway 결정은 그대로다 |

티켓 본문 정정: `S3FileUrlSigner`는 Clock이 없는 곳이 아니라 `NoticeFileConfig`에서 Clock을 주입받는다. 다른 서비스처럼 `withZone`만 지운다.

## 할 일 — 파일 단위

### 시계와 상수 (`backend/src/main/java/com/oinkoink/`)

- `global/util/TimeZones.java` (신규): `KST_ID`(`String`), `KST`(`ZoneId`) 상수.
- `global/util/package-info.java` (신규): `@NullMarked`.
- `global/config/ClockConfig.java` (신규): `Clock.system(KST)` 빈. `JudgmentClientConfig`에 있던 판정일 기준 설명을 옮긴다.
- `domain/judgment/infrastructure/config/JudgmentClientConfig.java`: `judgmentClock` 빈과 `JUDGE_ZONE` 제거. `judgmentRequestFactory`는 공유 Clock을 받는다.
- `domain/notice/infrastructure/config/NoticeBatchSchedulerConfig.java`: `Clock.system(...)` 대신 공유 Clock을 받는다.
- `global/config/SecurityConfig.java`: `Clock.systemUTC()` 대신 공유 Clock을 받는다.

### Clock 사용처

- `domain/notice/application/NoticeBatchScheduler.java`: `ZONE` 제거, `@Scheduled(zone = TimeZones.KST_ID)`.
- `withZone` 호출과 시간대 상수 제거:
  - `domain/housingapplication/application/HomeApplicationsService.java`
  - `domain/housingapplication/application/MyApplicationService.java`
  - `domain/housingapplication/application/MultipleApplicationReviewService.java` (S15P31A303-188 머지로 추가)
  - `domain/member/application/ProfileQueryService.java`
  - `domain/member/application/OnboardingService.java`
  - `domain/notice/application/HomeScheduleService.java`
  - `domain/notice/application/NoticeDetailService.java`
  - `domain/notice/application/NoticeListService.java`
  - `domain/notice/infrastructure/S3FileUrlSigner.java`
- `domain/member/application/AuthService.java`: 생성자에 Clock 추가, `OffsetDateTime.now()` 4곳을 `OffsetDateTime.now(clock)`으로 변경.

### 테스트 (`backend/src/test/java/com/oinkoink/`)

- `global/config/ClockConfigTest.java` (신규): Clock 빈의 시간대가 KST인지 확인한다. `withZone`을 지우면 KST 보장이 이 빈에만 달리므로 테스트로 고정한다.
- `support/TestClocks.java` (신규): 테스트용 Clock Fixture. `DEFAULT`(시각이 결과에 영향을 주지 않는 단위 테스트용 KST 고정 시계)와 `fixedAt(Instant)`(원하는 시점의 KST 고정 시계)를 둔다.
- `domain/member/application/AuthServiceTest.java`: `TestClocks.DEFAULT`를 주입하고 `OffsetDateTime.now()` 5곳을 `OffsetDateTime.now(clock)` 기준으로 변경.
- 서비스에 KST가 아닌 Clock을 넘기던 곳을 `TestClocks.DEFAULT`로 변경:
  - `domain/notice/application/HomeScheduleServiceTest.java` 46·90행. 90행은 UTC Clock으로 `+09:00`을 검증하므로 그대로면 실패한다
  - `domain/housingapplication/application/HomeApplicationsServiceTest.java` 45·69·98행
  - `domain/notice/application/NoticeDetailRentOrderTest.java` 36행
- `domain/notice/application/NoticeBatchSchedulerTest.java`: `Clock.fixed(..., ZONE)`을 `TestClocks.fixedAt`으로, `scheduled.zone()` 기대값을 `TimeZones.KST_ID`로 변경.
- `domain/notice/infrastructure/config/NoticeBatchSchedulerConfigTest.java`: 컨텍스트에 Clock 빈이 필요하므로 `ClockConfig`를 추가.
- `domain/notice/infrastructure/NoticeListReaderTest.java`: `@SpringBootTest`이므로 `SEOUL` 상수를 지우고 Clock 빈을 주입받아 `LocalDate.now(clock)`을 쓴다. 제품 코드와 같은 시계로 기대값을 계산한다.
- 시각을 고정해야 하는 테스트는 `Clock.fixed(시점, ZoneId.of("Asia/Seoul"))`을 `TestClocks.fixedAt(시점)`으로 변경:
  - `domain/housingapplication/application/MyApplicationServiceTest.java`
  - `domain/judgment/application/AssessmentConditionServiceTest.java`
  - `domain/judgment/application/NoticeAssessmentServiceTest.java`
  - `domain/judgment/application/NoticeJudgmentRecordTest.java`
  - `domain/judgment/application/NoticeJudgmentServiceTest.java`
  - `domain/judgment/infrastructure/client/JudgmentRequestFactoryTest.java`
  - `domain/notice/application/NoticeListServiceTest.java`
  - `domain/notice/infrastructure/S3FileUrlSignerTest.java`
- S15P31A303-188 머지로 추가된 테스트의 UTC Clock을 `TestClocks`로 변경. 시점은 그대로 둔다:
  - `domain/housingapplication/application/MultipleApplicationReviewServiceTest.java`
  - `domain/housingapplication/infrastructure/MultipleApplicationReviewIntegrationTest.java`
  - `domain/housingapplication/infrastructure/NoticeMultipleApplicationIntegrationTest.java`

### 빌드

- `backend/build.gradle`:
  - `compileJava`에 `error('JavaTimeDefaultTimeZone')` 추가.
  - `compileTestJava`는 `enabled = false` 대신 `disableAllChecks = true`와 `error('JavaTimeDefaultTimeZone')`로 변경. 테스트의 NullAway는 계속 꺼져 있다.

### 문서

- `backend/docs/adr/0011-java-time-default-zone-check.md` (신규): 시간대 없는 `now()`를 Error Prone으로 main·test에서 막는 결정. 대안으로 ArchUnit, forbidden-apis, Checkstyle을 적는다.
- `backend/docs/adr/0004-jspecify-nullness-checking.md`: 대체 관계에 ADR 0011 링크 추가.
- `backend/docs/adr/README.md`: 목록에 0011 추가.
- `backend/README.md`: 「검사 실행과 보장 범위」의 "테스트 컴파일에서는 Error Prone을 끄므로" 문구를 새 범위에 맞게 수정.
- `backend/src/main/java/com/oinkoink/global/README.md`: 현재 구현 표에 `config/ClockConfig`, `util/TimeZones` 추가.
- `backend/AGENTS.md`: 「설정·공통 코드」에 아래 규칙 추가. 이 계획서 확인으로 문구를 승인받는다.

  > 현재 날짜·시각은 주입받은 `Clock`으로 구한다. `Clock` 빈은 `global/config/ClockConfig`의 KST 시계 하나이며, 서비스에서 `withZone`으로 시간대를 다시 정하지 않는다. 시간대 없는 `now()`는 Error Prone이 컴파일 오류로 막는다.

## 검증 — 단계 → 확인 방법

- 빈·상수 통일 → `backend/src/main/java`에서 `ZoneId.of("Asia/Seoul")` 1건(`TimeZones`), `withZone` 0건, `Clock.system` 1건(`ClockConfig`), `AuthService`의 인자 없는 `now()` 0건을 검색으로 확인.
- 시간대 검사의 동작 → main과 test에 `LocalDate.now()`를 임시로 넣어 `compileJava`, `compileTestJava`가 각각 실패하는지 확인하고 되돌린다.
- 테스트의 NullAway가 꺼져 있는지 → `compileTestJava`가 테스트의 의도적인 null 입력으로 실패하지 않는지 확인.
- `@Scheduled` 시간대 유지 → `NoticeBatchSchedulerTest`의 `scheduled.zone()` 검증 통과.
- `JwtProvider` 동작 유지 → `JwtProvider`는 `clock.instant()`만 쓰므로 Clock 시간대의 영향이 없다. `JwtProviderTest`, `SecurityConfigTest` 통과로 함께 확인.
- `AuthService` 동작 유지 → 저장 시점은 같고 오프셋만 `+09:00`으로 고정된다. `AuthServiceTest`, `SignupIntegrationTest` 통과로 확인.
- CI와 같은 검사 → `./gradlew checkstyleMain checkstyleTest`, `./gradlew assemble`, `./gradlew test`.
- UTC 회귀 → `JAVA_TOOL_OPTIONS=-Duser.timezone=UTC ./gradlew test`.

## 하지 않을 것

- `LocalDate.now(zone)`처럼 시간대를 명시한 호출과 `Instant.now()` 금지.
- `JwtProviderTest`, `SecurityConfigTest`의 UTC Clock 변경. JWT는 시점을 기록할 뿐 날짜를 판단하지 않는다.
- `JavaTimeDefaultTimeZone` 외의 Error Prone 검사 추가.
- 공개 API 응답 형식, DB 스키마, 운영 `TZ` 설정 변경.
- 패키지 이동이나 시간 처리와 무관한 리팩터링.

## 열린 질문

없음.
