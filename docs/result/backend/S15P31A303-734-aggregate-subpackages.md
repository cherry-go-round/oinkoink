# S15P31A303-734 — 애그리거트 경계를 유지하며 세부 패키지 정리

## 1. 머리말

- 티켓: [S15P31A303-734](https://ssafy.atlassian.net/browse/S15P31A303-734)
- 브랜치: `refactor/S15P31A303-734-aggregate-subpackages`
- 계획서: [승인된 파일별 배치와 검증 계획](../../plan/backend/S15P31A303-734-aggregate-subpackages.md)
- 한 줄 요약: 신청 기록·프로필의 핵심을 루트 가까이 두고 주변 계산·사용 사례·엔진 계약을 하위 패키지로 정리했다.

## 2. 구조

제품 Java 파일 128개와 대응 단위 테스트 18개를 이동하고 소비자의 import·정적 import·중첩 타입·Javadoc 참조를 갱신했다.

| 대상 | 배치 결과 |
| --- | --- |
| 신청 기록 domain | 루트·상태·제출·체크 핵심·입력 값·변경 예외 22개를 루트에 유지. 주변 계산 21개는 `document`, `schedule`, `confirmation`, `multipleapplication` |
| 신청 기록 application | 기본 기록 등록·조회와 기반 계약 14개는 루트. 서류·상태·상태 확인·중복신청·일정 사용 사례는 다섯 묶음으로 이동하고 DTO·예외도 각 묶음 아래 배치 |
| 신청 기록 presentation | 기본 API의 Controller·핸들러 7개는 루트. 나머지는 application과 대응하는 다섯 묶음 아래 Controller·API·예제·요청을 함께 배치 |
| 프로필 domain | 루트·사람·답·변경 예외 11개는 루트. 온보딩 4개, 항목 정의 4개, 이력 2개를 `onboarding`, `field`, `history`로 이동. 기존 `question` 유지 |
| 엔진 계약 DTO | request 8개, response 루트 8개, track 9개, condition 4개, display 4개, document 2개 |

새 내부 패키지 32개에 `@NullMarked`를 선언했다. 외부 계약 DTO는 기존 역직렬화 null 계약을 유지했다. 배치 지침·네이밍 설명·README와 [ADR 0030](../../../backend/docs/adr/0030-aggregate-aware-subpackages.md)를 맞추고, [구조도](../../../backend/docs/애그리거트구조.mmd)에는 객체 보유·DB 자식·조회 계산·외부 JSON 해석의 차이를 표시했다.

## 3. 코드

- `ApplicationFlowRule`과 `ScheduleEntry`를 함께 이동해 `fixed()`·`period()`의 패키지 전용 협력을 유지했다. `Profile`과 `ProfilePerson`도 사람 생성·변경 및 변경 답 조회의 패키지 전용 협력을 유지한다.
- `LinkedNoticeService`의 클래스·조회 메서드 두 개·중첩 `LinkedNotice`·`decideFlow()`를 하위 사용 사례에서 호출할 수 있게 공개했다. 생성자·`corrected()`·`flow()`는 기존 접근 범위다.
- 하위 API가 공유하는 `HousingApplicationFormExamples` 클래스와 `UNAUTHORIZED`·`NOTICE_NOT_FOUND` 상수만 공개했다. 예제 JSON은 같다.
- 배치 ArchUnit은 application·presentation의 루트 또는 업무 묶음 한 단계 아래에 기존 기술별 위치를 허용한다. Controller·핸들러의 OpenAPI 애너테이션 금지와 기존 모듈 의존 규칙을 계속 검사한다.
- 기존 `JudgmentDtoTest`의 상세·묶음 요청/응답 round-trip과 null 생략 검사를 사용했다. 추가 `AssessmentJsonCompatibilityTest` 두 건은 과거 JSON 문자열을 `AssessmentRecord`에 직접 넣어 복원하는 경로와 미지 필드 무시·null 생략을 검증한다.

### 가독성 검토

- 신청 기록의 루트가 판단하는 상태·제출·체크 값을 한 패키지에서 읽을 수 있고, 주변 일정·서류 계산은 업무 이름으로 찾을 수 있다. Controller에서 요청·API, 서비스에서 입력·결과 DTO를 찾는 위치도 각 사용 사례 아래로 모였다.
- 프로필의 선언·변경 호출·저장 흐름을 확인했다. `ProfileSaveService` → `Profile`의 변경 계산 → `ProfileRepository.save`의 부분 저장·이력 저장 관계는 그대로다. 이력을 루트가 직접 보유하는 것처럼 표현하던 문서를 바로잡았다.
- 신청 기록의 `ApplicationRecordWriter`·`ApplicationStatusWriter`·`DocumentCheckDao` 저장 책임은 유지한다. 다음 할 일은 조회 계산이며, 상태 확인 숨김은 기록과 수명만 공유한다.
- 비용: import와 충돌하는 외부 타입의 FQCN이 길어졌고 두 공유 클래스의 일부 선언이 공개됐다. 패키지 배치 검사로 애그리거트의 개념적 응집도까지 증명하지는 못한다. 판정 application의 패키지 전용 조립 협력은 함께 둔다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend`에서 `.\gradlew.bat build` 재실행 | 테스트 결과 파일 `in-progress-results-generic.bin`의 `NoSuchFileException`으로 실패. 전체 통과로 집계하지 않음 |
| `.\gradlew.bat cleanTest build --stacktrace` | 성공(4분 22초). 전체 테스트 1,674건, 실패 0·오류 0·생략 0. 컴파일·Checkstyle·jar 작업은 동일 소스의 기존 성공 결과를 재사용 |
| `.\gradlew.bat test --tests '*AssessmentJsonCompatibilityTest' checkstyleTest` | 성공, 추가 JSON 검사 2건 및 테스트 Checkstyle 통과 |
| 변경 전후 `.\gradlew.bat bootTestRun --args="--server.port=18080 --management.server.port=18081"` 및 `/v3/api-docs` 수집 | 객체 키 순서를 정규화한 전체 JSON 일치. 경로 73개·스키마 238개, 예제·HTTP 계약 포함 |
| `node .../734-audit.cjs` 본문 대조 | 기존 Java의 package/import/FQCN·공백 제외 시 제품 본문 차이는 위 두 클래스의 접근 제어뿐. 기존 테스트 본문 차이는 배치 검사뿐 |
| `734-moves.json`의 이동 전후 대응과 package 선언 확인 | 146개 전부 새 위치에 존재, 이전 파일 잔존·잘못된 package 선언 없음 |
| `node .../734-review.cjs` | 변경 문서의 상대 파일 링크 정상, 새 내부 package-info 32개 및 루트 타입 개수 확인 |
| `git diff --check` | 통과 |
| `git diff --name-only -- backend/src/main/resources backend/build.gradle backend/src/test/resources` | 변경 없음. DB 리소스·fixture·의존성 보존 |

중간 실패와 조치:

- 첫 컴파일에서 공유 예제의 package-private 접근 오류를 발견해 필요한 오류 상수만 공개했다.
- 첫 전체 build에서 긴 FQCN 10개 줄의 Checkstyle 위반과 테스트 실행기의 `java.io.EOFException`이 발생했다. 줄바꿈을 수정했다. EOF는 Gradle 작업 동시 실행 중 발생했으나 원인은 확정하지 않았다.
- 이어진 전체 build도 결과 파일의 `NoSuchFileException`으로 실패했다. 앞선 전체·단독 검사와 실행 시간이 겹쳐 결과 디렉터리 충돌 가능성이 있다. 실행 중인 다른 Java 테스트 프로세스가 없음을 확인하고 `cleanTest build --stacktrace`로 결과를 초기화한 단일 검증을 시작했다. 두 실패의 근본 원인은 아직 확정하지 않았다.
- 단일 실행은 전체 1,674건이 통과하고 정상 종료했다. 의존 검사 5건·배치 검사 12건·기존 엔진 DTO 검사 17건·추가 저장 JSON 검사 2건이 포함된다. 이전 결과 파일 오류는 재발하지 않았다.
- 추가 테스트의 AssertJ 타입 추론과 `Long` 생성자 인자 오류를 수정하고 단독 검사를 통과했다.
- API 수집용 앱은 수집 후 직접 종료했으므로 해당 `bootTestRun` 종료 코드 1은 검사 실패로 집계하지 않았다.

- 생략·실행 불가 항목과 이유: Mermaid 구조도는 코드·관계 라벨을 검토했으며 별도 렌더러로 시각 확인하지 않았다. 사용자가 요청한 기존 curl 회귀 스크립트는 저장소·로컬 임시 경로에서 찾지 못했고 과거 결과 파일만 확인했다. 사용자의 후속 지시대로 새 스크립트 작성·curl 회귀 실행은 생략했다.
- 최신 기준 브랜치 반영 여부: 작업 시작 기준은 `48d4ff8d`. 최종 검토 때 `origin/develop`은 `38e37764`로 전진했으며 차이는 FE 코드와 FE 계획·결과 문서다. 백엔드 차이는 없다. 미커밋 상태이므로 임시 커밋·stash 없이 커밋 승인 이후 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 구현·로컬 검증 기준은 없음. 최신 develop 반영과 CI·사람의 머지는 전달 단계에 남아 있다.
- 남은 작업·위험: 커밋 승인 후 최신 develop 반영, 별도 push·MR 승인과 CI 확인. 공개 범위·긴 FQCN의 비용은 위 가독성 검토에 기록했다.
- 전달 상태: 미stage·미커밋·미push, MR 없음. Jira는 진행 중이며 사람의 머지 후 완료 조건을 확인한다.

## 6. 후속 운영 타입 분리와 테스트 정렬

기준 커밋은 `f070ca0f`다. 앞선 결과는 최초 커밋 기준이며, 최종 배치와 추가 검증은 이 절에 기록한다.

### 구조와 코드

- 운영 타입 9개를 answer 3개, choice 2개, house 2개, 기존 document 2개로 이동했다. domain 루트는 13개 타입을 유지한다. 새 세 패키지는 `@NullMarked`를 선언한다.
- 테스트 43개를 검증 대상의 운영 패키지로 옮겼다. HTTP 중심은 presentation, 서비스·저장소 직접 호출은 application·infrastructure에 배치했다. 전체 테스트 Java 파일은 185개다.
- 패키지 전용 서비스·메서드를 직접 호출하는 `HousingApplicationRecordChangeIntegrationTest`, `HousingApplicationRecordIntegrationTest`, `MultipleApplicationGuidanceIntegrationTest`, `SavedHouseIntegrationTest`는 해당 application에 유지했다.
- 복수 DTO 계약 검사는 client/dto 공통 위치를 유지한다. support·architecture도 역할에 맞는 공통 위치다.
- 입력 답의 값·상태·출처, 신청 대상과 현재 주택 대응, 우선순위 선택지 문구, 서류 준비 값의 위치를 각각 업무 이름으로 찾을 수 있다. 루트의 상태 전이와 제출 여부 판단은 가까이 유지한다. 새로운 하위 패키지에 접근하는 import가 늘어나는 비용이 있다.
- 접근 제어·업무 로직·테스트 내용·SQL 및 JSON 리소스·의존성을 보존했다. ADR 0030와 domain README·구조도를 실제 위치에 맞췄다.

### 검증

- 이동 대응 52개 모두 새 위치 존재·이전 위치 제거·package 선언 일치를 확인했다.
- 변경 Java 77개는 package·import·이동 타입 FQCN과 공백을 정규화하면 기존 본문과 일치한다.
- 운영 패키지와 대응하지 않는 테스트 패키지는 architecture·support·복수 DTO 공통 패키지뿐이다.
- 이전 운영 타입 FQCN은 backend/src에 남아 있지 않다. DB·테스트 리소스와 build.gradle 변경은 없다.
- 첫 검사에서 import 순서와 패키지 전용 접근 문제를 발견했다. import를 수정하고 직접 내부 서비스를 호출하는 통합 테스트 네 개를 application 위치로 복원했다. 이후 누락 import와 새 package-info의 LF 줄바꿈을 수정했다.
- JDK 25와 Docker 테스트 DB에서 `.\gradlew.bat cleanTest build --console=plain` 성공(5분 42초). 전체 테스트 1,674건, 실패 0·오류 0·생략 0으로 이전 건수와 일치한다. 운영·테스트 컴파일, NullAway, Checkstyle main/test, 실행 jar 생성을 통과했다. `git diff --check`도 통과했다.
- OpenAPI 재수집은 이번 이동에서 API 선언·메서드·애너테이션 본문이 그대로임을 확인하여 생략했다. Mermaid는 관계·라벨 텍스트를 검토했고 별도 시각 렌더링은 생략했다.

### 파일별 이동

경로는 backend/src 기준이다.

| 이전 경로 | 최종 경로 |
| --- | --- |
| `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/AnswerBasis.java` | `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/answer/AnswerBasis.java` |
| `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/AppliedHouse.java` | `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/house/AppliedHouse.java` |
| `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/CurrentHouses.java` | `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/house/CurrentHouses.java` |
| `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/DocumentCheckState.java` | `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/document/DocumentCheckState.java` |
| `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/DocumentTargetKey.java` | `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/document/DocumentTargetKey.java` |
| `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/PriorityRegionRule.java` | `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/choice/PriorityRegionRule.java` |
| `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/PrioritySubjectRule.java` | `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/choice/PrioritySubjectRule.java` |
| `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/RecordAnswer.java` | `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/answer/RecordAnswer.java` |
| `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/RecordAnswerState.java` | `main/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/answer/RecordAnswerState.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentCheckControllerTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/document/DocumentCheckControllerTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentCheckIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/document/DocumentCheckIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentCheckReconcileIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/application/document/DocumentCheckReconcileIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentDeadlineRuleTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/document/DocumentDeadlineRuleTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentListControllerTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/document/DocumentListControllerTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentListIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/document/DocumentListIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentListRuleTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/document/DocumentListRuleTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentProgressControllerTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/document/DocumentProgressControllerTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentProgressIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/document/DocumentProgressIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentProgressTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/document/DocumentProgressTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentStageRuleTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/document/DocumentStageRuleTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/DocumentTargetKeyTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/document/DocumentTargetKeyTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/IssueCriteriaTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/document/IssueCriteriaTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/NextTaskControllerTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/schedule/NextTaskControllerTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/NextTaskIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/schedule/NextTaskIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/NextTaskRuleTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/schedule/NextTaskRuleTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/PreparationScheduleControllerTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/schedule/PreparationScheduleControllerTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/PreparationScheduleIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/schedule/PreparationScheduleIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/PreparationScheduleTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/application/schedule/PreparationScheduleTest.java` |
| `test/java/com/oinkoink/domain/notification/DeadlineCandidateServiceTest.java` | `test/java/com/oinkoink/domain/notification/deadline/application/DeadlineCandidateServiceTest.java` |
| `test/java/com/oinkoink/domain/notification/DeadlineMessageTest.java` | `test/java/com/oinkoink/domain/notification/deadline/application/DeadlineMessageTest.java` |
| `test/java/com/oinkoink/domain/notification/DeadlineNotificationSchedulerTest.java` | `test/java/com/oinkoink/domain/notification/deadline/application/DeadlineNotificationSchedulerTest.java` |
| `test/java/com/oinkoink/domain/notification/DeadlineSchedulerConfigTest.java` | `test/java/com/oinkoink/domain/notification/deadline/infrastructure/config/DeadlineSchedulerConfigTest.java` |
| `test/java/com/oinkoink/domain/notification/DeadlineSnapshotIntegrationTest.java` | `test/java/com/oinkoink/domain/notification/deadline/infrastructure/DeadlineSnapshotIntegrationTest.java` |
| `test/java/com/oinkoink/domain/notification/NotificationPreferencesIntegrationTest.java` | `test/java/com/oinkoink/domain/notification/settings/presentation/NotificationPreferencesIntegrationTest.java` |
| `test/java/com/oinkoink/domain/notification/PushDeliveryIntegrationTest.java` | `test/java/com/oinkoink/domain/notification/delivery/application/PushDeliveryIntegrationTest.java` |
| `test/java/com/oinkoink/domain/notification/PushDeviceIntegrationTest.java` | `test/java/com/oinkoink/domain/notification/device/presentation/PushDeviceIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/applicationrecord/application/HousingApplicationStatusIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/status/HousingApplicationStatusIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/applicationrecord/application/StatusConfirmationIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/confirmation/StatusConfirmationIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/CurrentHousesTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/house/CurrentHousesTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/PriorityRegionRuleTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/choice/PriorityRegionRuleTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/PrioritySubjectRuleTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/domain/choice/PrioritySubjectRuleTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/applicationrecord/infrastructure/RestrictionMatchIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/applicationrecord/presentation/multipleapplication/RestrictionMatchIntegrationTest.java` |
| `test/java/com/oinkoink/domain/housingapplication/wishlist/application/HouseLikeIntegrationTest.java` | `test/java/com/oinkoink/domain/housingapplication/wishlist/presentation/HouseLikeIntegrationTest.java` |
| `test/java/com/oinkoink/domain/judgment/assessment/application/ProfileFactHistoryIntegrationTest.java` | `test/java/com/oinkoink/domain/member/profile/application/ProfileFactHistoryIntegrationTest.java` |
| `test/java/com/oinkoink/domain/member/member/application/CredentialSignupIntegrationTest.java` | `test/java/com/oinkoink/domain/member/member/presentation/CredentialSignupIntegrationTest.java` |
| `test/java/com/oinkoink/domain/member/member/application/HouseholdIntegrationTest.java` | `test/java/com/oinkoink/domain/member/profile/presentation/HouseholdIntegrationTest.java` |
| `test/java/com/oinkoink/domain/member/member/application/OnboardingIntegrationTest.java` | `test/java/com/oinkoink/domain/member/profile/presentation/OnboardingIntegrationTest.java` |
| `test/java/com/oinkoink/domain/member/member/application/PasswordLoginIntegrationTest.java` | `test/java/com/oinkoink/domain/member/session/presentation/PasswordLoginIntegrationTest.java` |
| `test/java/com/oinkoink/domain/member/member/application/ProfileEditIntegrationTest.java` | `test/java/com/oinkoink/domain/member/profile/presentation/ProfileEditIntegrationTest.java` |
| `test/java/com/oinkoink/domain/member/member/application/SignupIntegrationTest.java` | `test/java/com/oinkoink/domain/member/member/presentation/SignupIntegrationTest.java` |
| `test/java/com/oinkoink/domain/member/savedplace/application/PlaceIntegrationTest.java` | `test/java/com/oinkoink/domain/member/savedplace/presentation/PlaceIntegrationTest.java` |
| `test/java/com/oinkoink/global/security/SecurityConfigTest.java` | `test/java/com/oinkoink/global/config/SecurityConfigTest.java` |

### 전달 상태

미충족 구현·로컬 검증 기준은 없다. 추가 변경은 미stage·미커밋 상태다. 커밋 승인 이후 최신 develop 반영과 별도 push·MR 승인, CI 확인을 진행한다.

## 7. 최신 develop 통합

- 최신 반영 기준은 `origin/develop`의 `f0b0a127`이다. 기존 패키지 정리 커밋을 rebase하여 `f070ca0f`에서 `5101b42a`로 바뀌었다.
- 미커밋 파일과 새 파일을 임시 stash에 보존한 뒤 rebase하고 복원했다. 충돌은 ADR 목록 한 파일에서 발생했으며 양쪽 항목을 모두 유지했다.
- 새 북마크 애그리거트와 저장소·DB 마이그레이션을 보존했다. 북마크 ADR 0029와 겹친 패키지 정리 ADR을 0030으로 옮기고 참조를 갱신했다.
- 새 `NoticeBookmarkIntegrationTest`를 `notice/bookmark/application`에서 `notice/bookmark/presentation`으로 옮겼다. 동시성 테스트는 주 검증 대상 서비스가 있는 application에 유지한다. 추가 정리의 총 이동은 운영 9개·테스트 44개다.
- 이동 53개와 참조 변경을 포함한 Java 78개의 본문 보존을 확인했다. 테스트 Java 파일은 새 북마크 테스트 2개를 포함해 187개다. 테스트 전용 공통 패키지는 architecture·support·복수 DTO 계약 위치뿐이다.
- 통합 후 `.\gradlew.bat cleanTest build --console=plain` 성공(5분 28초). 전체 테스트 1,681건, 실패 0·오류 0·생략 0이다. 최신 develop의 새 검사를 포함해 이전 1,674건보다 7건 늘었다. 컴파일·NullAway·Checkstyle main/test·jar 생성이 통과했다. `git diff --check` 통과, 충돌 표시와 옛 패키지 정리 ADR 경로가 없음을 확인했다.
- 최신 develop이 HEAD의 조상임을 확인했다. 추가 정리는 미stage·미커밋이며 push·MR은 승인 대기다.
## 8. 전달 승인

사용자가 후속 변경의 커밋·origin 작업 브랜치 push·develop 대상 MR 생성을 승인했다. 담당자는 hongseokhodev, 리뷰어는 비워 둔다. 실제 전달 결과와 CI 상태는 MR에서 확인한다.
