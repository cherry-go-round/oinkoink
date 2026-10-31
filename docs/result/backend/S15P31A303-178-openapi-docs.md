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
- 전달 상태: Jira 진행 중. 사용자 브라우저 확인·커밋 승인 완료. 아래 두 단위의 로컬 커밋으로 전달한다. 미push·MR 미생성·미배포·미머지. AI는 머지하지 않는다.
- Nginx·공통 설정 변경이므로 머지 시 저장소 규칙에 따른 담당자 승인이 필요하다.

### 커밋 계획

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
