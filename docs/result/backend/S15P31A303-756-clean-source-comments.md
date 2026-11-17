# S15P31A303-756 — Java 주석과 IntelliJ 경고 검토

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-756
- 브랜치: `refactor/S15P31A303-756-clean-source-comments`
- 계획서: [계획서](../../plan/backend/S15P31A303-756-clean-source-comments.md)
- 한 줄 요약: Java 파일의 IntelliJ 검사와 주석 검토를 진행하고 확인된 경고와 Javadoc 참조를 정리했다.

## 2. 구조

- 판정 응답 DTO 네 파일의 record 구성요소 설명을 Javadoc으로 옮겼다.
- 판정 서비스 세 파일의 예외 Javadoc과 테스트 세 파일의 접근 불가능한 테스트 클래스 링크를 바로잡았다.
- OpenAPI 테스트의 긴 경로 목록 주석을 경로 개수의 의미를 설명하는 문장으로 줄였다.
- 태그가 없던 홈·일정·서류 API 인터페이스 일곱 개에 한글 Swagger 그룹을 지정했다.
- 알림 전송 클라이언트의 null 계약과 Jackson 사용 중단 API, 세 파일의 미사용 import를 정리했다.
- 사용하지 않는 람다 인자와 패턴 변수, 예외 처리기의 미사용 매개변수, 일부 중복 오버로드와 테스트 null 검증을 정리했다.
- 판정 presentation 두 패키지에 `@NullMarked`를 추가하고, 예외 메시지의 null 여부를 명시적으로 확인했다.
- PostgreSQL 예약어와 겹치는 열 별칭을 따옴표로 명시하고, 알림 후보 조회·입력 키 검사·정렬을 동등한 코드로 정리했다.
- SQL 행 복제 테스트는 `LATERAL`로 복제할 행을 명시해 IntelliJ가 열 수를 해석하도록 바꿨다. JDBC에서 null이 될 수 있는 숫자 열은 `wasNull()`로 확인한다.
- 선택 요청 매개변수는 `@Nullable`로 null 계약과 Spring의 선택 처리를 함께 표현한다. 생성된 OpenAPI에서 해당 매개변수의 선택 여부를 검증한다.

## 3. 코드

- `PushNotification.noticeId()`는 null일 수 있으므로 전송 데이터 맵의 값 타입에만 `@Nullable`을 표시했다. Jackson 3의 `asText`는 각각 동일한 `asString` 메서드에 위임하므로 대체했다. IDE에서 해당 선언과 호출부를 확인했다.
- Javadoc의 `@throws`는 실제 예외 클래스를 import해 연결했다. 다른 패키지의 package-private 테스트 클래스는 참조할 수 없어 이름을 코드 글꼴로 표기했다.
- DTO 설명은 생성자 구성요소에 붙여 호출자가 표시 재료와 이전 기록에서 값이 없을 수 있다는 점을 볼 수 있게 했다. 필드와 직렬화 계약은 변경하지 않았다.
- 기존 업무 규칙·테스트 근거 주석은 코드 흐름과 대조해 확인한 범위에서 유지했다. 코드에서 유추 가능한 OpenAPI 경로 목록의 중복은 줄였다.
- Swagger가 컨트롤러 이름에서 영문 태그를 생성하지 않도록 기존 HTTP 계약 인터페이스에 `홈`, `일정`, `서류` 태그를 명시했다. 경로·메서드·요청과 응답은 그대로다.
- 예외 메시지가 예상과 달리 null이면 기존 응답 생성 대신 `requireNonNull`이 실패한다. 해당 예외 생성 호출은 현재 모두 null이 아닌 메시지를 전달한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| IntelliJ MCP `get_file_problems` | 최초 Java 940개 파일에서 5,584개 진단. 임시 DB 연결과 코드 수정, 아래의 검사 범위 설정 및 개별 예외 적용 후 Java 942개 파일 전체 재검사: 진단 0건, 실패·시간 초과 0건. |
| IntelliJ MCP `build_project` | 최종 Java 수정 후 빌드 성공. |
| `./gradlew.bat checkstyleMain checkstyleTest test --tests com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.JudgmentDtoTest --tests com.oinkoink.domain.member.session.application.AuthServiceTest --tests com.oinkoink.domain.member.profile.domain.ProfileTest --offline` | 성공. 마지막 Javadoc 참조 수정 이후 실행. |
| `./gradlew.bat checkstyleMain checkstyleTest test --tests com.oinkoink.global.config.OpenApiDocumentationTest --offline` | 성공. 실제 생성된 OpenAPI의 8개 작업에 홈·일정·서류 태그가 붙는지 확인했다. 첫 실행의 import 순서 오류 두 건을 바로잡은 뒤 통과했다. |
| `./gradlew.bat build --offline` | 최초 실행은 Docker 엔진 연결 실패로 1,681개 중 518개 테스트가 Spring 컨텍스트 초기화에 실패했다. Docker Desktop 시작 후 전체 빌드 성공. 변경 후 재실행 중 병렬 Gradle 테스트의 결과 파일 충돌과 Checkstyle 줄 길이 오류가 발생해 바로잡았다. 마지막에는 단독 실행으로 전체 빌드 성공, 테스트 1,681개 실패·오류·건너뜀 각 0개. |
| `./gradlew.bat bootTestRun --offline --args='--server.port=0 --management.server.port=0'` | Java 25의 패키지 공개 `main`으로 테스트 앱이 임시 포트에 정상 기동하는 것을 확인한 뒤 실행한 프로세스를 종료했다. |
| 관련 테스트 및 `checkstyleMain`, `checkstyleTest`, `compileJava`, `compileTestJava` | 마감 알림·증빙 조회·신청 제한·서류 일정·보증금 전환·온보딩 입력 등에 대한 변경 후 관련 테스트와 컴파일·Checkstyle 성공. |
| `git diff --check` | 공백 오류 없음. |
| rebase 후 `./gradlew.bat build --offline` | `origin/develop`의 `14df213b` 위에서 성공. 컴파일·Checkstyle·전체 테스트 포함, 9분 39초. |

