# S15P31A303-53 — 공통 응답 형식과 전역 예외 처리

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-53
- 브랜치: `feat/S15P31A303-53-common-api-response`
- 사용자와 합의한 범위: 공통 성공·실패 응답, 전역 예외 처리·오류 코드, 기존 판정 API 소급 적용, 최소 로깅 정책과 README 안내.
- 완료 기준:
  - [ ] 성공은 `{ "success": true, "data": ... }`, 실패는 `{ "success": false, "error": { "code": ..., "message": ... } }`로 제공한다. 해당하지 않는 최상위 필드는 생략한다.
  - [ ] HTTP 상태 코드와 별도로 오류 코드를 정의하고 입력 검증 오류에는 필드별 사유를 제공한다. 거절된 입력값은 포함하지 않는다.
  - [ ] 기존 판정 조회의 응답 데이터를 data로 감싸고, FAILED·UPDATING 등 업무 상태는 기존처럼 HTTP 200으로 유지한다.
  - [ ] 예상된 4xx는 INFO·스택 생략, 예상하지 못한 5xx는 ERROR·스택 포함으로 전역 처리기에서 한 번 기록한다.
  - [ ] README에 응답 형식·오류 코드·로깅 정책을 기록하고 관련 테스트를 통과한다.

## 왜 필요한가

