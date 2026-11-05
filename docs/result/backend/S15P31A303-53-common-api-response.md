# S15P31A303-53 — 공통 응답 형식과 전역 예외 처리

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-53
- 브랜치: `feat/S15P31A303-53-common-api-response`
- 계획서: [구현 계획](../../plan/backend/S15P31A303-53-common-api-response.md)
- 한 줄 요약: 공개 판정 API에 공통 성공·실패 응답을 적용하고 기술·업무 예외를 구분해 처리하며, 최소 로그 정책과 회귀 테스트를 추가했다.

## 2. 구조

- `backend/src/main/java/com/oinkoink/global/response/ApiResponse.java`: 명시적 HTTP 응답 래퍼.
- `backend/src/main/java/com/oinkoink/global/error/`: 오류 본문·검증 사유·기술 오류 코드, 전역 처리기, 공통 예외 로거.
- `backend/src/main/java/com/oinkoink/domain/judgment/presentation/`: 성공 응답 래핑과 업무 전용 404 advice.
- `backend/src/test/java/com/oinkoink/global/error/GlobalExceptionHandlerTest.java`: 기술 오류와 로그 계약 테스트 12개.
- 기존 판정 Controller 테스트 6개를 새 응답 계약에 맞췄다. 기존 애플리케이션 통합 테스트에는 실제 관리 포트의 health 계약 검증을 추가했다.
- `backend/README.md`에 응답·오류 코드·로깅 사용법을 정리하고 global·judgment README를 갱신했다. Accepted ADR 0002는 Controller의 명시적 성공 래핑을 선택한 이유·대안·비용 중심으로 기록한다. 기존 API 동작과 클래스별 책임·로깅 상세는 README에서 관리한다.

## 3. 코드

