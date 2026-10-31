# S15P31A303-178 — springdoc-openapi 기반 API 문서화 도입

## 1. 머리말

- 티켓: [S15P31A303-178](https://ssafy.atlassian.net/browse/S15P31A303-178)
- 브랜치: `chore/S15P31A303-178-openapi-docs`
- 계획서: [계획](../../plan/backend/S15P31A303-178-openapi-docs.md)
- 한 줄 요약: 공개 API의 OpenAPI·Swagger UI와 개발 서버 Nginx 문서 경로를 구현했다. 로컬 HTTPS 프록시 검증과 전체 118개 테스트를 통과했으며 실제 서버 배포는 아직 하지 않았다.

## 2. 구조

- `backend/build.gradle`: Spring Boot 4.1.x에 대응하는 springdoc-openapi 3.2.0 추가.
- `backend/src/main/java/com/oinkoink/global/config/`: API 정보·같은 origin의 호출 서버·공통 실패 스키마. 새 패키지는 JSpecify `@NullMarked` 적용.
- `backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentController.java`: 기존 판정 API의 입력·업무 상태·응답·오류 예시 문서화.
- `backend/src/main/resources/application.yml`: 공개 API 필터·문서 미디어 타입·환경변수 활성화 설정.
- `backend/src/test/java/com/oinkoink/global/config/`: 실제 HTTP 명세·UI·API 회귀 검사 및 문서 비활성화 검사.
- `infra/nginx/conf.d/oinkoink.conf`: 문서·UI 리소스·설정 요청을 백엔드로 전달.
- `backend/README.md`, `infra/nginx/README.md`: 로컬·개발 서버 경로, 호출 방법·활성화·후속 API 작성 기준.

## 3. 코드

- `/api/**`만 명세에 포함한다. 문서는 `/v3/api-docs`, UI 진입은 `/swagger-ui.html`이며 실제 UI 리소스는 `/swagger-ui/` 아래에서 제공한다.
- `API_DOCS_ENABLED` 기본값은 true다. false로 앱을 재시작하면 명세·UI를 모두 제공하지 않는다.
- `servers: [{url: /}]`로 문서를 연 origin에서 호출한다. 로컬 HTTP와 Nginx HTTPS 사이의 스킴 차이로 혼합 콘텐츠 요청이 생기지 않는다.
- 성공 응답은 실제 `ApiResponse<NoticeJudgmentResponse>` 타입을 사용한다. 오류 문서는 `data`가 없는 `ApiFailure`와 기존 `ApiError` 스키마를 참조한다.
- JSON 예시와 반환 타입 스키마가 같은 content 항목에 나타나도록 `springdoc.default-produces-media-type`을 application/json으로 설정했다. Controller의 실제 produces 조건이나 공개 계약은 변경하지 않았다.
- HTTP 200의 NOT_EVALUATED·FAILED 예시, 400·404·500 오류 예시와 X-User-Id를 표시했다. 판정 GET이 필요 시 판정·기록 저장을 한다는 동작을 설명했다.
- Nginx는 문서 경로를 FE fallback에서 분리하며 기존 API와 같은 요청 제한·프록시 헤더를 적용한다. 실제 서버는 기존 백엔드·Nginx 배포 job으로 반영해야 한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileJava` | 성공. springdoc 의존성·Java 컴파일·NullAway 호환성 확인 |
| `.\gradlew.bat build` 최초 실행 | 문서 애너테이션 줄 길이 3곳 실패. 수정 완료 |
| `.\gradlew.bat build` 수정 후 | 컴파일·Checkstyle 통과. 기존 한글 사용자 경로의 Mockito agent 로딩 문제로 118개 중 45개 실패 |
| `.\gradlew.bat --init-script build/verification/mockito-agent.init.gradle build` 중간 실행 | 117개 통과·1개 실패. application/json 예시에 성공 스키마가 빠지는 문제를 발견하고 문서 미디어 타입을 수정 |
| 같은 일회성 init script를 사용한 최종 build | 성공(46초). XML 집계 118개, 실패·오류·생략 0. Checkstyle main/test·NullAway·JAR 생성 통과 |
| `bootTestRun --args='--server.port=18080 --management.server.port=18090'` + 브라우저 Swagger UI | UI·필수 헤더·변수·성공/오류 예시 표시. Try it out → Execute로 실제 로컬 API 호출, HTTP 200·success=true·NOT_EVALUATED 확인 |
| Docker `nginx:1.30.6-alpine` + 저장소 설정의 `nginx -t` | 문법 검사 성공. 자체서명 일회성 인증서·격리된 검증 네트워크 사용 |
| 로컬 HTTPS Nginx `https://localhost:18443`로 문서·리소스 확인 | Swagger 진입(리다이렉트 후 200), index.html·CSS·JS·OpenAPI JSON·swagger-config 모두 200, 올바른 Content-Type 확인 |
| 최종 HTTPS 명세 확인 | 200 content는 application/json 하나이며 ApiResponseNoticeJudgmentResponse 참조. server URL은 `/` |
| 로컬 HTTPS Nginx 경유 판정 API | X-User-Id=minsu로 HTTP 200·success=true·NOT_EVALUATED 확인 |
| 문서 비활성화 회귀 테스트 | 명세·swagger-config·UI 진입·index.html 모두 404 |
| `git diff --check` | 성공 |
| `git fetch origin`, `git rev-list --left-right --count HEAD...origin/develop` | 최종 확인 시 0 / 0. 기준 develop `5b1ee45` 반영됨 |
| `git check-ignore` | agent JAR·일회성 init script·Nginx 인증서/설정 등 검증 산출물은 기존 build/ 규칙으로 제외됨 |

### 로컬 검증 조건

이 PC의 일반 build는 이전 -169 티켓과 같은 Mockito agent 한글 경로 문제로 실패한다. 기존 ASCII 경로의 `build/verification/mockito-agent.jar`와 일회성 init script를 재사용해 test JVM에 선로딩했다. 저장소의 Mockito·CI 설정은 바꾸지 않았다. 이 우회 없이 일반 build가 통과했다고 기록하지 않는다.

- 생략·실행 불가 항목: 원격 CI와 실제 개발 서버 배포·접속 검증은 수행하지 않았다. 신규 업무 API나 Python 실판정은 범위 밖이며, UI 실제 호출은 빈 테스트 DB의 NOT_EVALUATED 응답으로 검증했다.
- 최종 검토 중 자동 승인 검토가 일시적인 사용 한도로 실행되지 않은 적이 있었으나 사용자 재시도 요청 후 정상 실행했다. 남은 승인 도구 차단은 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 로컬 구현·문서·검증은 완료. 실제 개발 서버에서 제공되는지 확인하려면 백엔드·Nginx 배포와 접속 확인이 남아 있다.
- 개발 서버 문서는 사용자 승인대로 인증 없이 제공한다. Try it out은 개발 API를 실제 실행하므로 테스트용 사용자·공고를 사용한다.
- 일반 로컬 build의 Mockito agent 경로 문제는 기존 환경 제약이며 이번 범위에서 수정하지 않았다.
- 전달 상태: 초기 도입은 8f0852c·1c33f53으로 커밋·push했고 [MR !65](https://lab.ssafy.com/s15-final/S15P31A303/-/merge_requests/65)를 생성했다. 후속 API 계약 분리는 아래 6절과 같으며 미커밋·미push 상태다. 실제 서버 배포·머지는 이번 후속 작업에서 확인하지 않았다. AI는 머지하지 않는다.
- Nginx·공통 설정 변경이므로 머지 시 저장소 규칙에 따른 담당자 승인이 필요하다.

### 초기 도입 커밋 기록

사용자의 원자적 커밋 요청에 따라 두 단위로 나눈다.

- 백엔드: `chore: [S15P31A303-178] springdoc-openapi 문서화 구성` — 아래 1~8, 11~12번 파일.
- 개발 서버: `chore: [S15P31A303-178] 개발 서버 Swagger 경로 연결` — 아래 9~10번 파일.

2026-10-31 사용자 승인 범위인 아래 파일만 경로별로 개별 stage한다.

1. `backend/build.gradle`
2. `backend/src/main/resources/application.yml`
3. `backend/src/main/java/com/oinkoink/global/config/OpenApiConfig.java`
4. `backend/src/main/java/com/oinkoink/global/config/package-info.java`
5. `backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentController.java`
6. `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`
7. `backend/src/test/java/com/oinkoink/global/config/OpenApiDisabledTest.java`
8. `backend/README.md`
9. `infra/nginx/conf.d/oinkoink.conf`
10. `infra/nginx/README.md`
11. `docs/plan/backend/S15P31A303-178-openapi-docs.md`
12. `docs/result/backend/S15P31A303-178-openapi-docs.md`

stage 후 git status·git diff --cached로 승인 범위를 확인한다. 커밋 승인과 push·MR 승인은 별도다.
## 6. 후속 변경 — HTTP 계약·문서·예시 분리

사용자가 2026-10-31 공식 자료 조사 결과의 적용을 승인했다. 생성 문서의 내용을 줄이지 않고 요청 처리 구현과 계약을 분리했다.

### 구조·코드

- `NoticeJudgmentController`는 25줄이며 API 인터페이스 구현·생성자·서비스 호출·응답 생성만 남긴다.
- `NoticeJudgmentApi`에 기존 매핑·헤더·경로 변수·Pattern 검증·반환 타입·Swagger 애너테이션을 모았다. 경로 변수 이름을 명시하고 구현체에 입력 제약을 중복하지 않는다.
- 같은 presentation 패키지의 package-private `NoticeJudgmentExamples`에 JSON 예시 5개를 컴파일타임 상수로 옮겼다. 내용·응답 스키마는 유지한다.
- 새 패키지·의존성·범용 Customizer·커스텀 애너테이션은 추가하지 않았다. 현재 한 API의 배치 정리로 한정하고 반복이 확인되지 않은 공통 응답 추상화는 도입하지 않았다.
- 사용자 확인에 따라 후속으로 보강했던 필수 파라미터·Pattern·예시 검사 9줄을 제거했다. OpenApiDocumentationTest는 기존 커밋과 동일하며, 기존 문서·Controller 테스트와 전체 OpenAPI 비교로 검증한다.
- `backend/README.md`에 계약/구현/예시 배치, 검증 제약 상속과 생성 명세·HTTP 검증 기준 및 공식 출처를 기록했다. API 경로·사용법과 함께 읽는 기존 문서를 원본으로 유지한다.
- 판정 README의 presentation 클래스 목록과 계획서를 반영했다. 공개 계약·계층 의존 정책을 바꾸지 않아 별도 ADR을 신설하지 않고 README에 배치 기준과 근거를 남겼다.

### 검증

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat --init-script build/verification/mockito-agent.init.gradle build` | 성공(36초). Checkstyle main/test·NullAway·전체 118개 테스트, 실패·오류·생략 0. 기존 한글 경로 agent 우회 조건은 4절과 동일 |
| 변경 전·후 `/v3/api-docs` 전체 JSON의 객체 키 정규화 후 비교 | 구조적으로 동일. paths·parameters·required·pattern·responses·examples·schemas·tags·servers 전체 보존 |
| 새 구성 `bootTestRun --args='--server.port=18081 --management.server.port=18091'` | 시작 성공. `/swagger-ui.html`이 UI로 이동 후 HTTP 200·Swagger HTML 확인 |
| 기존 Controller 회귀 테스트 | 인터페이스로 이동한 ID Pattern 검증·헤더 바인딩·오류 매핑을 포함해 통과 |
| 추가 검사 9줄 제거 후 `test --tests '*OpenApiDocumentationTest' --tests '*NoticeJudgmentControllerTest' checkstyleTest` (동일 로컬 agent init script) | 성공. 기존 테스트 9개 통과, 실패·오류·생략 0, Checkstyle 통과. 테스트 파일의 HEAD 대비 diff 없음 |
| `git diff --check` | 성공 |

변경 전·후 명세 파일은 Git 제외된 `backend/build/verification/openapi-before-interface.json`, `openapi-after-interface.json`에만 보관한다. Nginx 설정·경로는 변경하지 않아 이전 프록시 검증을 반복하지 않았다. 이번 후속 변경의 원격 CI·개발 서버 배포는 아직 실행하지 않았다.

### 후속 커밋·push — 사용자 승인

메시지: `refactor: [S15P31A303-178] API 계약과 Swagger 예시 분리`

2026-10-31 사용자가 승인한 다음 7개 파일만 개별 stage한다.

1. `backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentController.java`
2. `backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentApi.java`
3. `backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentExamples.java`
4. `backend/README.md`
5. `backend/src/main/java/com/oinkoink/domain/judgment/README.md`
6. `docs/plan/backend/S15P31A303-178-openapi-docs.md`
7. `docs/result/backend/S15P31A303-178-openapi-docs.md`

2026-10-31 사용자가 후속 변경의 커밋·push를 승인했다. 전달 대상은 `origin/chore/S15P31A303-178-openapi-docs`와 기존 MR !65다. 머지·개발 서버 배포는 사람이 확인한다.
