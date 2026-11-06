# S15P31A303-253 — 서류 체크 상태 저장 API

## 1. 머리말

- 티켓: <https://ssafy.atlassian.net/browse/S15P31A303-253>
- 브랜치: `feat/S15P31A303-253-document-check-state`
- 계획서: [S15P31A303-253-document-check-state.md](../../plan/backend/S15P31A303-253-document-check-state.md)
- 한 줄 요약: 서류 체크 한 항목의 준비 상태·발급일을 저장하는 B16을 `preparation` 모듈에 만들었다.

## 2. 구조

`backend/src/main/java/com/oinkoink/domain/preparation/` 아래에 추가했다.

| 위치 | 내용 |
| --- | --- |
| `presentation/` | `DocumentCheckController`, `DocumentCheckExceptionHandler` |
| `presentation/api/` | `DocumentCheckApi` |
| `presentation/dto/` | `DocumentCheckRequest` |
| `application/` | `DocumentCheckService`, `DocumentCheckQueryRepository` |
| `application/dto/` | `DocumentCheckServiceRequest`, `DocumentCheckResponse` |
| `application/exception/` | 요건 없음·제출 단계·MyMy 불가·종료 기록 예외 |
| `domain/` | `DocumentCheckState`, `DocumentStage`, `DocumentTargetKey`, `IssueCriteria`, `IssuedOnWarning` |
| `infrastructure/` | `DocumentCheckRepository`, `JdbcDocumentCheckQueryRepository` |

문서는 `docs/api/notice-analysis-api.md`에 B16을, `domain/README.md`에 모듈 책임을 반영했다. 마이그레이션은 없다.

## 3. 코드

FE-BE API 명세에는 서류 화면 API가 없었다(「11/03 서류 선별」 참고). B16 계약은 티켓과 PRE 통합 기획안의 PRE-02·03·05, DB 제약을 근거로 이 티켓에서 새로 정해 명세에 더했다. FE·187 담당과 아직 합의하지 않았다.

- **행은 첫 저장 때 만든다.** 187이 체크 전에 행을 만들 필요가 없다. `ux_preparation_item_one_current_requirement`를 대상으로 한 `ON CONFLICT`라 동시 첫 저장에도 한 행만 남는다.
- **요건은 공고의 현재 판본·규칙 차수에서 찾는다.** 신청 기록의 등록 판본이 아니다. -254와 같은 기준이다.
- **외부 식별자는 `source_doc_requirement_id`다.** 내부 PK는 재추출 때 바뀐다.
- **제출 검사는 서비스와 트리거 두 곳에 있다.** 트리거는 UPDATE만 막아서 새 항목은 서비스 검사가 막는다. 서비스 검사 뒤 제출이 먼저 저장되면 트리거의 `23514`를 같은 예외로 바꾼다. 다른 제약 위반과 구분하려고 트리거 문구로 판별한다.
- **재확인 표시는 준비했다고 저장할 때만 내린다.** DB 제약상 `needs_reconfirmation=true`는 `UNPREPARED`에서만 가능해서, 내리지 않으면 재체크가 제약 위반으로 실패한다.
- **발급일 경고는 공고 값을 따른다.** 기간을 14일로 고정하지 않고 `issue_window.days`를 쓴다. 기준이 없으면 경고하지 않는다.
- **`applicationId`는 경로 문자열로 받는다.** 숫자가 아니면 404라는 B3 계약에 맞췄다.

가독성 검토:

