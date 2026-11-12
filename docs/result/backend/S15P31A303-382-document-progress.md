# S15P31A303-382 — 서류 준비 진행률·카드 요약 조회 API

## 1. 머리말

- 티켓: <https://ssafy.atlassian.net/browse/S15P31A303-382>
- 브랜치: `feat/S15P31A303-382-document-progress`
- 계획서: [S15P31A303-382-document-progress.md](../../plan/backend/S15P31A303-382-document-progress.md)
- 한 줄 요약: 07·07-6 서류 카드의 「서류 준비 n/m」·단계 근거·제출 마감을 내리는 B22를 `preparation` 모듈에 만들었다. 대상은 서류 목록(B20)의 결과를 그대로 센다.

## 2. 구조

`backend/src/main/java/com/oinkoink/domain/preparation/` 아래에 추가·변경했다.

| 위치 | 내용 |
| --- | --- |
| `presentation/` | `DocumentProgressController` (신규). `DocumentListExceptionHandler`의 적용 대상에 이 Controller를 더함 (변경) |
| `presentation/api/` | `DocumentProgressApi`, `DocumentProgressExamples` (신규) |
| `application/` | `DocumentProgressService` (신규) |
| `application/dto/response/` | `DocumentProgressResponse` (신규) |
| `domain/` | `DocumentProgress`(n/m 세기), `DocumentDeadlineRule`(단계별 마감 일정 고르기) (신규) |

테스트는 `DocumentProgressTest`·`DocumentDeadlineRuleTest`·`DocumentProgressControllerTest`·`DocumentProgressIntegrationTest`를 새로 만들었다. `OpenApiDocumentationTest`는 경로 수(61 → 62)와 B22 요약 검사를 고쳤다. 픽스처는 -187의 `document-list-fixture.sql`을 그대로 쓴다.

문서는 다음을 반영했다.

- `docs/api/notice-analysis-api.md`: 11/09 변경 이력, 전체 Endpoint 목록, 신청 관리 호출 구성, B17의 「-382가 내린다」 문구, B22 절
- `domain/README.md`: `preparation` 모듈 책임

마이그레이션·새 의존성은 없다.

## 3. 코드

- **대상은 B20 결과를 그대로 센다.**
  - `DocumentListService.findDocuments(memberId, applicationId, null, false)`(지금 단계, 불필요 제외)의 `targets[]`를 묶음 순서대로 펴서 센다.
  - 대상을 따로 계산하지 않으므로 서류 목록과 카드의 m이 어긋나지 않는다. 187 코드는 예외 핸들러의 적용 대상 한 줄 외에 바꾸지 않았다.
  - B20이 이미 (요건, 단계, 사람)마다 한 항목만 담고, 다른 단계·정정 전 판본·선별에서 빠진 요건의 체크 행은 B20에 나오지 않는다. 그래서 중복·대상 밖 행을 따로 거를 필요가 없다.
- **세는 규칙은 domain의 `DocumentProgress`다.** 준비 완료·MyMy 대체를 준비로 본다. 재확인 대상은 DB 제약상 `UNPREPARED`라 자연히 빠진다. 묶음은 처음 나온 순서를 유지해 B20 묶음 순서와 같다.
- **0건은 `progress`로 구분한다.** `DOCUMENT_INFO_MISSING`(B20 `MISSING`), `NO_TARGETS`(서류 정보는 있고 대상 0건), `READY`. `total: 0`만으로는 두 경우를 FE가 구별하지 못한다. 비율은 내리지 않아 0으로 나누는 계산이 없다.
- **마감은 `DocumentDeadlineRule`이 고른다.**
  - 단계 → 공고 일정 종류 표(`APPLY`·`DOC_SUBMIT`·`CONTRACT`, 입주 후는 없음)를 domain에 두었다.
  - 기록한 신청 구분의 일정을 먼저, 없으면 공통 일정을 쓴다.
  - 표시 재료는 B17과 같은 `NextSchedule.of`로 만든다. 확정 날짜가 아니면 날짜를 만들지 않는다.
  - B17 `due`와 달리 지난 일정도 고른다. 카드는 「마감이 지났다」도 보여야 하기 때문이다.
- **단계 근거는 코드로 내린다(`basis.status`·`basis.statusFlow`).** 문장은 FE가 만든다. `statusFlow`는 B3·B17과 같은 `ApplicationFlowRule.decide`로 정하고, 공고가 취소돼도 정한다. 취소한 공고의 일정은 마감으로 쓰지 않는다(B17과 같은 기준).
- **404는 B20 핸들러를 재사용한다.** 같은 `APPLICATION_NOT_FOUND`를 내므로 새 핸들러를 만들지 않고 `assignableTypes`에 Controller를 더했다.

가독성 검토:

