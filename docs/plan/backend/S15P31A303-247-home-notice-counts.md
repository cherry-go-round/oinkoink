# S15P31A303-247 — 홈 공고 건수 API(A20)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-247
- 브랜치: `feat/S15P31A303-247-home-notice-counts`
- 크기: 보통. 기존 집계 재사용과 홈 엔드포인트 추가, 지역 입력 계약 명확화.
- 기준: 최신 `origin/develop`의 A20 및 홈 호출 구성. 이 계획은 247 중 A20만 다루며 A21·A22는 미구현으로 남긴다. Jira 분리·본문 수정은 별도 작업이다.
- 완료 기준:
  - [ ] 로그인한 사용자가 `GET /api/me/home/notice-counts`로 `upcomingCount`, `openCount`를 받는다. 명세의 경로에 기존 서버 공통 `/api` 접두사를 적용한다.
  - [ ] `region`은 행안부 법정동 기준 앞 5자리 문자열을 반복 전달한다. 생략하면 전국이며 복수 지역은 OR로 적용한다.
  - [ ] 동일 지역·접수 상태·기준 시각에서 A11 목록 총건수와 A20 건수가 같다.
  - [ ] 판정 API·프로필·신청 기록 조회 없이 집계하며 0건은 0, 실패는 공통 오류로 구분한다.
  - [ ] 지역·상태·중복·인증·오류 회귀 검사와 backend 빌드를 통과한다.

## 왜 필요한가

홈의 접수 전·접수 중 두 칸은 독립적인 공고 집계다. 신청 카드·중복신청 안내를 기다리지 않고 제공할 수 있다.
FE는 공식 법정동 자료로 지역 목록과 관심 지역을 기기에 저장하고 BE에는 코드를 전달한다.
BE의 기존 지역 사전과 모집단위 연결을 사용하므로 지역 목록 API나 새 저장 구조는 필요하지 않다.

## 구현 결정

- 응답 데이터는 기존 공통 `ApiResponse` 안에 `{"upcomingCount": 5, "openCount": 12}`를 둔다. 두 필드는 long으로 센다.
- A20 입력은 실제 사전에 존재하는 5자리 코드만 허용한다. 공백·이름·잘못된 길이·존재하지 않는 코드는 HTTP 400 공통 필터 오류로 처리한다. 전국은 `region` 생략으로 표현한다.
- A11의 기존 지역 이름 입력 호환성은 보존한다. A11·A13의 기존 코드 입력 지원을 명세에 명시해 홈에서 코드와 접수 상태를 그대로 전달할 수 있게 한다. A21의 코드 전환은 후속 범위로 명시한다.
- A11의 노출 범위·현재 버전·취소 제외·지역 포함·접수 상태 규칙을 재사용한다. `UPCOMING`은 기존 목록과 동일하게 `BEFORE_RECEIPT`와 `UNKNOWN`, `OPEN`은 `RECEIVING`을 센다. 일정 미확인 공고를 A20만 별도 제외하지 않는다.
- 명시적 전국 공고는 모든 지역에 포함한다. 지역 미확인을 전국으로 간주하지 않는다. 선택 지역 또는 모집단위가 겹쳐도 공고는 각 칸에서 한 번만 센다.
- 두 건수는 한 번 읽은 공고 후보와 하나의 KST 기준 시각으로 계산한다. `countNotices`를 두 번 호출해 후보 조회와 시각 계산을 반복하지 않는다.
- 공고 조회·상태 계산·지역 필터는 notice 모듈에 둔다. 단일 notice 조회를 위해 별도 home 업무 모듈을 만들지 않는다.
- ADR 0006의 공식 코드·지역 연결 결정은 유지한다. 코드 기반 외부 입력과 기기 지역 목록 소유권은 후속 ADR에 기록하며 FE SQLite 자체는 구현하지 않는다.

## 할 일 — 파일 단위

