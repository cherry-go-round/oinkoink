# S15P31A303-427 — Clock 빈 통일과 날짜 판단 KST 기준 정리

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-427
- 브랜치: `refactor/S15P31A303-427-clock-kst`
- 계획서: [S15P31A303-427-clock-kst.md](../../plan/backend/S15P31A303-427-clock-kst.md)
- 한 줄 요약: 애플리케이션의 시계를 KST `Clock` 빈 하나로 모으고, 시간대 없는 `now()`를 main·test 컴파일에서 막았다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `global/config/ClockConfig` (신규) | `Clock.system(KST)` 빈. 애플리케이션의 유일한 `Clock` 빈이다 |
| `global/util/TimeZones` (신규) | `KST`(`ZoneId`), `KST_ID`(`String`) 상수 |
| `JudgmentClientConfig`, `NoticeBatchSchedulerConfig`, `SecurityConfig` | Clock을 각자 만들지 않고 공유 빈을 받는다 |
| 서비스 9개 | `clock.withZone(...)`과 시간대 상수를 지웠다. S15P31A303-188로 들어온 `MultipleApplicationReviewService`를 포함한다 |
| `AuthService` | Clock을 주입받아 `OffsetDateTime.now(clock)`을 쓴다 |
| `support/TestClocks` (신규, 테스트) | 단위 테스트와 시각 고정 테스트의 KST 고정 시계 |
| `backend/build.gradle` | `JavaTimeDefaultTimeZone`을 main·test 컴파일에서 오류로 켠다 |
| `backend/docs/adr/0011-java-time-default-zone-check.md` (신규) | 위 결정의 배경. ADR 0004와 서로 연결 |
| `backend/AGENTS.md`, `backend/README.md`, `global/README.md` | Clock 규칙과 검사 범위 반영 |

## 3. 코드

- **`@Scheduled` 시간대**: 애너테이션 값은 컴파일 타임 상수여야 해서 `ZoneId`를 쓸 수 없다. `String` 상수 `KST_ID`를 두고 `KST`도 이 값으로 만들어, 시간대 문자열이 제품 코드에서 한 곳에만 남는다.
- **`withZone` 제거**: 빈이 이미 KST 시계이므로 호출이 중복이었다. 제거 후에는 KST 보장이 빈에만 달리므로 `ClockConfigTest`로 빈의 시간대를 고정했다.
- **`JwtProvider`**: `clock.instant()`만 쓰므로 Clock의 시간대가 동작에 영향을 주지 않는다. 공유 Clock으로 바꿔도 JWT 발급·만료 시점은 같다.
- **`AuthService`**: 저장 시점은 그대로이고 오프셋만 `+09:00`으로 고정된다. 운영은 이미 `TZ=Asia/Seoul`이라 차이가 없다.
- **테스트의 Clock**: 통합 테스트 `NoticeListReaderTest`는 Clock 빈을 주입받아 제품 코드와 같은 시계로 기대값을 계산한다. 컨텍스트가 없거나 시각을 고정하는 테스트는 `TestClocks`를 쓴다. 테스트에서 `ZoneId.of("Asia/Seoul")`이 모두 사라졌다.
- **`AuthServiceTest`**: 같은 기준 시각을 5곳에서 쓰므로 `NOW` 상수로 묶었다.
- **가독성**: `SEOUL`, `KST`, `ZONE`, `JUDGE_ZONE`, 인라인으로 흩어졌던 이름이 없어져 서비스에서 시간 코드가 `now(clock)` 한 형태로 읽힌다. 비용은 `TimeZones`, `ClockConfig`, `TestClocks` 세 클래스가 늘어난 것이다. 시간대가 이제 서비스 코드에 보이지 않으므로, 읽는 사람은 `backend/AGENTS.md`나 `ClockConfig`를 봐야 KST 기준임을 안다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew checkstyleMain checkstyleTest assemble` | 성공 |
| `./gradlew test` | 성공. 972개, 실패 0, 건너뜀 0 |
| `JAVA_TOOL_OPTIONS=-Duser.timezone=UTC ./gradlew test --rerun-tasks` | 성공. 972개, 실패 0, 건너뜀 0. 로그 시각이 `Z`로 찍혀 UTC 적용을 확인 |
| main에 `LocalDate.now()` 임시 추가 후 `./gradlew compileJava` | `[JavaTimeDefaultTimeZone]` 오류로 실패. 임시 파일 삭제 |
| test에 `LocalDate.now()` 임시 추가 후 `./gradlew compileTestJava` | `[JavaTimeDefaultTimeZone]` 오류로 실패. 임시 파일 삭제. NullAway 오류는 없음 |
| `backend/src/main/java` 검색 | `ZoneId.of` 1건(`TimeZones`), `"Asia/Seoul"` 1건(`TimeZones`), `withZone` 0건, `Clock.system` 1건(`ClockConfig`), `Clock` 빈 메서드 1개, 인자 없는 `now()` 0건 |

- `NoticeBatchSchedulerTest`의 `scheduled.zone()` 검증, `JwtProviderTest`, `SecurityConfigTest`, `AuthServiceTest`, `SignupIntegrationTest`는 전체 테스트에 포함되어 통과했다.
- `Clock.systemUTC()`에서 고정 시계로 바꾼 단위 테스트 6곳과 S15P31A303-188 테스트의 UTC Clock을 바꾼 곳도 통과했다. 188 테스트는 시점을 그대로 두어 KST 하루 경계 검증을 유지했다.
- 임시 위반 확인은 188 반영 전에 실행했고, 검증 후 빌드 설정은 바뀌지 않았다.
- 생략·실행 불가 항목과 이유: 없음
- 최신 기준 브랜치 반영 여부: `origin/develop`(dea5a38)으로 rebase한 뒤 위 검사·테스트를 다시 실행했다. 188·377이 포함된 상태이고, 실행 후 fetch에서도 같은 커밋이다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 실제 머지는 남아 있다.
- 남은 작업·위험:
  - `LocalDate.now(zone)`처럼 Clock을 거치지 않는 호출은 검사로 막지 않고 `backend/AGENTS.md` 규칙으로만 다룬다.
  - 추가한 완료 기준(`now()` 금지)과 `S3FileUrlSigner` 정정은 Jira 본문에 없고 계획서에만 있다.
  - `build.gradle`을 바꾸는 공용 코드 변경이므로 Git 컨벤션에 따라 담당자 승인 후 머지한다.
- 전달 상태: 미push, MR 없음.
