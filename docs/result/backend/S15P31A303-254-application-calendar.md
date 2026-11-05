# S15P31A303-254 — 신청 일정 달력·날짜별 조회 API

## 1. 머리말

- 티켓: [S15P31A303-254](https://ssafy.atlassian.net/browse/S15P31A303-254)
- 브랜치: `feat/S15P31A303-254-application-calendar`
- 계획서: [승인 계획](../../plan/backend/S15P31A303-254-application-calendar.md)
- 한 줄 요약: 본인의 진행 중 신청 공고 일정과 기한 있는 직접 할 일을 월·날짜별 달력으로 제공한다.

## 2. 구조

- preparation presentation의 `PreparationScheduleController`: 인증 회원 ID와 month/date 요청을 받아 공통 응답으로 반환한다.
- preparation application의 `PreparationScheduleService`, `PreparationScheduleResponse`: 신청·공고·직접 할 일의 공개 계약을 조합하고 출처와 식별자를 전달한다.
- preparation domain의 `SchedulePoint`: 확정 일정의 기간 양 끝과 조회 범위를 판단한다.
- preparation 테스트 3개: 서비스·날짜 규칙, MVC 입력 계약, 실제 DB·보안 통합 테스트.
- 기존 OpenAPI 회귀 검사에 신규 경로를 반영하고 API 명세에 요청·응답·노출 정책을 추가했다.

## 3. 코드

`ApplicationCardQuery.findActiveCards`가 회원 소유권과 진행 중 여부를 제한한다. 직접 입력 신청에는 공고 일정을 생성하지 않는다. `NoticeQuery`에서 현재 버전과 해당 규칙 차수만 읽고 CANCELLED와 미확정 일정을 제외한다. 신청 구분이 지정된 일정은 기록한 구분에 맞춰 표시한다. 같은 공고·일정·지점의 중복은 식별자로 제거한다.

원문 기간의 시작·종료만 표시하고 중간 날짜·없는 시각을 생성하지 않는다. 완료된 직접 할 일과 종료 신청에 연결된 할 일도 기한이 범위 안이면 유지한다. 조회는 read-only이며 직접 할 일 저장·수정 계약을 호출하지 않는다.

가독성 검토: HTTP 날짜 해석, 업무 날짜 규칙, 조회 조합의 책임을 나누고 기존 공개 계약을 그대로 사용했다. 범용 변환 프레임워크나 공통 Repository는 추가하지 않았다. 남은 한계는 신청 카드별 공고 조회가 반복될 수 있다는 점이다. 대량 조회 최적화는 실제 성능 근거가 생기면 별도 검토한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend`에서 `.\gradlew.bat build` | 성공. 컴파일·NullAway·Checkstyle·전체 테스트 통과. 신규 테스트 7건 포함. |
| 이전 전체 검사 | 신규 API로 OpenAPI 경로 수 기대값이 달라 실패. 기대값 39와 신규 경로 검증을 반영했다. 테스트 줄바꿈·import 순서 위반도 수정했다. |
| `git diff --check` | 통과 |
| `bootTestRun --args="--server.port=18080 --management.server.port=18090 --spring.main.banner-mode=off"` + `curl.exe` | 임시 PostgreSQL·실제 HTTP 서버에서 로그인 후 검증. 미인증 401, 월·날짜·윤년·연말 조회 200, 잘못된 날짜·동시 지정·누락 400 확인. |
| curl로 직접 할 일 생성 → 날짜 조회 → 완료 → 날짜 조회 → 삭제 | `source=CUSTOM`, `time=null`, 완료 후 유지 및 `completed=true` 확인. 임시 생성 항목 삭제. |
| `git fetch origin`, `git rev-parse HEAD origin/develop` | 둘 다 `9fa5eab5c91013bd8f0e81e6b600472fe88a6b79`로 일치. rebase 불필요. 미커밋 변경은 stash·임시 커밋하지 않았다. |

애플리케이션 검사를 생략하지 않았다. Java 컴파일·NullAway는 Gradle 도구 체인으로 실행했으며 테스트는 Docker/Testcontainers PostgreSQL을 사용한다.

전체 테스트는 510건, 실패·생략 0건이다. curl은 초기 빈 달력과 직접 할 일 조합을 확인했으며 공고 정정·서류 마감 시각은 위 DB 통합 테스트에서 검증했다. curl 검증용 로컬 서버는 종료했다. 운영·개발 서버 데이터는 변경하지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 사람의 리뷰와 실제 머지. Jira -252는 조회 코드가 develop에 있지만 티켓 조회 시 진행 중이었으므로 그 티켓의 완료를 대신 선언하지 않는다.
- 전달 상태: 사용자 승인에 따라 구현·테스트와 문서의 두 커밋으로 나눠 push·MR 생성한다. 실제 머지는 사람이 진행하며 Jira는 진행 중을 유지한다. 커밋·MR 결과는 채팅에서 링크로 전달한다.
- 기존 미추적 `docs/api/S15P31A303-375-frontend-handoff.md`는 변경하지 않았다.

## 승인된 커밋 구성

1. Java 구현·테스트 8개 파일: `feat: [S15P31A303-254] 신청 일정 달력·날짜별 조회 API 구현`
2. API 명세·계획·결과 문서 3개 파일: `docs: [S15P31A303-254] 신청 일정 API 계약과 검증 결과 기록`

사용자가 단위별 커밋·push·MR 생성을 승인했다. 아래 파일만 각 경로를 개별 지정하여 add한다.

- `backend/src/main/java/com/oinkoink/domain/preparation/application/PreparationScheduleResponse.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/application/PreparationScheduleService.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/domain/SchedulePoint.java`
- `backend/src/main/java/com/oinkoink/domain/preparation/presentation/PreparationScheduleController.java`
- `backend/src/test/java/com/oinkoink/domain/preparation/PreparationScheduleControllerTest.java`
- `backend/src/test/java/com/oinkoink/domain/preparation/PreparationScheduleIntegrationTest.java`
- `backend/src/test/java/com/oinkoink/domain/preparation/PreparationScheduleTest.java`
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`
- `docs/api/notice-analysis-api.md`
- `docs/plan/backend/S15P31A303-254-application-calendar.md`
- `docs/result/backend/S15P31A303-254-application-calendar.md`