- 임시 PostgreSQL 컨테이너 `codex-REDACTED-756-schema`에 저장소 마이그레이션을 적용하고 로컬 데이터 소스 `S15P31A303-756 임시 스키마`를 연결해 SQL을 확인했다. 기존 데이터는 사용하지 않았다.
- 로컬 IntelliJ 프로젝트 검사 프로필 `TestFixtures`에서 `SameParameterValue`와 `ExtractMethodRecommender`만 `Tests` 범위에 비활성화했다. 테스트의 해당 표시가 사라지고 운영 코드에서는 같은 검사가 유지되는지 MCP로 확인했다. `.idea`는 Git에서 제외되어 다른 개발자에게 자동 공유되지 않는다.
- ArchUnit 리플렉션, Spring의 테스트 컨테이너 수명 관리, 테스트 전용 SQL 및 DB가 채우는 JPA 필드 등은 실제 사용을 확인하고 해당 선언·구문에서만 검사를 억제했다. 공개 접근자와 반환 계약, ADR 0027의 의도된 영역별 중복도 보존하며 해당 진단을 개별 억제했다. 억제는 코드 문제를 수정한 건수와 구분한다.
- 기준 브랜치: `e8f62e7c`에서 분리한 뒤 `origin/develop`의 `14df213b`를 반영했다. 공고 숨김 조건 등 충돌 관련 변경을 확인하고 위 빌드를 실행했다.

## 5. 남은 것·위험

- 미충족 완료 기준: 전체 Java 주석의 의미를 주변 코드와 일일이 대조하는 검토는 완료하지 못했다.
- IntelliJ 진단 0건은 위 로컬 테스트 검사 범위 설정, 개별 억제, 임시 데이터 소스가 적용된 상태에서 파일별 검사를 재실행한 결과다. 다른 개발 환경이나 전체 프로젝트 일괄 검사 결과까지 보장하지 않는다. 로컬 임시 DB 컨테이너는 데이터 소스 확인을 위해 실행 중이며 `127.0.0.1`에만 노출되고 비밀번호 없이 접속할 수 있다.
- 운영 Swagger 사이트는 이 변경이 배포되기 전까지 기존 내용을 표시한다. 제공된 사이트는 이 환경의 웹 조회 도구로 열리지 않아 운영 상태를 직접 확인하지 못했다.
- 미완료된 전체 주석 대조 범위는 MR에 명시하고 일반 MR로 전달한다. 작업 트리의 기존 프런트엔드 변경과 별도 `backend/README.md` 변경은 이 작업에 포함하지 않는다.