- `getProgress`는 「서류 목록(기록 확인 포함) → 대상 세기 → 공고 일정 → 마감 고르기 → 응답」 순서가 메서드 안에서 그대로 읽힌다.
- 공고 절차와 마감 후보 일정은 함께 읽고 함께 쓰므로 `NoticeSchedule` record로 묶었다. 응답의 같은 타입 정수 `prepared`·`total`은 생성부에서 `progress.prepared()`·`progress.total()`로 이름이 붙어 뒤바뀜을 대조할 수 있다.
- 남은 한계
  - B20이 private으로 계산하는 공고 현재 버전·일정·절차를 이 서비스가 한 번 더 읽는다. 신청 기록도 B20과 이 서비스에서 두 번 읽는다. 187 코드를 바꾸지 않으려는 선택이다.
  - `toEntry`(일정 → `ScheduleEntry`)는 `NextTaskService`·`DocumentListService`에 이어 세 번째 같은 코드다. 공용화는 범위 밖으로 두었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests 'com.oinkoink.domain.preparation.*' --tests 'com.oinkoink.global.config.OpenApiDocumentationTest'` | 성공. 새 테스트 18개(`DocumentProgressTest` 3, `DocumentDeadlineRuleTest` 4, `DocumentProgressControllerTest` 2, `DocumentProgressIntegrationTest` 9)와 `OpenApiDocumentationTest` 3개 통과, 실패 0 |
| `./gradlew build` 1차 | 실패 1건. `checkstyleMain` import 그룹(`DocumentProgressResponse`의 import 사이 빈 줄). 고침 |
| `./gradlew build` 2차 | 성공(`BUILD SUCCESSFUL`). Checkstyle·NullAway 컴파일·ArchUnit·테스트 1,274개 통과, 실패·건너뜀 0 |

완료 기준과 테스트의 대응:

| 기준 | 테스트 |
| --- | --- |
| 준비 완료+MyMy 대체 / 체크 대상, 묶음별·전체 | `DocumentProgressTest`, `DocumentProgressIntegrationTest.countsPeopleOfTheCurrentStageBySource`·`savedChecksAreCountedOnceAndMyMyCounts` |
| 0건 표현, 0으로 나누지 않음 | `DocumentProgressTest.noTargetsIsZeroOverZeroWithoutGroups`, `zeroCasesAreToldApartByProgress` |
| 서류 단계 근거·마감 재료 | `DocumentDeadlineRuleTest`, `deadlineIsTheDocumentSubmitEndOfTheNotice`, `DocumentProgressControllerTest` |
| 본인 기록만 | `otherMembersRecordIsNotFound`, `unauthenticatedRequestIsRejected`, `DocumentProgressControllerTest.missingRecordIsNotFound` |
| 대상·사람·단계 중복 없음 | `savedChecksAreCountedOnceAndMyMyCounts`(같은 항목 두 번 저장), `totalMatchesTheTargetsOfTheDocumentList` |
| 단계 전환 | `movingToTheNextStageCountsOnlyTheNewStage`(심사 단계 체크가 계약 단계에서 빠짐) |
| 부분 준비·MyMy | `savedChecksAreCountedOnceAndMyMyCounts`(8개 중 2개) |
| 체크 저장 후 재조회 일치 | `savedChecksAreCountedOnceAndMyMyCounts`(B16 서비스로 저장 → B22 재조회) |

- 생략·실행 불가 항목과 이유:
  - 계획서의 `./gradlew bootTestRun` + curl 확인은 하지 않았다. 실제 DB를 쓰는 통합 테스트(서비스 경로)와 MockMvc(직렬화·401·404)로 대신했다. 실제 서버에서 로그인 토큰으로 부르는 확인은 남아 있다.
  - 단계 전환 테스트는 상태를 B4가 아니라 SQL로 바꿨다. B4의 상태 전이 검사는 이 티켓의 범위가 아니다.
  - 재확인(`needsReconfirmation`) 대상은 DB 제약상 `UNPREPARED`라 상태 값 단위 테스트로만 확인했다. 재확인을 거는 -378이 아직 없다.
- 최신 기준 브랜치 반영 여부: `origin/develop` `0483ad8c`(-187·-436 머지 포함)에서 분기했고, 빌드 직전 fetch에서 새 커밋이 없었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰·실제 머지 완료」. 나머지는 위 검증 범위에서 충족했다.
- 남은 작업·위험:
  - B22가 B20 전체 목록(세대원 라벨·판정 기록 조회 포함)을 만든 뒤 센다. 목록(07)에서 서류 단계 카드마다 부르면 그만큼 반복된다. 부담이 크면 B2 항목에 n/m을 더하는 안을 다시 본다(명세 「B22 추가 확인」).
  - FE 연동(-334)과 계약 합의가 남았다. FE `types.ts`의 `documentProgress`는 `{prepared, total}`이라 B22 `prepared`·`total`과 맞지만 위치가 다르다.
  - 판정 기록이 공고 현재 버전과 다르면(정정 뒤 재판정 전) B20이 모두 확인 필요로 내려 m이 커진다. `judged: false`로 알린다.
- 전달 상태: 로컬 커밋 완료, 미push, MR 없음. Jira는 `진행 중`이다.
