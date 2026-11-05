# S15P31A303-188 — 중복신청 공통 대조·문형 규칙

## 1. 머리말

- 티켓: [S15P31A303-188](https://ssafy.atlassian.net/browse/S15P31A303-188)
- 브랜치: `feat/S15P31A303-188-duplicate-application-rules`
- 계획서: [구현 계획](../../plan/backend/S15P31A303-188-duplicate-application-rules.md)
- 한 줄 요약: TDD로 공통 대조 규칙과 공개 application 서비스·현재 공개 조항 DB 조회를 구현했다. HTTP 연결은 376·377에 남긴다.

## 2. 구조

| 계층 | 파일 | 책임 |
| --- | --- | --- |
| domain | `MultipleApplicationRule` | 입력·결과, 활성/해제·상품 대조·고정 문형·날짜 경과 |
| application | `MultipleApplicationReviewQuery` | 회원 소유 기록과 원문 조항 조회 계약 |
| application | `MultipleApplicationReviewService` | 카드/새 공고 대조, KST 기준일, 근거·버전·범위 반환 |
| infrastructure | `JdbcMultipleApplicationReviewQuery` | 현재 버전·공개 차수·제출 사실·일정·유지기간 매핑 |
| test | 위 세 책임별 테스트 클래스 | 순수 규칙·공개 서비스·실제 PostgreSQL 조회 검증 |

공개 계약은 [별도 문서](../../api/S15P31A303-188-duplicate-application-contract.md)에 기록했다. 기존 HTTP API나 Python 판정 응답은 바꾸지 않았다.

## 3. 코드

- 상태와 종료 여부를 구분한다. 계약 완료는 진행 중 카드에 남아도 제한은 해제한다. 예비·당첨은 DOC_SUBMITTED 대신 RESERVE_HOLD를 선택한다.
- 날짜 경과는 제한 삭제가 아니라 결과/상태 등록 문형으로 전환한다. 기준 날짜를 순수 규칙에 전달해 현재 시각에 의존하지 않는 테스트를 만든다.
- 원문 상품 열거가 있으면 같은 상품 키보다 우선한다. 미검증·근거 없음·직접 입력·종료·삭제·타 회원을 제외한다. 기존 공고의 근거 ID와 버전은 결과에 남긴다.
- 실제 제출일을 모르는 제출 기록도 유효하다. 심사 단계 REVIEW 사실만 읽으며 APPLY·준비 체크를 대신 사용하지 않는다.
- `DOCS_AT_APPLY`는 명시된 절차 코드에만 적용한다. 화면 `STANDARD_NO_DOC_TARGET`을 신청 시 서류로 추정하지 않는다.
- 날짜·상품·JSON 매핑은 infrastructure, 업무 분기는 domain, 조회 조율은 application에 두었다. 기존 모듈 안에 필요한 클래스만 추가했다.

### TDD와 테스트 목적

1. `MultipleApplicationRuleTest`를 구현보다 먼저 작성했다. 대상 클래스 부재로 `compileTestJava`가 실패한 것을 확인한 뒤 최소 구현을 추가했고 규칙 테스트가 통과했다. 최초 실패는 assertion 실패가 아니라 컴파일 실패다.
2. 공개 서비스 테스트도 먼저 작성하고 타입 부재에 따른 컴파일 실패를 확인한 뒤 구현했다. KST 날짜 경계·원문 버전/차수·범위를 후속 API에 전달하는지 검증한다.
3. DB 테스트를 조회 구현 전에 작성·실행했다. 조회 Bean 부재로 Spring 컨텍스트가 실패한 것을 확인한 뒤 구현했다. 회원 격리·직접 입력/종료/삭제/비요청 ID 제외·현재 공개 차수·제출일 없는 제출 사실·원문 조항과 정정 날짜 매핑을 검증한다.
4. 같은 공고를 타 공고로 안내하지 않는 테스트를 추가해 실제 assertion 실패를 확인했고, 서비스에서 같은 공고를 제외해 수정했다.
5. 회귀 검사에 60일·90일·6개월 유지기간과 REVIEW 제출 취소 뒤 APPLY 사실을 심사 제출로 오인하지 않는 테스트를 보완했다. 전체 검사에서 유지기간 픽스처의 필수 `extracted_at` 누락이 드러나 수정했다. 이는 업무 계산 실패와 구분한다.
6. 사용자 요청으로 전체 24개 테스트 메서드에 한국어 `@DisplayName`을 추가했다. 매개변수별로 확장되는 29개 실행 사례에는 설명과 인덱스·실행 인자가 함께 표시된다. 업무 로직은 변경하지 않았다.

### 가독성 검토

- 종료·공고 연결·검증·상품 범위를 먼저 거르고, 활성 코드 → 날짜 경과 → 상태 모름 → 문형 순서로 계산한다. 각 단계의 결과를 테스트에서 따로 확인한다.
- `Record`는 제출 사실과 날짜를 합치지 않고, `Restriction`은 확정할 수 없는 날짜를 null로 받는다. `Review`는 원문 버전과 기록 ID를 별도로 보존한다.
- 남은 한계: JDBC 매핑은 기록당 일정·제한 조회를 수행한다. 현재 티켓에서 배치 최적화나 추상화 계층을 추가하지 않았다. 고정 문형의 화면별 짧은 이름·카드 표현은 소비 API에서 보완한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat test --tests "*MultipleApplicationRuleTest"` | 타입 부재 컴파일 실패 → 최소 구현 후 성공 |
| `.\gradlew.bat test --tests "*MultipleApplicationReviewServiceTest"` | 타입 부재 실패, 같은 공고 assertion 실패를 각각 확인하고 수정 |
| `.\gradlew.bat test --tests "*JdbcMultipleApplicationReviewQueryTest"` | 구현 전 Bean 부재 실패 확인 |
| `.\gradlew.bat test --tests "*MultipleApplication*Test" checkstyleMain checkstyleTest` | DB 조회 구현 후 성공 |
| `.\gradlew.bat build` 최초 | 538개 중 유지기간 픽스처 3개 실패. `extracted_at` 필수값 누락 수정 |
| `.\gradlew.bat build` 최종 | 성공. 신규 29개 테스트(규칙 19·서비스 3·DB 7) 모두 통과. NullAway·Checkstyle·빌드 포함 |
| `git diff --check` | 성공 |
| DisplayName 추가 후 `.\gradlew.bat test --tests "*MultipleApplication*Test" checkstyleTest` | 29개 모두 성공, 테스트 스타일 검사 성공. XML 결과의 한국어 테스트명 표시 확인 |
| 근거 저장 형식·WEEKS 수정 후 `.\gradlew.bat build` | 전체 922건 성공, 실패·건너뜀 없음. NullAway·Checkstyle 포함. 377 라벨 순서 테스트 추가 직전 상태 |
| 377 라벨 순서 테스트 추가 후 `.\gradlew.bat test --tests "*MultipleApplicationReviewServiceTest" checkstyleTest` | 성공. 선언 순서를 포함한 서비스 테스트·테스트 스타일 검사 통과 |

- 최신 기준 브랜치: 작업 시작 시 `git fetch origin` 성공, `origin/develop`의 `fa5db91`에서 분리했다. 변경 후 임시 커밋·stash·rebase는 수행하지 않았다.
- 초기 Gradle 실행은 샌드박스의 사용자 캐시 쓰기 제한으로 실패해 승인된 실행으로 재시도했다. Docker/Testcontainers PostgreSQL에서 DB 테스트를 실제 실행했다.
- 운영 데이터·186 쓰기 API·FE 화면 검증은 실행하지 않았다. 이번 범위가 아니다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰·실제 머지. Jira는 진행 중을 유지한다.
- 재검토 후 정정: 기존 29개 테스트와 전체 빌드 성공만으로 완료 기준을 충족했다고 판단할 수 없다. [명세별 테스트 대응표](../../plan/backend/S15P31A303-188-test-traceability.md)를 추가했고, 확장 테스트에서 `WEEKS` 유지기간 처리 실패와 AI 실제 적재 형태의 `evidence_link` 조회 실패를 확인한 뒤 수정했다.
- 377 전달사항: 공개 계약 시그니처·필드·Label 순서는 유지했다. 실제 근거를 버전·차수·제한 외부 ID와 종류로 `evidence_link`에서 조회하고, DB 픽스처도 AI 적재 형태로 전환했다.
- 남은 계약 확인: Jira 188에 명시된 짧은 이름·서류제출 마감일의 공통 결과 표현은 376·377과의 경계가 정리되지 않아 완료로 표시하지 않는다.
- 데이터 한계: 현재 추출 코드가 `schedule_pattern`을 채우지 않아 실제 DOCS_AT_APPLY 공고의 신청 완료 예외는 데이터 보완 전 적용되지 않을 수 있다. 확정되지 않은 절차를 추측해 신청 불가로 만들지 않는다.
- 후속: 376 홈/기록 카드 조립과 실패 정책, 377 공고 상세 안내·정렬·전체 건수·근거 HTTP 계약, 186 실제 상태·제출 쓰기부터 이어지는 연동 검증.
- 전달 상태: 미stage·미커밋·미push·MR 미생성. 사용자의 기존 `docs/api/S15P31A303-375-frontend-handoff.md`는 수정하지 않았다.

### 제안 커밋

메시지: `feat: [S15P31A303-188] 중복신청 공통 대조 규칙과 조회 계약 구현`

승인 후 아래 파일만 개별 경로로 add한다.

```text
backend/src/main/java/com/oinkoink/domain/README.md
backend/src/main/java/com/oinkoink/domain/housingapplication/domain/MultipleApplicationRule.java
backend/src/main/java/com/oinkoink/domain/housingapplication/application/MultipleApplicationReviewQuery.java
backend/src/main/java/com/oinkoink/domain/housingapplication/application/MultipleApplicationReviewService.java
backend/src/main/java/com/oinkoink/domain/housingapplication/infrastructure/JdbcMultipleApplicationReviewQuery.java
backend/src/test/java/com/oinkoink/domain/housingapplication/domain/MultipleApplicationRuleTest.java
backend/src/test/java/com/oinkoink/domain/housingapplication/domain/MultipleApplicationSpecificationTest.java
backend/src/test/java/com/oinkoink/domain/housingapplication/application/MultipleApplicationReviewServiceTest.java
backend/src/test/java/com/oinkoink/domain/housingapplication/infrastructure/JdbcMultipleApplicationReviewQueryTest.java
backend/src/test/java/com/oinkoink/domain/housingapplication/infrastructure/MultipleApplicationReviewIntegrationTest.java
docs/api/S15P31A303-188-duplicate-application-contract.md
docs/plan/backend/S15P31A303-188-duplicate-application-rules.md
docs/plan/backend/S15P31A303-188-test-traceability.md
docs/result/backend/S15P31A303-188-duplicate-application-rules.md
```