- 같은 타입이 나란히 오는 위치 인자를 줄였다. 저장 쿼리는 판본·차수·공고 id를 넘기지 않고 `doc_requirement_id`로 DB에서 읽어, 메서드 인자가 세 개다.
- 발급 기준 네 값은 `IssueCriteria`로 묶고 판단도 그 안에 뒀다. 조회부와 서비스에 조건이 흩어지지 않는다.
- 서비스의 `saveCheck`는 검증 순서가 한눈에 읽히도록 검증을 `verify*`로 나눴다.
- 남은 한계: `IssueCriteria`의 `anchor`·`windowKind`는 문자열이다. 공고 계약 값이라 enum으로 바꾸면 알 수 없는 값의 처리가 새로 필요해 그대로 뒀다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` | 성공. 테스트 1,118개 통과, 실패 0(checkstyle·NullAway·ArchUnit 포함) |
| `./gradlew checkstyleTest test --tests '...DocumentCheckIntegrationTest'` | 성공. 401 테스트를 더한 뒤 13개 통과 |
| `./gradlew bootTestRun` + curl 22건 | 실제 서버·로그인 토큰으로 확인. 정상 8건 200, 오류 12건이 명세의 상태·코드와 일치, 제출 후 저장 2건 409. 서버 로그 ERROR 0건 |
| curl 동시 첫 저장 8건 | 8건 모두 200, 행은 1개 |
| 다시 로그인한 토큰으로 저장 후 DB 조회 | 앞선 토큰으로 저장한 행이 커밋되어 남아 있고, 새 토큰의 저장도 200 |

첫 `./gradlew build`는 `OpenApiDocumentationTest`의 경로 수(48→49) 때문에 실패했다. 새 API로 생긴 예상된 변경이라 수를 올리고 B16 요약 검사를 더했다.

완료 기준별 확인:

| 항목 | 테스트 |
| --- | --- |
| 저장·재저장 한 행, 사람 단위 | `savedCheckCanBeReadAgainAndSavingTwiceKeepsOneRow`, `eachPersonHasItsOwnCheck` |
| MyMy 제한 | `myMyIsAllowedOnlyForMarkedDocuments` |
| 발급일 경계 | `IssueCriteriaTest`, `earlyIssueDateIsWarnedAndStillSaved`, `applyDateWindowIsCountedFromToday` |
| 제출 후 거부 | `submittedStageRejectsBothExistingAndNewItems`, `triggerRejectionAfterTheServiceCheckIsTheSameFailure` |
| 본인 기록 권한 | `otherMembersRecordAndHouseholdPersonAreRejected`, `unauthenticatedRequestIsRejected` |
| 저장 실패 오류 | `DocumentCheckControllerTest.failuresMapToSpecifiedCodes` |

- 생략·실행 불가 항목과 이유:
  - 재로그인 후 유지는 DB 행과 새 토큰의 저장으로 확인했다. 체크 값을 내리는 조회 API가 없어 API 응답으로 다시 읽지는 못했다. 187이 붙으면 화면 경로로 확인한다.
  - curl의 제출 기록은 B5가 없어 SQL로 넣었다.
  - B5·체크 동시 저장은 재현하지 않았다. 트리거 경로는 서비스를 건너뛰어 저장소를 직접 호출해 확인했다.
  - 테스트와 `bootTestRun`은 `backend` 역할이 아닌 테스트 계정으로 실행한다. 쓰는 테이블의 권한은 마이그레이션의 GRANT로 확인했다.
  - curl 데이터는 테스트 샘플 공고다. 실제 수집 공고로는 확인하지 않았다.
- 최신 기준 브랜치 반영 여부: 미반영. `efe6d47` 기준이고, 그 뒤 develop에 -436 notice 패키지 변경이 머지됐다. 규칙 차이를 비교했을 때 이번 코드와 충돌하는 규칙은 없었다. 커밋 뒤 rebase하고 전체 검사를 다시 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「API 문서·리뷰·실제 머지 완료」 중 리뷰·머지. 나머지는 위 검증 범위에서 충족했다.
- 남은 작업·위험:
  - -187이 서류 목록 응답에 `requirementId`·`stage`·`targetKey`와 현재 체크 값을 내려야 FE가 연결할 수 있다. 187 티켓에 아직 없다.
  - 현재 단계가 아닌 단계, 선별 결과가 불필요인 요건의 저장은 막지 않는다. 판단 재료가 -187에 있다.
  - B5와 첫 체크 저장이 동시에 일어나면 제출 단계에 체크 행이 남을 수 있다. 막으려면 트리거 변경과 DB 담당 승인이 필요하다.
  - 트리거 문구로 제출 거부를 판별하므로 문구를 바꾸면 500이 된다. `triggerRejectionAfterTheServiceCheckIsTheSameFailure`가 이를 잡는다.
  - 용어사전의 `제출자료`·`서류 제출` 정의가 PRE-05와 다르다. 별도로 고친다.
- 전달 상태: 미커밋, 미push, MR 없음. Jira는 `진행 중`이다.