| 파일 | 변경과 목적 |
| --- | --- |
| `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeListApi.java`, `NoticeListController.java`, `HomeNoticeCountRequest.java` | A20 전용 경로·JWT 사용자 식별·지역 코드 입력·OpenAPI 정상 및 오류 예시. 기존 presentation 패키지 사용 |
| `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeListService.java` | 홈 두 건수 집계 메서드. 기존 후보 조회·지역 검증·상태 계산을 필요한 만큼 재사용하고 판정 경로는 호출하지 않음 |
| `backend/src/main/java/com/oinkoink/domain/notice/application/HomeNoticeCountResponse.java` | 두 건수의 응답 DTO |
| `NoticeListServiceTest.java`, `NoticeListReaderTest.java`, `global/config/OpenApiDocumentationTest.java` | 서비스 집계, 실제 PostgreSQL 조회, HTTP 계약·인증·오류 회귀 검사. 기존 서비스·DB 통합 테스트를 확장하고 OpenAPI 경로·쿼리·바디 없음도 검증 |
| `docs/api/notice-analysis-api.md`, `docs/api/notice-list-api.md` | A20 코드 요청 예시·생략/복수/잘못된 코드·건수 규칙, A11·A13 코드 지원. 홈 지역 목록 API 필수라는 기존 설명을 기기 보관 방향으로 정정하고 A21 전환은 후속으로 표시 |
| `backend/docs/adr/<다음 번호>-region-code-api-contract.md`, `backend/docs/adr/README.md` | 공식 5자리 코드 통신, FE 기기 목록, 기존 이름 입력 호환성 결정 기록. 작성 시 번호 재확인 |
| `backend/src/main/java/com/oinkoink/domain/notice/README.md` | A20의 책임과 기존 집계 재사용 설명 |
| `docs/result/backend/S15P31A303-247-home-notice-counts.md` | 실제 변경·검사 결과·A21/A22 및 FE 연동 미완료 상태 기록 |

Java 수정 전 backend 네이밍·가독성 문서와 최신 관련 ADR을 읽는다. 공통 응답·인증 설정·DB 스키마는 기존 것을 사용한다.

## 검증 — 단계 → 확인 방법

- 지역 검증 → 단일/복수 코드, 중복 코드, 시·도 전체/시군구/일반구, 세종, 전국 공고 포함, 미확인 제외, 미등록 코드 400.
- 집계 검증 → 접수 예정·접수 중·마감·일정 미확인·수시 접수·취소 공고·빈 결과. 고정 Clock으로 시작/종료 경계 확인.
- 공고 단위 검증 → 여러 모집단위·지역 연결과 겹친 선택 지역에서도 중복 집계하지 않음.
- 목록 일치 → 같은 fixture와 고정 시각에서 A11의 UPCOMING/OPEN 총건수와 각각 비교. 기존 목록의 일정 계산을 재설계하지 않음.
- 의존성 검증 → 홈 집계 시 판정 클라이언트 호출이 없음을 검사. 조회 예외를 0으로 바꾸지 않음.
- HTTP/DB 검증 → 실제 PostgreSQL 지역 연결 fixture로 요청·응답, 미인증 401, 입력 오류 400, 공통 응답 래핑 확인. Docker/Testcontainers 필요.
- 전체 검사 → `backend`에서 `.\gradlew.bat build` 한 번 실행. Checkstyle·NullAway·테스트·빌드 결과를 기록하고 실행 불가 항목은 사유를 남김.
- 계획서만 작성한 현재 단계는 애플리케이션 검사를 실행하지 않는다. 구현 후 문서·OpenAPI·diff를 함께 검토한다.

## 하지 않을 것

- A21 주간 일정·A22 신청 카드, 188·243·246·252 구현.
- FE SQLite·지역 선택 화면·관심 지역 저장·332 화면 연동.
- Jira 티켓 분리·완료 처리, 커밋·push·MR·머지.
- 지역 사전 재생성·기존 마이그레이션 수정·운영 DB 변경.
- 목록의 일정 판정 규칙 개편, 판정 집계, 공급계획 집계, 대규모 조회 구조 개편.

## 열린 질문

- 위 제안대로 A11과 일치하도록 일정 미확인 공고를 `upcomingCount`에 포함할지 계획 승인 시 확인한다. 이를 제외하려면 A11과의 일치 요구 및 명세를 먼저 조정해야 한다.
- 응답 필드는 최신 A20 계약을 따른다. 지역 코드 전달은 사용자 합의 사항이며 FE 담당자 공유·실화면 검증은 구현과 구분해 남긴다.
- 247 전체 완료가 아닌 A20 부분 구현이다. A21·A22를 별도 티켓으로 분리할지는 이 계획에서 실행하지 않는다.

## 구현 시 구체화

- JWT 검증은 기존 SecurityFilterChain을 재사용한다. 회원별 집계가 아니므로 Controller에서 회원 ID를 꺼내지 않는다.
- DB 통합 테스트에서 빈 region이 빈 목록으로 바인딩됨을 확인해 요청 DTO에서 명시적으로 거부한다.
- OpenAPI 경로 수 회귀 검사를 신규 API에 맞게 확장한다. 업무 범위·설계는 유지한다.

- 사용자 요청으로 A20 HTTP 진입점을 기존 NoticeListApi·NoticeListController에 통합한다. 화면 이름의 별도 Controller·Api는 제거하고 URL·입력·응답·집계는 유지한다.
