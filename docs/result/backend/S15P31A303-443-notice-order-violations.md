# S15P31A303-443 — notice 모듈의 순서 위반 참조 해소(judgment·housingapplication)

## 1. 머리말

- 티켓: [S15P31A303-443](https://ssafy.atlassian.net/browse/S15P31A303-443), 합친 티켓 [S15P31A303-435](https://ssafy.atlassian.net/browse/S15P31A303-435)
- 브랜치: `refactor/S15P31A303-443-notice-order-violations` (`origin/develop` ec60586c에서 분리)
- 계획서: [docs/plan/backend/S15P31A303-443-notice-order-violations.md](../../plan/backend/S15P31A303-443-notice-order-violations.md)
- 한 줄 요약: `notice`가 `judgment`·`housingapplication`을 참조하던 79줄을 없애고 동결 목록과 동결 설정을 지웠다. A11·A13·A17은 `notice`의 `*Port`를 `judgment`의 기존 서비스가 구현하고, A21은 조회 계약을 `notice`로 옮기고 화면 이름을 뺐으며, B8은 `housingapplication`으로 옮겼다. JSON 응답은 그대로이고 OpenAPI는 A21 응답 스키마 이름 하나만 바뀌었다.

## 2. 구조

| 기능 | 바뀐 것 | 동결 목록 |
| --- | --- | --- |
| A11·A13 목록의 판정 | `notice.application.NoticeJudgmentPort`(새 파일)를 `judgment`의 `NoticeJudgmentService`가 구현. `findNoticeJudgmentSummaries` → `findJudgments`. `judgment`의 `NoticeJudgmentSummary` 삭제 | 79 → 18 |
| A17 임대조건 해당 여부 | `notice.application.RentApplicabilityPort`(새 파일)를 `judgment`의 `RentApplicabilityService`가 구현. `RentConditionsResponse.MissingField`(새 중첩 record) | 18 → 6 |
| A21 공고 일정 | `ActiveApplicationNoticeQueryRepository`를 `housingapplication.application` → `notice.application`으로 이동. `HomeScheduleService`·`HomeScheduleResponse`·`HomeScheduleServiceTest` → `NoticeSchedule…` | 6 → 3 |
| B8 신청 기록용 공고 검색 | Controller·Api·Examples·Request·Service·Response와 테스트 2개를 `notice` → `housingapplication`으로 이동. 검색 계약과 SQL은 `notice`에 남김. `NoticePageAssembler`와 `summarizeRegions`를 public으로 엶 | 3 → 0 |
| 동결 제거 | `backend/config/archunit/` 두 파일, `src/test/resources/archunit.properties` 삭제. `DependencyRulesTest`의 `MODULES_WITH_FROZEN_VIOLATIONS`·`FreezingArchRule`, `build.gradle`의 `-PrefreezeArchRules`와 입력 선언 삭제 | 파일 없음 |
| 문서 | ADR 0017(새 파일)과 목록, 네이밍 문서 7절의 `*Port`, `backend/AGENTS.md` "의존과 계약", `backend/README.md`의 동결 절 삭제, 모듈 README 3개, API 명세 한 줄 | - |

`notice`의 main 코드에서 `domain.judgment`·`domain.housingapplication`을 import하는 줄은 15 → 0이다.

## 3. 코드

### A11·A13: 판정 결과를 공고 모듈의 타입으로 받는다

`NoticeJudgmentPort.Judgment`는 공고 목록이 실제로 읽던 값만 담는다: 공고 버전 id, 상태, 대표 결과(`result`·`eligibleCount`·`totalCount`·`bestRank`), 경로별 `applyTrackId`·`idStatus`. 공고 모듈이 읽지 않던 `failureReason`·`unitCountLabel`은 넘기지 않는다.

- 상태 `NoticeJudgmentPort.Status`의 상수 이름은 `JudgmentStatus`와 같다. `NoticePageAssembler.assessment`가 상태 이름을 응답의 `assessmentState`로 그대로 내기 때문이다.
- 순위 계산(`bestRank`)은 `NoticePageAssembler`에서 `NoticeJudgmentService`로 옮겼다. 식은 그대로다: 대표 경로(`bestApplyTrackId`)의 `bestScopeUnit`이 `RANK`이고 값이 숫자면 정수로 바꾼다. Python 계약의 `ScopeUnit`을 해석하는 일이 판정 모듈 안에서 끝난다.
- null과 빈 목록의 구분을 그대로 옮겼다. 판정 결과가 있으면(`JUDGED`) 경로 목록은 비어 있어도 목록이고, 그 밖의 상태는 null이다. 예전 `NoticeJudgmentSummary.judged`가 경로 요약 null을 빈 목록으로 바꾸던 것과 같고, 유형 칩의 `matchesUser`가 두 경우를 다르게 처리한다.
- `JUDGED`인데 대표 결과가 없으면 예전처럼 `outcome`이 null이고 목록은 `NO_RESULT`·빈 판정으로 처리한다.
- `NoticeListService`의 지역 변수 이름(`summary`·`summaries`)은 바꾸지 않았다. `ListJudgments`의 필드 이름과 맞물려 있어 바꾸면 변경이 커진다.

### A17: 모르는 칸을 공고 응답의 타입으로 옮겨 담는다

`RentApplicabilityService`가 판정 모듈의 `AssessmentCondition.MissingField`(A3)를 `RentConditionsResponse.MissingField`로 옮겨 담는다. 두 타입은 필드(`field`, `relation`)가 같다. A3 응답 타입을 고치지 않으려고 공고 쪽에 따로 두었다.

### A21·B8

- `ActiveApplicationNoticeQueryRepository`는 DB를 읽기만 하는 계약이라 `*Port`가 아니라 이름을 그대로 두고 패키지만 옮겼다. 구현 `JdbcActiveApplicationNoticeQueryRepository`는 `housingapplication`에 남는다. 배치 테스트가 "다른 모듈의 조회 계약을 구현"하는 경우를 이미 허용한다.
- `HomeScheduleController`·`HomeScheduleApi`의 Home은 그대로다. Controller와 `*Api`는 화면 이름을 써도 된다(네이밍 문서 7절).
- B8의 `ApplicationNoticeSearchService`는 이제 `housingapplication`에서 `notice`의 검색 계약(`ApplicationNoticeSearchQueryRepository`)과 지역 요약(`NoticePageAssembler.summarizeRegions`)을 부른다. 같은 모듈 안이 된 `NoticeRecordCountQueryRepository`는 import가 없어졌다.

### 가독성 검토

- 선언·생성·사용: `NoticeJudgmentPort`의 중첩 타입은 쓰는 곳(`NoticeListService`, `NoticePageAssembler`, `NoticeListResponse`)에서 `Judgment`·`Outcome`·`Status`·`TrackIdentity`로 import해 이름이 짧다. 구현 클래스는 interface를 구현하므로 중첩 타입을 import 없이 쓴다.
- `NoticePageAssembler.assessment`는 순위 계산이 빠져 대표 결과를 그대로 옮기는 코드만 남았다.
- 남은 한계: `NoticeJudgmentService.toJudgment`의 `JudgmentError`·`RequestFailure` 두 갈래가 같은 값을 돌려준다. 이름 없는 패턴으로 합칠 수 있지만 다른 갈래와 모양을 맞추려고 두었다. `NoticePageAssembler`는 public이 되어 611의 조립 클래스 이름 정리 대상이다.

### 단언을 고친 테스트

JSON을 확인하는 Controller·통합 테스트의 단언은 고치지 않았다. 판정 결과 타입이 바뀌어 아래 단위 테스트의 단언을 고쳤다.

| 테스트 | 바뀐 것 |
| --- | --- |
| `NoticeListServiceTest.resultFilterRunsBeforePagingAndUsesRepresentativeResult` | `unitCountLabel`("지원 가능 1 / 전체 2") 대신 같은 값의 원천인 `Outcome("ELIGIBLE", 1, 2, null)`을 단언 |
| `NoticeListServiceTest.publicPageKeepsLatestContractAndSeparateUserChips` | 입력이 `ScopeUnit("RANK", 3)`에서 `Outcome`의 `bestRank` 3으로 바뀜. 응답의 `bestRank` 3 단언은 그대로 |
| `NoticeJudgmentServiceTest.judgmentsEmptyOnlyFailedNotices`(이름 변경) | `unitCountLabel`·`failureReason` 단언을 `Outcome`·`TrackIdentity`·실패 시 null 단언으로 바꿈. 두 값은 더 이상 넘기지 않는다 |
| `NoticeJudgmentServiceTest.judgedCarriesBestRankOfBestTrackAndEmptyTracksForMissingSummary`(새 테스트) | 옮긴 순위 계산: 대표 경로의 RANK만 순위, RANK가 아니면 null, 경로 요약 null은 빈 목록 |
| `NoticeJudgmentServiceTest`의 나머지 네 개, `NoticeJudgmentRecordTest` 한 개 | 메서드·타입 이름만 바꿈 |
| `NoticeJudgmentServiceTest.singleUnitHasNoUnitCountLabel`(rebase로 develop에서 들어온 테스트, 삭제) | 확인하던 `unitCountLabel`이 없어졌다. 같이 보던 "경로 요약 null은 빈 목록"은 위의 새 테스트가 본다 |

## 4. 검증 결과

ec60586c 위에서 커밋 전 작업 트리로 실행했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| 기능 하나를 끝낼 때마다 `./gradlew test --tests "*DependencyRulesTest" -PrefreezeArchRules` | 동결 목록 79 → 18 → 6 → 0줄. 매번 `git diff`에 더한 줄이 없었다(삭제뿐) |
| `notice` main에서 `^import com.oinkoink.domain.(judgment\|housingapplication).` grep | 15줄 → 0줄 |
| `./gradlew build` | 성공. 테스트 134개 클래스 1,275개 통과, 실패·오류·건너뜀 0. Checkstyle 위반 0건. 첫 실행은 import 순서 1건(`NoticeScheduleService`)으로 실패해 고쳤고, 두 번째 실행은 앞서 멈춘 빌드와 출력 폴더가 겹쳐 test 작업이 깨져 단독으로 다시 돌렸다 |
| `DependencyRulesTest` | 5건 통과(동결 없이) |
| `PackagePlacementRulesTest` | 11건 통과 |
| `NoticeListControllerTest`(A11·A13), `NoticeDetailControllerTest`(A17), `ApplicationNoticeSearchControllerTest`·`ApplicationNoticeSearchServiceTest`(B8, 통합) | 5·10·8·6건 통과. 단언 수정 없음 |
| `NoticeScheduleServiceTest`(A21), `MyApplicationServiceTest` | 4·10건 통과. 이름·import만 바뀜 |
| `./gradlew bootTestRun`(8080)으로 띄워 `/v3/api-docs`를 작업 전후로 받아 키를 정렬해 비교 | 경로 62개·스키마 206개로 같다. 차이는 `HomeScheduleResponse` → `NoticeScheduleResponse`, `ApiResponseHomeScheduleResponse` → `ApiResponseNoticeScheduleResponse`와 A21 경로의 참조뿐이다. 필드는 같다. `MissingField` 스키마는 바뀌지 않았다 |

- 생략·실행 불가 항목과 이유: 없음.

### rebase 뒤 검증

커밋 다섯 개를 `origin/develop` 9411f7bc 위로 rebase했다. 충돌은 다섯 파일에서 났고 모두 develop의 내용을 두고 이 작업의 변경을 다시 얹었다.

| 파일 | 충돌 원인과 해결 |
| --- | --- |
| `NoticeJudgmentService` | S15P31A303-574가 단건 판정을 지워 목록 다건 조회만 남았다. 그 위에 `NoticeJudgmentPort` 구현을 얹었다 |
| `NoticeJudgmentSummary` | develop이 `unitCountLabel` 계산을 이 파일로 옮겼다. 쓰는 곳이 없어 이 작업대로 지웠다 |
| `NoticeJudgmentServiceTest`·`NoticeJudgmentRecordTest` | develop 버전에 새 메서드·타입을 다시 적용했다 |
| `domain/README.md`·`judgment/README.md` | develop의 새 문장에 이 작업의 수정을 다시 적용했다 |

| 명령·확인 방법 | 결과 |
| --- | --- |
| `notice` main의 뒤 모듈 import grep | 0줄 |
| `./gradlew build` | 성공. 테스트 134개 클래스 1,269개 통과(develop이 지운 테스트만큼 줄었다), 실패·오류·건너뜀 0. Checkstyle 위반 0건 |
| `DependencyRulesTest`, `PackagePlacementRulesTest` | 5건, 11건 통과 |
| 위 Controller·통합 테스트 | 5·10·8·6건 통과. 단언 수정 없음 |
| develop(9411f7bc)을 임시 worktree에서, 이 브랜치를 작업 worktree에서 각각 `bootTestRun`으로 띄워 `/v3/api-docs`를 받아 키를 정렬해 비교 | 둘 다 경로 63개·스키마 209개. 차이는 rebase 전과 같이 `HomeScheduleResponse`·`ApiResponseHomeScheduleResponse`의 이름과 A21 경로의 참조뿐이다 |

## 5. 남은 것·위험

- 미충족 완료 기준: 없음.
- 남은 작업·위험:
  - rebase 뒤 `JudgmentFailureReason`을 쓰는 코드가 없다. 574가 단건 판정을, 이 작업이 `NoticeJudgmentSummary`를 지운 결과다. 지울지는 MR 전에 정한다.
  - 후속 티켓: S15P31A303-442(공고 일정 N+1)는 `NoticeScheduleService`를, S15P31A303-611(Card·조립 클래스 이름)은 `NoticeListResponse.Card`와 public이 된 `NoticePageAssembler`를 고친다. 둘 다 이 MR 뒤에 한다.
  - A16 `ScheduleResponse`와 A21 `NoticeScheduleResponse`의 이름이 비슷하다. 이번 범위에서는 바꾸지 않았다.
- 전달 상태: 커밋 여섯 개(이 결과 문서 갱신 포함), `origin/develop` 9411f7bc 위로 rebase 완료. push·MR 전. 머지와 Jira 완료 처리는 하지 않는다.
