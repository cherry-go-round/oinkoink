# S15P31A303-379 — 직접 추가 할 일 API

## 1. 머리말

- 티켓: [S15P31A303-379](https://ssafy.atlassian.net/browse/S15P31A303-379)
- 브랜치: `feat/S15P31A303-379-custom-tasks`
- 계획서: [구현 계획](../../plan/backend/S15P31A303-379-custom-tasks.md)
- 요약: 신청 연결 없는 CUSTOM, 본인 CRUD·완료/해제와 후속 일정용 조회를 구현했다.

## 2. 구조

- preparation의 domain 입력 규칙, application 사용 사례·조회 DTO, infrastructure JDBC, presentation HTTP를 추가했다.
- 신규 Flyway 마이그레이션이 기존 CUSTOM 회원을 역참조해 이관하고 회원 FK·신청/회원 복합 FK·종류별 소유 제약을 추가한다.
- HTTP 계약은 API 명세, 저장 결정은 ADR 0010에 기록했다.

## 3. 코드

- 회원 ID는 인증에서만 받는다. 모든 조회·변경 SQL은 member_id와 CUSTOM 조건을 포함한다.
- 신청 연결은 기존 ApplicationCardQuery 공개 계약으로 검사하고 DB 복합 FK로 소유권 불일치를 강제 차단한다.
- CUSTOM만 연결을 생략하거나 바꿀 수 있고 다른 종류의 기존 불변 조건과 제출 후 읽기 전용 조건은 유지한다.
- 일반 수정과 완료 변경의 UPDATE 칼럼을 분리해 서로 덮어쓰지 않는다. 완료는 같은 값 반복 저장을 허용한다.
- 공고 판본·차수에 CUSTOM을 연결하지 않으며 정정 차수 활성화 후 값 유지를 검사한다.
- 연결된 신청 삭제 시 CASCADE, 연결 없는 항목은 회원 삭제 시 CASCADE다.
- 가독성: HTTP 요청·도메인 입력·공개 결과를 분리했다. 소유 범위 SQL을 한 상수로 유지하고 생성·수정 바인딩을 공유한다. 새 계층을 위한 불필요한 Repository 인터페이스는 두지 않았다.
- 한계: JDBC 저장소가 공개 결과 DTO로 매핑한다. 범위가 작은 CUSTOM 사용 사례에 한정한 선택이다.

## 4. 검증 결과

- 최초 compileJava: NullAway가 nullable 예외 메시지를 잡았고 고정 메시지로 수정했다. 이후 컴파일 통과.
- 첫 build: DB 서비스 테스트 5건 포함 테스트 단계 통과, 새 파일 CRLF로 Checkstyle 실패. LF로 수정했다.
- 두 번째 build: 추가 테스트 포함 실행. 시각 포맷 주석을 추가한 두 줄의 길이 경고를 수정했다.
- `.\gradlew.bat checkstyleMain`: 수정 후 성공(compileJava·NullAway 포함).
- 최종 `.\gradlew.bat build`: 성공(1분 55초). 컴파일·NullAway·Checkstyle·전체 테스트 498건 통과, 실패 0·오류 0. 신규 CustomTaskServiceTest 8건·CustomTaskControllerTest 2건 포함. 이후 문서만 수정했다.
- rebase 후 `.\gradlew.bat build`: 성공(3분 6초), 전체 498건 실패 0. 이후 결과 문서만 수정했다.
- git diff --check: 통과.
- 브랜치 생성 전 origin/develop 4c978d9를 fetch했다. 마지막 fetch에서 origin/develop이 e61bdf1로 전진했다. AI 판정·FE 온보딩·BE 테스트 시각과 application.yml 변경이 들어왔다. 미커밋 작업이 있어 저장소 규칙에 따라 임의 stash/임시 커밋·rebase를 하지 않았다. 후속 사용자 승인으로 두 커밋 생성 후 origin/develop(e61bdf1)에 충돌 없이 rebase했다. 반영 후 build 결과는 아래 추가 기록을 따른다.
- 새 DB 생성 경로에서 Flyway 적용을 검증한다. 실제 운영 데이터가 들어 있는 DB에 대한 업그레이드 리허설은 하지 않았다.
- MockMvc는 principal 주입·필터 비활성화로 바인딩·입력 오류를 검사했다. 추가로 아래 실제 curl/JWT 검사를 완료했다.

### 실제 서버 curl 검사 (2026-11-05)

- 실행: `backend`에서 `.\gradlew.bat bootTestRun --args="--server.port=18079 --server.address=127.0.0.1 --management.server.port=18080 --management.server.address=127.0.0.1"`.
- 일회용 PostgreSQL 18.6(Testcontainers)에 Flyway 14개가 적용된 로컬 서버 사용. 운영·개발 DB는 변경하지 않았다.
- curl.exe의 HTTP 본문과 상태를 파싱하고 assertion으로 총 26건 확인. 로그인 응답 JWT는 메모리에서만 사용하고 문서·결과 파일에 기록하지 않았다.
- 토큰 없음·잘못된 토큰 → 401 UNAUTHORIZED.
- QA 계정 2개 실제 `/api/auth/login` → 200, 서버가 발급한 Access 토큰으로 후속 호출.
- 연결/기한 없는 항목 생성 → 201, 재조회 값 일치.
- 타인 조회·수정·완료·삭제 → 404 CUSTOM_TASK_NOT_FOUND.
- 공백 제목·길이 초과·날짜 없는 시각·완료 값 누락·역전 범위 → 400 VALIDATION_FAILED. 잘못된 날짜 형식 → 400 MALFORMED_REQUEST.
- 없는 신청·타인 신청 연결 → 404 APPLICATION_NOT_FOUND.
- 완료 후 일반 수정해도 완료 유지, 해제해도 제목 유지. 시각 응답은 12:30이며 날짜 범위 양 끝 포함 조회 확인.
- 본인 신청 연결·연결 해제 → 200. 연결 검사용 신청은 이번 일회용 컨테이너에만 SQL fixture로 생성했다. 310 등록 API 검증은 아니다.
- 삭제 → 200, 삭제 후 조회 → 404.
- 결과 상태 요약은 빌드 산출물 `backend/build/curl-379-results.json`에 저장(커밋 제외). 검사 후 테스트 서버·컨테이너 정리.

## 5. 남은 것·위험

- FE 화면·310 등록부터의 실제 사용자 흐름은 연결하지 않았다. fixture 검증을 UI 검증으로 간주하지 않는다.
- 신규 계약은 저장소 명세에 반영했으며 외부 Notion 동기화·FE 담당자 공유는 하지 않았다.
- DB 변경이므로 사람의 머지 전에 DB 담당자 승인이 필요하다.
- 미충족 완료 기준: 코드 리뷰·실제 머지. Jira는 진행 중으로 유지한다.
- 사용자 승인으로 기능과 문서 두 커밋으로 나누었다. push·MR 생성도 승인받았으며 검증 후 origin 작업 브랜치 → develop으로 전달한다. 기존 375 frontend-handoff 문서는 변경하지 않았다.

## 원문 대조

Google Drive 공유문서함의 Notion 동기화 사본을 대조했다.
- [PRE 준비·서류](https://docs.google.com/document/d/1JbtucS35KiNuX1XQd4zMGz9Xsdvf4KbonYMYe6VlddM/edit): 제목·선택 기한·메모, 수정·삭제·완료, 정정 후 직접 입력 유지에 부합한다. 완료한 항목도 범위 조회에 포함한다. 달력 마커·취소선은 254·FE 범위다.
- [FE-BE API 명세서](https://docs.google.com/document/d/1KgGx5qFu374LsSQXEVmADzWGKUrDw76jrMulj1LX_lc/edit): 직접 할 일 상세 HTTP 계약은 없어 승인된 계획에서 추가한 계약이다. 노션 원문의 엔드포인트를 그대로 옮긴 것으로 표현하지 않는다.

## 커밋 구성

- 기능·마이그레이션·테스트: `feat: [S15P31A303-379] 직접 추가 할 일 API와 회원 소유권 구현`
- API 명세·ADR·계획·결과: `docs: [S15P31A303-379] 할 일 API 계약과 검증 결과 기록`
- 사용자 승인 범위의 다음 파일을 각각 개별 경로로 stage했다. 디렉터리·와일드카드 staging은 하지 않았다.

- `backend/docs/adr/README.md`
- `backend/docs/adr/0010-custom-task-ownership.md`
- `backend/src/main/java/com/oinkoink/domain/README.md`
- `backend/src/main/java/com/oinkoink/domain/preparation/application/CustomTask.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/application/CustomTaskNotFoundException.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/application/CustomTaskService.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/application/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/domain/CustomTaskInput.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/domain/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/infrastructure/CustomTaskRepository.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/infrastructure/package-info.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/presentation/CustomTaskController.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/presentation/CustomTaskExceptionHandler.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/presentation/package-info.java`
- `backend/src/main/resources/db/migration/V202611051100__support_unlinked_custom_tasks.sql`
- `backend/src/test/java/com/oinkoink/domain/preparation/CustomTaskControllerTest.java`
- `backend/src/test/java/com/oinkoink/domain/preparation/CustomTaskServiceTest.java`
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`
- `docs/api/notice-analysis-api.md`
- `docs/plan/backend/S15P31A303-379-custom-tasks.md`
- `docs/result/backend/S15P31A303-379-custom-tasks.md`
