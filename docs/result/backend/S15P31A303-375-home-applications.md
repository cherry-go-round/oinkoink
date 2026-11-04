# S15P31A303-375 — 홈 신청 기록 카드

## 1. 머리말

- 티켓: [S15P31A303-375](https://ssafy.atlassian.net/browse/S15P31A303-375)
- 브랜치: `feat/S15P31A303-375-home-applications`
- 계획서: [계획](../../plan/backend/S15P31A303-375-home-applications.md)
- 한 줄 요약: 홈 진행 중 신청 기록을 회원별로 조회하고 신청 상태와 기록 완료 여부를 분리했다.

## 2. 구조

- `housingapplication`: 상태·절차 정의, 카드 원자료 조회 계약, 홈 카드 서비스·컨트롤러, 중복 안내 공개 계약.
- Flyway 마이그레이션: 완료 여부 및 종료 사유 분리, 기존 종료·폐지 상태 이관.
- 프런트엔드는 사용자 요청에 따라 변경하지 않았다.
- ADR 0008과 A22 명세: 완료 상태와 공개 계약 정리.

## 3. 코드

- 홈 카드와 달력의 진행 중 필터는 `is_completed`를 사용한다. 기존 `CLOSED`는 `UNKNOWN`·완료로 이관하고 종료 사유를 보존하며 폐지된 입주 대기 상태의 원본은 `legacy_status`에 남긴다.
- 공고별 상태는 enum과 허용 집합으로 관리한다. 공고 구조 미확인·직접 입력은 `statusFlow: null`을 반환한다.
- 최신 공고 버전과 신청 구분의 최신 기준 판정을 사용하며 판정 갱신 중에는 순위를 내지 않는다. 중복 안내 구현이 없거나 실패하면 카드가 유지되고 안내는 null이다.
- 사용자 결정에 따라 A22 다음 일정은 제외했다. 186·310·243 티켓에 변경된 연동 범위를 기록했다.
- 가독성: 조회·응답 조립·HTTP 진입점과 유형별 규칙을 분리했다. 판정과 안내는 기존 공개 계약을 통해 사용하며 복잡한 임의 추상화는 피했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend/.\\gradlew.bat build` | 성공. 이후 공고 제목 조회를 바꿔 관련 테스트 재실행 |
| `backend/.\\gradlew.bat test --tests ...NoticeListReaderTest --tests ...HomeApplicationsServiceTest --tests ...ApplicationFlowTest` | 성공. 회원 격리·완료 필터·카드 조립 등 확인 |
| `backend/.\\gradlew.bat checkstyleMain checkstyleTest test --tests ...HomeApplicationsServiceTest` | 성공. 선택 신청 구분 순위 확인 |
| `backend/.\\gradlew.bat checkstyleTest test --tests ...ApplicationCompletionMigrationTest` | 성공. 기존 종료·입주 대기·계약 기록을 삽입한 뒤 이관 결과 확인 |
| 프런트엔드 검사 | 수정한 FE를 되돌렸으므로 그 상태에서 실행한 검사는 현재 백엔드와의 연동 검증에 해당하지 않는다 |
| `git diff --check` | 성공 |

- 최신 기준 브랜치: `origin/develop` 7ffc4e2를 반영했다. 앞선 rebase에서는 아이디 로그인 경로와 A22의 OpenAPI 경로 수 충돌을 해결한 뒤 `backend/.\\gradlew.bat build`가 성공했다. 7ffc4e2 반영 후 같은 명령은 모든 작업이 `UP-TO-DATE`로 성공했으며 테스트가 다시 실행되지는 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 최신 develop 반영 후 검증, 리뷰·실제 머지. 376의 실제 중복 안내 연동은 후속 작업이며 대역으로만 확인했다.
- CONTRACTED 이력 이동 여부는 기존에 저장되지 않아 홈에 남는다.
- 186·310은 새 완료 여부 계약에 맞춘 등록·상태 변경 API 구현과 검증이 필요하다. 243에 홈 카드의 일정 제외를 기록했으며 기존 Jira 연결 삭제는 사용자가 수행한다.
- 기존 FE는 `nextSchedule`과 `statusFlow`, `assessment.rank`의 이전 형태를 기대한다. 새 A22 응답은 다음 일정 필드가 없고 나머지는 null일 수 있으므로 실 API 연결 시 오류가 발생할 수 있다. FE 담당 작업에서 계약 변경과 연동 검증이 필요하다.
- 전달 상태: 기능·기존 문서 커밋 완료. 미push·미MR·미머지. DB 변경은 담당자 검토가 필요하다.

## 6. 커밋 제안

### 1. `feat: [S15P31A303-375] 신청 완료 상태 분리와 홈 카드 조회`

저장 구조와 홈 카드 조회는 통합 테스트를 공유하므로 하나의 기능 단위로 묶는다.

```text
backend/src/main/java/com/oinkoink/domain/housingapplication/application/ActiveApplicationNoticeQuery.java
backend/src/main/java/com/oinkoink/domain/housingapplication/domain/ApplicationFlow.java
backend/src/main/java/com/oinkoink/domain/housingapplication/domain/ApplicationStatus.java
backend/src/main/java/com/oinkoink/domain/housingapplication/domain/package-info.java
backend/src/main/java/com/oinkoink/domain/housingapplication/infrastructure/JdbcActiveApplicationNoticeQuery.java
backend/src/main/resources/db/migration/V202611041049__separate_application_completion.sql
backend/src/test/java/com/oinkoink/domain/housingapplication/domain/ApplicationFlowTest.java
backend/src/test/java/com/oinkoink/domain/housingapplication/infrastructure/ApplicationCompletionMigrationTest.java
backend/src/main/java/com/oinkoink/domain/housingapplication/application/ApplicationCardQuery.java
backend/src/main/java/com/oinkoink/domain/housingapplication/application/HomeApplicationsResponse.java
backend/src/main/java/com/oinkoink/domain/housingapplication/application/HomeApplicationsService.java
backend/src/main/java/com/oinkoink/domain/housingapplication/application/MultipleApplicationNoticeQuery.java
backend/src/main/java/com/oinkoink/domain/housingapplication/infrastructure/JdbcApplicationCardQuery.java
backend/src/main/java/com/oinkoink/domain/housingapplication/presentation/HomeApplicationsController.java
backend/src/main/java/com/oinkoink/domain/housingapplication/presentation/package-info.java
backend/src/test/java/com/oinkoink/domain/housingapplication/application/HomeApplicationsServiceTest.java
backend/src/test/java/com/oinkoink/domain/notice/infrastructure/NoticeListReaderTest.java
backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java
```

### 2. `docs: [S15P31A303-375] 신청 카드 계약과 작업 결과 기록`

```text
backend/docs/adr/0008-application-status-and-completion.md
backend/docs/adr/README.md
backend/src/main/java/com/oinkoink/domain/README.md
docs/api/notice-analysis-api.md
docs/용어사전.md
docs/plan/backend/S15P31A303-375-home-applications.md
docs/result/backend/S15P31A303-375-home-applications.md
```