현재 판정 API는 결과 DTO를 직접 반환하며, 입력 오류·공고 버전 부재·서버 오류의 응답 형식이 통일되어 있지 않다. 프런트엔드가 HTTP 상태와 안정적인 오류 코드로 처리할 수 있게 하고 서버 로그도 같은 코드로 검색할 수 있게 한다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/global/response/ApiResponse.java`: 성공·실패 공통 응답. Controller가 성공 응답을 명시적으로 생성하고 전역 자동 래핑은 도입하지 않는다.
- `backend/src/main/java/com/oinkoink/global/error/`: 오류 응답·입력 오류 DTO, 공통 오류 코드와 전역 예외 처리기. 입력 검증, 필수 헤더·파라미터 누락, 잘못된 JSON·자료형, 존재하지 않는 경로, 미지원 메서드·미디어 타입 및 예상하지 못한 예외를 구분한다. 프레임워크의 HTTP 상태와 필요한 응답 헤더를 보존한다.
- `backend/src/main/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentController.java`: 기존 결과 DTO를 공통 응답의 data로 감싼다.
- `backend/src/main/java/com/oinkoink/domain/judgment/presentation/` 또는 전역 처리기의 명시적 예외 매핑: 기존 NoticeVersionNotFoundException을 NOTICE_VERSION_NOT_FOUND·404로 변환한다. 전역 코드가 업무 모듈에 의존하지 않도록 업무 전용 처리는 해당 모듈에서 담당한다. 기존 application 예외의 @ResponseStatus는 유지한다.
- `backend/src/test/java/com/oinkoink/domain/judgment/presentation/NoticeJudgmentControllerTest.java`: 성공 래핑·업무 실패 200·404·헤더 및 입력 오류 계약 검증.
- `backend/src/test/java/com/oinkoink/global/`: 테스트용 Controller를 사용한 웹 계층 테스트로 JSON·검증·바인딩·라우팅 오류와 500 응답, 내부 정보 비노출, 로그 수준·키·중복·민감 정보 비노출을 검증한다. 필요하면 Actuator 응답이 래핑되지 않음을 통합 테스트로 검증한다.
- `backend/README.md`, `backend/src/main/java/com/oinkoink/global/README.md`, `backend/src/main/java/com/oinkoink/domain/judgment/README.md`: 실제 응답 형식·오류 코드·Controller의 사용법과 로그 정책을 반영한다.
- `backend/docs/adr/0002-common-api-response-and-errors.md`, `backend/docs/adr/README.md`: 성공 응답을 Controller에서 명시적으로 래핑하는 선택·대안·비용을 기록한다. API 계약·예외 처리 책임·로깅 사용 규칙은 README에서 관리한다. 계획 확인 전에는 Accepted로 기록하지 않는다.
- `backend/docs/adr/0003-string-error-identifiers.md`: 문자열 오류 식별자를 유지하고 별도 숫자 코드를 추가하지 않는 결정·대안·공식 근거·재검토 조건을 기록한다. 사용자 확인에 따라 문서만 추가하며 오류 응답 계약과 코드는 유지한다.
- `docs/result/backend/S15P31A303-53-common-api-response.md`: 실제 변경·검증·남은 사항을 결과 템플릿에 따라 기록한다.

### 오류·로깅 정책

- 공통 오류 코드 예: VALIDATION_FAILED, MALFORMED_REQUEST, MISSING_REQUIRED_HEADER, MISSING_REQUIRED_PARAMETER, TYPE_MISMATCH, RESOURCE_NOT_FOUND, METHOD_NOT_ALLOWED, UNSUPPORTED_MEDIA_TYPE, NOT_ACCEPTABLE, INTERNAL_SERVER_ERROR. 실제 구현에서 지원하는 예외와 일치하도록 확정한다.
- 업무 오류 코드: NOTICE_VERSION_NOT_FOUND. 기존 판정 failureReason과 혼합하지 않는다.
- 메시지 키: `code`, `status`, `method`, `path`. 예외 객체는 예상하지 못한 5xx에만 전달한다.
- 기존 SLF4J·Spring Boot 콘솔 로그를 사용한다. 일반 입력 오류는 INFO, 복구 가능한 이상 상황의 기존 WARN은 유지한다.
- 요청 본문·인증 헤더·프로필·쿼리 문자열·거절된 입력값 및 예외 메시지를 일괄 기록하지 않는다. path도 사용자 입력이 포함될 수 있으므로 가능한 경우 실제 URI 대신 매칭된 라우트 패턴을 기록하고 로그 개행을 방지한다.
- 예상하지 못한 5xx의 스택 트레이스에는 예외 메시지가 포함될 수 있다. 요청값을 명시적으로 로그에 덧붙이지 않으며 민감값이 예외 메시지에 포함되는 모든 상황을 완전히 차단한다고 보장하지 않는다.

## 검증 — 단계 → 확인 방법

- 기존 외부 계약 영향 확인 → 판정 DTO 내부 필드·HTTP 상태·Python snake_case 계약이 유지되고 성공 본문 위치만 data로 이동하는지 diff 검토.
- 웹 응답·로그 회귀 검증 → 관련 MockMvc 테스트로 오류 코드·상태·응답 형식·입력 비노출·로깅 정책 확인.
- 전체 검증 → `backend`에서 `.\gradlew.bat build` 실행. Checkstyle main/test·빌드·전체 테스트를 수행하며 Testcontainers PostgreSQL용 Docker가 필요하다. 실행 불가·실패는 실제 사유를 결과에 기록한다.
- 문서·변경 검토 → README·ADR·결과 문서의 내용과 링크 및 `git diff --check` 확인.
- 커밋 전 최신 기준 확인 → 저장소 절차에 따라 원격 develop 변경 여부를 확인하고 필요한 경우 반영 후 영향받는 검증을 수행한다. 사용자 변경이 있으면 임의 stash·커밋하지 않는다.

## 하지 않을 것

- health API 추가·변경, Actuator 응답 래핑.
- Python API 계약·판정 계산·재사용·저장 정책 변경.
- 프런트엔드 구현 수정, 목표 API 명세의 미구현 기능 구현.
- DB 마이그레이션, 인증 도입, 로깅 의존성 추가, JSON 로그·로그 수집 인프라·요청 추적 ID 도입.
- 별도 공유용 응답 명세 문서 작성 또는 외부 서비스에 문서·메시지 게시.
- 사용자 승인 없는 커밋·push·MR 생성, AI 머지.

## 열린 질문

- 없음. 합의한 응답 형식과 로깅 정책을 적용한다. 성공 본문이 data 아래로 이동하므로 기존 소비자는 이후 응답 읽기 위치를 맞춰야 한다.