- 성공은 `{ "success": true, "data": ... }`, 실패는 `{ "success": false, "error": { "code": ..., "message": ... } }`다. 해당하지 않는 필드는 생략한다. 입력 검증 실패에만 field·정해진 message 목록을 제공한다.
- Controller에서 성공 응답을 명시적으로 감싼다. application DTO와 Python 계약을 변경하지 않으며 판정 FAILED·UPDATING 등은 기존대로 200 업무 응답이다.
- 공통 기술 예외는 Spring ResponseEntityExceptionHandler의 내부 응답 지점을 확장해 처리한다. HTTP 상태·Allow 등 헤더를 보존하며 406도 JSON 오류 본문을 제공한다. 반환값 검증 실패는 400으로 바꾸지 않고 500을 유지한다.
- 업무 404는 우선순위가 높은 JudgmentExceptionHandler가 담당한다. global은 업무 예외를 import하지 않고 기존 application 예외의 @ResponseStatus는 유지한다.
- 최종 처리기에서만 공통 로그를 한 번 기록한다. 4xx는 INFO·스택 생략, 5xx는 ERROR·스택 포함이다. 실제 URI 대신 라우트 패턴과 code·status·method를 기록한다. 요청 본문·쿼리·인증 헤더·거절된 값·4xx 예외 메시지는 덧붙이지 않는다.
- 성공 자동 래핑을 도입하지 않아 Actuator 응답을 유지한다. health 구현·설정과 Python DTO·판정·저장 로직은 변경하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileJava` | 성공 |
| `.\gradlew.bat test --tests '*GlobalExceptionHandlerTest' --tests '*NoticeJudgmentControllerTest' checkstyleMain checkstyleTest` | 최초 실패. Windows 한글 사용자 경로의 Mockito/Byte Buddy agent 로딩 실패와 406 빈 본문 확인 |
| `.\gradlew.bat -I build/verification/agent.init.gradle test --tests '*GlobalExceptionHandlerTest' --tests '*NoticeJudgmentControllerTest' checkstyleMain checkstyleTest` | 406 처리 보완 후 웹 테스트 18개 통과. 스타일 위반 2건 확인 후 수정 |
| `.\gradlew.bat -I build/verification/agent.init.gradle build` | 성공. Checkstyle main/test·jar 빌드·전체 테스트 112개 통과, 실패·오류·생략 0개 |
| `OinkoinkApplicationTests.actuatorHealthKeepsOriginalResponse` | 실제 관리 포트 health가 HTTP 200·status UP이며 success/data로 래핑되지 않음 확인 |
| `GlobalExceptionHandlerTest` | 검증·JSON·파라미터·자료형·404·405·406·415·409·500 상태/코드, Allow 헤더, 안전한 입력 사유, INFO/ERROR·스택 유무·로그 중복 및 입력 비노출 확인 |
| `git diff --check` | 통과 |
| 변경 문서 7개 상대 파일 링크 검사 | 깨진 파일 링크 없음 |
| global의 업무 모듈 import 검색 | 없음 |
| `git fetch origin develop`, `git rev-list --left-right --count HEAD...origin/develop` | 0 / 0. 기준 develop과 동일한 커밋에서 작업 중 |

- Docker Desktop을 시작한 뒤 Docker 엔진 29.1.3에서 PostgreSQL Testcontainers를 포함한 전체 테스트를 실행했다.
- 기본 샌드박스에서는 상위 Git 경로와 사용자 Gradle 캐시에 접근하지 못해 승인된 샌드박스 밖 실행으로 검증했다.
- 로컬 Mockito agent 자동 로딩은 한글 사용자 경로에서 실패했다. 이미 내려받은 동일 Byte Buddy agent를 `build/verification/byte-buddy-agent.jar`로 복사하고 Gradle 임시 init script에서 javaagent로 미리 로드해 검증했다. 의존성·build.gradle 변경은 없으며 임시 설정과 jar는 Git에서 제외된 build 아래에만 있다. 별도 PC·CI의 기본 build 통과를 이번 결과로 보장하지 않는다.
- 후속 경고 검토에서 405 처리 시 Spring PageNotFound WARN과 공통 INFO가 중복됨을 발견했다. 405 전용 처리 지점을 재정의하고 테스트가 두 로거를 함께 검사하도록 보강했다. 줄 길이 스타일 위반 1건도 수정한 뒤 동일 임시 agent 설정으로 전체 build를 재실행해 112개 통과·Checkstyle 통과를 확인했다.
- 사용자 검토에 따라 ADR 0002의 제목·본문과 ADR 목록을 명시적 래핑 결정 중심으로 정리했다. 실제 설계·코드 변경은 없으며 README·계획·결과 문서의 설명도 맞췄다. 문서 전용 수정이므로 애플리케이션 검사를 재실행하지 않고 링크·diff를 확인했다.
- 사용자 요청으로 Accepted ADR 0003을 추가했다. 문자열 오류 코드 유지와 숫자 코드 미도입의 이유·비용·공식 참고 자료·재검토 조건을 기록하고 ADR 목록·README 참조를 갱신했다. 문서만 변경하여 테스트는 재실행하지 않고 상대 파일 링크·diff를 확인했다.
- 최종 테스트 XML과 Checkstyle XML에서 WARN·WARNING·deprecated·스타일 오류가 발견되지 않았다. Gradle 콘솔에는 agent 로딩에 따른 JVM 클래스 공유 경고가 남지만 검증은 통과했다.
- git check-ignore -v로 임시 agent/init script·jar·.gradle이 기존 build/·.gradle/ 규칙으로 제외됨을 확인했다. backend 범위의 추적 파일 검색에서 .env·로그·빌드 산출물 등은 발견하지 못했다.

## 5. 남은 것·위험

- 합의한 구현 완료 기준의 미충족 항목: 없음. 문서 링크·최종 변경 목록 검토 완료. 사용자에게 단위별 커밋 승인을 받았다.
- 기존 동작/문서 차이: NoticeJudgmentService는 회원·프로필이 없으면 공고 존재 여부를 조회하기 전에 NOT_EVALUATED·200을 반환한다. 따라서 없는 공고도 항상 404라고 읽히는 기존 문구에는 이 선행 조건이 빠져 있다. 이번에는 기존 서비스 흐름을 보존했다.
- 소비자는 기존 판정 필드를 JSON 본문의 data 아래에서 읽도록 맞춰야 한다. FE 코드는 이번 범위에 포함하지 않았다.
- MVC 밖 필터·인증 오류와 이미 전송을 시작한 응답의 공통 본문은 보장하지 않는다.
- 5xx 스택에는 원래 예외 메시지가 포함될 수 있으므로 하위 코드에서도 민감값을 예외 메시지에 넣지 않아야 한다. 요청 추적 ID·JSON 로그·로그 수집 인프라는 도입하지 않았다.
- 전달 상태: 코드·테스트는 `0570cb4`에 기록했다. 이 결과 문서를 포함한 문서 8개는 별도 docs 커밋으로 기록한다. push·MR·머지는 진행하지 않는다. Jira는 기존 진행 중 상태를 유지한다.

### 커밋 단위와 개별 add 목록

사용자가 단위별 커밋을 승인했다. 아래 파일을 각각 명시적으로 add하고 각 단위에서 git status·git diff --cached를 확인한다. build/verification과 빌드 산출물은 포함하지 않는다. 경로는 저장소 루트 기준이다.

#### 1. 코드·테스트

`feat: [S15P31A303-53] 공통 API 응답과 전역 예외 처리 구현`

1. `backend/src/main/java/com/oinkoink/domain/judgment/application/NoticeVersionNotFoundException.java`
2. `backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentController.java`
3. `backend/src/main/java/com/oinkoink/domain/judgment/presentation/JudgmentExceptionHandler.java`
4. `backend/src/main/java/com/oinkoink/global/response/ApiResponse.java`
5. `backend/src/main/java/com/oinkoink/global/error/ApiError.java`
6. `backend/src/main/java/com/oinkoink/global/error/InputError.java`
7. `backend/src/main/java/com/oinkoink/global/error/ErrorCode.java`
8. `backend/src/main/java/com/oinkoink/global/error/ApiErrorLogger.java`
9. `backend/src/main/java/com/oinkoink/global/error/GlobalExceptionHandler.java`
10. `backend/src/test/java/com/oinkoink/OinkoinkApplicationTests.java`
11. `backend/src/test/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentControllerTest.java`
12. `backend/src/test/java/com/oinkoink/global/error/GlobalExceptionHandlerTest.java`

#### 2. 사용법·설계 결정·작업 문서

`docs: [S15P31A303-53] 응답 계약과 오류 처리 설계 결정 문서화`

1. `backend/README.md`
2. `backend/docs/adr/README.md`
3. `backend/docs/adr/0002-common-api-response-and-errors.md`
4. `backend/docs/adr/0003-string-error-identifiers.md`
5. `backend/src/main/java/com/oinkoink/domain/judgment/README.md`
6. `backend/src/main/java/com/oinkoink/global/README.md`
7. `docs/plan/backend/S15P31A303-53-common-api-response.md`
8. `docs/result/backend/S15P31A303-53-common-api-response.md`

push·MR은 커밋과 별도 승인 사항이다. AI는 머지하지 않는다.
