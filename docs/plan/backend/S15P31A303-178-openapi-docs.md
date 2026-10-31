# S15P31A303-178 — springdoc-openapi 기반 API 문서화 도입

## 티켓·완료 기준

- 티켓: [S15P31A303-178](https://ssafy.atlassian.net/browse/S15P31A303-178)
- 브랜치: `chore/S15P31A303-178-openapi-docs`
- 작업 크기: 보통. 백엔드 의존성·문서 설정과 개발 서버 문서 경로를 변경한다.
- 기준: 최신 `origin/develop`에서 분리. 계획 작성 전 작업 트리가 깨끗함을 확인했다.
- 완료 기준:
  - [ ] Spring Boot 4.1.2와 호환되는 springdoc-openapi 도입
  - [ ] OpenAPI JSON·Swagger UI 접근과 대표 API 호출 가능
  - [ ] 판정 조회의 입력·성공·오류 응답과 대표 예시 표시
  - [ ] 로컬·개발 서버 접근 경로와 활성화 방법 기록
  - [ ] 기존 업무 API 계약 유지 및 Gradle build·문서 검증 결과 기록

## 왜 필요한가

FE·BE가 구현된 API의 요청·응답 구조를 확인하고 직접 호출할 수 있는 문서를 제공한다. 기존 Markdown API 명세는 업무 규칙·목표 계약을 관리하며 생성 문서는 현재 구현을 설명한다.

## 할 일 — 파일 단위

- `backend/build.gradle`: Spring MVC용 `springdoc-openapi-starter-webmvc-ui:3.2.0` 추가. 공식 호환표에서 Boot 4.1.x 지원을 확인했다.
- `backend/src/main/resources/application.yml`: 공개 업무 API만 문서화하고 문서·UI 활성화를 환경변수로 조절한다. 기존 업무 API·Actuator 경로는 유지한다.
- `backend/src/main/java/com/oinkoink/global/config/OpenApiConfig.java`, `package-info.java`: API 제목·설명 등 공통 OpenAPI 설정. 새 패키지의 JSpecify null 계약을 적용한다.
- `backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentController.java`: 경로 변수·임시 사용자 헤더·성공 응답·대표 오류와 예시를 문서화한다. 기존 Controller·DTO·Python 계약의 동작은 변경하지 않는다.
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`, `OpenApiDisabledTest.java`: 생성 명세에 실제 판정 경로·헤더·응답 스키마가 나타나는지, UI 리다이렉트·정적 리소스 접근이 가능한지 검사한다. DB가 필요한 경우 기존 Testcontainers 설정을 사용한다.
- `infra/nginx/conf.d/oinkoink.conf`: 기본 문서 경로 `/swagger-ui.html`, `/swagger-ui/`, `/v3/api-docs`와 하위 경로를 백엔드로 전달한다. 기존 `/api/`·FE·관리 포트 라우팅은 유지한다. 실제 UI의 요청 경로를 확인해 필요한 범위만 추가한다.
- `backend/README.md`, `infra/nginx/README.md`: 로컬·개발 서버 문서 접근, 활성화·비활성화, 후속 API 문서 작성 기준을 기록한다.
- `docs/result/backend/S15P31A303-178-openapi-docs.md`: 실제 변경·검증·미완료 항목을 기록한다.

## 검증 — 단계 → 확인 방법

- 회귀·스타일·정적 null 검사 → `backend`에서 `.\gradlew.bat build` 실행. DB 통합 테스트에는 Docker가 필요하다.
- 명세 → `/v3/api-docs`의 실제 경로·필수 헤더·ApiResponse 데이터 구조·오류 응답·예시 확인. 생성 문서가 공통 예외 처리기의 응답으로 잘못 덮이지 않는지 확인한다.
- UI → `/swagger-ui.html`에서 UI·명세를 로드하고 대표 판정 API를 호출한다. 개발용 fixture를 사용하며 실제 개인정보는 사용하지 않는다.
- Nginx → 컨테이너를 이용해 `nginx -t` 및 문서 경로·UI 리소스·명세 요청의 프록시 동작을 확인한다. 가능한 경우 로컬 프록시를 통해 대표 호출도 확인한다.
- 환경 제어 → 문서 비활성화 시 UI와 명세가 제공되지 않는지 확인한다.
- 실제 개발 서버 배포·검증은 push·MR·사람의 머지 이후 수행하므로 로컬 검증과 구분해 기록한다.
- 실행 불가 항목은 사유를 기록하고 통과로 표시하지 않는다.
- 로컬 환경 보완: 일반 build에서 기존 한글 경로 Mockito agent 문제가 재현됐다. 이전 티켓에서 사용한 Git 제외 파일 `build/verification/mockito-agent.init.gradle`로 agent를 선로딩해 전체 검증한다. 빌드·CI 설정 자체는 바꾸지 않는다.

## 하지 않을 것

- FE 타입·클라이언트 자동 생성, Spring REST Docs·apiDoc 도입
- 신규 업무 API·인증 구현, 기존 API의 URL·상태 코드·JSON 변경
- 도메인 모델·외부 Python DTO의 문서화 목적 리팩터링
- 실제 서버 직접 수정·배포, 승인 없는 커밋·push·MR

## 확인된 결정

- 2026-10-31 사용자 확인: 개발 서버에서도 Swagger UI를 제공한다. Nginx 문서 경로 연결을 포함해 구현한다. 기본 활성화하고 필요하면 환경변수로 비활성화한다.

## 참고

- [springdoc 공식 문서](https://springdoc.org/)
- [공통 응답 ADR 0002](../../../backend/docs/adr/0002-common-api-response-and-errors.md)
- [티켓 작업 절차](../../workflows/ticket-workflow.md)

## 후속 변경 — API 계약과 문서 분리 (사용자 승인)

- 승인: 2026-10-31 사용자가 공식 자료 조사 결과의 API 인터페이스·JSON 예시 상수 분리를 적용하도록 요청했다.
- `NoticeJudgmentApi.java`: 기존 URL·헤더·경로 변수·Pattern 검증·반환 타입·Swagger 설명을 한 곳에 선언한다. 구현체에는 매핑·파라미터 제약을 중복하지 않는다.
- `NoticeJudgmentExamples.java`: 기존 JSON 예시 5개를 그대로 옮긴 컴파일타임 상수. 별도 로더·범용 Customizer·API별 커스텀 애너테이션은 추가하지 않는다.
- `NoticeJudgmentController.java`: API 인터페이스 구현, 서비스 호출·응답 생성만 유지한다.
- 검증은 기존 OpenApiDocumentationTest·Controller 회귀 테스트와 변경 전·후 OpenAPI 전체 비교를 사용한다. 사용자 확인에 따라 후속으로 보강했던 필수 파라미터·Pattern·예시 검사 9줄은 제거하고 테스트 파일은 기존 커밋 그대로 유지한다.
- `backend/README.md`: 계약·구현·예시의 위치, 검증 제약의 상속 규칙과 공식 근거를 기록한다. 판정 README의 클래스 목록도 반영한다.
- 검증: 변경 전·후 실제 생성 OpenAPI 명세 비교, 기존 로컬 agent 우회로 전체 build, 필요한 UI 표시 확인. Nginx·외부 계약·새 의존성 변경은 없다.
- 작업 크기와 설계는 위 사용자 요청으로 확인받았다. 커밋·push·MR 갱신 승인은 후속 변경 범위에 대해 별도로 받는다.
