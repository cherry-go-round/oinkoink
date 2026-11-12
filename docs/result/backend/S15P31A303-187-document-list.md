# S15P31A303-187 — 서류 목록·발급 기준 조회 API

## 1. 머리말

- 티켓: <https://ssafy.atlassian.net/browse/S15P31A303-187>
- 브랜치: `feat/S15P31A303-187-document-list`
- 계획서: [S15P31A303-187-document-list.md](../../plan/backend/S15P31A303-187-document-list.md)
- 한 줄 요약: 서류 목록(B20)과 발급 기준 상세(B21)를 `preparation` 모듈에 만들었다. 서류 체크 대상 키에 배우자 `SPOUSE`를 더했다.

## 2. 구조

`backend/src/main/java/com/oinkoink/domain/preparation/` 아래에 추가·변경했다.

| 위치 | 내용 |
| --- | --- |
| `presentation/` | `DocumentListController`, `DocumentListExceptionHandler` (신규) |
| `presentation/api/` | `DocumentListApi`, `DocumentListExamples` (신규) |
| `application/` | `DocumentListService`, `DocumentListQueryRepository` (신규) |
| `application/dto/response/` | `DocumentListResponse`, `DocumentDetailResponse` (신규) |
| `domain/` | `DocumentStageRule`, `DocumentListRule`, `DocumentDecision` (신규). `IssueCriteria`에 `describe()`·`IssueGuide`, `DocumentTargetKey`에 `SPOUSE` (변경) |
| `infrastructure/` | `JdbcDocumentListQueryRepository` (신규) |

테스트는 `DocumentStageRuleTest`·`DocumentListRuleTest`·`DocumentListControllerTest`·`DocumentListIntegrationTest`를 새로 만들었다. `IssueCriteriaTest`·`DocumentTargetKeyTest`·`DocumentCheckIntegrationTest`·`OpenApiDocumentationTest`는 고쳤다. 픽스처는 `src/test/resources/preparation/document-list-fixture.sql`이다.

문서는 다음을 반영했다.

- `docs/api/notice-analysis-api.md`
  - 11/09 변경 이력
  - 엔드포인트 표의 B20·B21
  - B16 `targetKey` 설명과 「추가 확인」
  - B20·B21 절
- `domain/README.md`: 모듈 책임

마이그레이션은 없다. `preparation_item.target_key`에 형식 제약이 없어 `SPOUSE`를 그대로 저장할 수 있다.

## 3. 코드

- **서류 결정은 저장된 판정 기록에서 읽는다.**
  - 읽는 범위는 회원·공고 현재 버전·규칙 차수의 가장 최근 `assessment_record`이고, 그 안에서 신청 구분(`source_apply_track_id`)의 `documents.items`만 쓴다.
  - 판정은 다시 하지 않는다.
  - JSON은 판정 API 계약 모양(snake_case)이다. `judgment` 모듈의 infrastructure DTO를 가져오지 않고, preparation의 JDBC 조회가 필요한 칸만 SQL로 읽는다.
- **단계는 신청 상태로 정한다(`DocumentStageRule`).**
  - BE는 엔진에 신청 상태·제출 단계를 보내지 않는다. 그래서 엔진의 `stage`·`preview`는 늘 첫 단계를 가리키므로 쓰지 않는다.
  - 매핑표는 계획서 결정 3이다. 절차를 모르면 `STANDARD`로 본다(-186과 같은 기준).
- **묶음·결정·대상 키 규칙은 domain에 모았다(`DocumentListRule`).**
  - 묶음은 `MYMY`를 뺀 첫 출처이고, `MYMY`만 있으면 `MYMY` 묶음이다.
  - 서류 결정은 사람별 결정을 합친다. 엔진의 `doc_state`와 같은 우선순위다.
  - 필요 이유는 원문 조건 문구를 먼저 쓰고, 없으면 안내 문구다.
  - 엔진 `member_id`는 `null` → `SELF`, `SPOUSE` → `SPOUSE`, 숫자 → `PERSON:{id}`, 그 밖(`UNLISTED-…`) → `HOUSEHOLD`로 바꾼다.
- **「세대원 수만큼」(`HOUSEHOLD`)이 되는 경우는 두 가지다.**
  - 엔진이 행 없는 사람(`UNLISTED-…`)을 낸 경우다.
  - 세대원별 서류인데 엔진이 세대범위를 판정하지 못해 사람 없이 `EXPR_ERROR` 한 줄을 낸 경우다. 본인 한 줄과 구별할 칸이 엔진 계약에 없어서 이 조건으로 판단한다.
- **판정 결과가 없으면 모두 확인 필요다(결정 2).** 요건마다 `CHECK_NEEDED`·`NOT_JUDGED` 한 항목을 둔다. 세대원별 서류는 `HOUSEHOLD`, 그 밖은 `SELF`다. 응답의 `judged=false`로 구별한다.
- **신청 구분이 없는 기록은 공통 요건만 담는다(구현 중 결정, 계획서에 추가).**
  - 판정 결정은 신청 구분별이라 이 경우에는 쓰지 않는다.
  - 신청 구분별 요건이 있으면 `trackNeeded=true`로 알린다.
  - 요건이 하나도 없을 때만 `MISSING`이다.
- **체크 값은 B16의 `DocumentCheckQueryRepository.findChecks`를 그대로 쓴다.** (`requirementId`, `stage`, `targetKey`)로 붙이고, 저장한 적 없으면 `UNPREPARED`다.
- **표시 이름**
  - 세대원은 `HouseholdMemberService`의 카드 라벨(「부모 1」)을 그대로 쓴다.
  - 자녀는 행이 세대원 카드에 없어 등록 순서로 「자녀 n」을 붙인다.
- **발급 기준 문구는 기존 `IssueCriteria`에 더했다.**
  - 기준일 계산은 B16 경고와 같은 SQL(정정 기준일 → 확정 공고일)이다.
  - 날짜로 바꾸는 것은 공고일 기준 「이후」뿐이다.
  - 신청일·제출일 기준은 문구로만 낸다.
  - 기준을 찾지 못하면 날짜 없이 미기재 문구와 `missing=true`를 낸다.
- **최신 develop 반영**
  - 작업 중 -436이 머지돼 `ApplicationCardQuery`가 `ApplicationRecordQueryRepository`(`RecordSummary`·`RecordDetail`)로, `ApplicationNotFoundException`이 `application/exception`으로 옮겨졌다.
  - 사용자 확인을 받아 187의 추적 파일만 stash한 뒤 fast-forward하고 다시 적용했다. 충돌은 없었다.
  - 새 이름에 맞춰 import·타입을 고쳤다.

가독성 검토:

- `DocumentListService.findDocuments`는 「기록 확인 → 지금 단계 → 공고 요건 → 판정 결정·체크 값 합치기 → 출처별 묶음」 순서가 메서드 안에서 그대로 읽히게 두었다. 사람별 펼치기는 같은 입력(저장 체크·라벨·전체 보기 여부)을 함께 쓰므로 `DocumentTargets` record에 모았다.
- 요건의 공고 안내 문구 9개는 `Requirement`에 평탄하게 두지 않았다. `Guidance`로 묶어 정렬·묶음에 쓰는 값(단계·출처·소요 기간)과 화면 문구를 구분했다.
- 남은 한계
  - `DocumentListResponse.Document`는 12칸이다. 화면이 한 번에 쓰는 값이라 더 나누지 않았다.
  - `toEntry`(일정 → `ScheduleEntry`)는 `NextTaskService`와 같은 코드가 한 번 더 있다. 공용화는 범위 밖으로 두었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests 'com.oinkoink.domain.preparation.*'` (최신 develop 반영 전) | 성공. preparation 118개 통과(새 B20·B21 테스트 44개 포함) |
| `./gradlew build` 1차 (최신 develop 반영 후) | 실패 2건. `checkstyleTest` 줄 길이(`DocumentTargetKeyTest`), `OpenApiDocumentationTest` 경로 수 59 → 61. 둘 다 고침 |
| `./gradlew build` 2차 | 성공(`BUILD SUCCESSFUL`). Checkstyle·NullAway 컴파일·테스트 1252개 통과, 실패·건너뜀 0 |

티켓 6번 수용 기준과 테스트의 대응:

| 기준 | 테스트 |
| --- | --- |
| 정답 서류 대비 누락·과잉 0건 | `DocumentListIntegrationTest.currentStageListsOnlyNeededDocumentsGroupedBySource`: 필요·확인 필요 4건과 정확히 일치, 불필요·다른 신청 구분·다른 단계 제외 |
| 기준일 없는 서류에 날짜 없음 | `IssueCriteriaTest.missingCriteriaMakesNoDate`, `DocumentListIntegrationTest.criteriaWithoutDateStayAsWordsOrMissing` |
| 공고일 → 날짜 변환 | `IssueCriteriaTest.noticeDateAnchorBecomesADate`, `DocumentListIntegrationTest.noticeDateCriteriaBecomesADate` |
| 세대원 3명 → 항목 3개 | `DocumentListIntegrationTest.householdDocumentHasOneItemPerPerson`(본인·부모 1·부모 2) |
| WIN_FIRST 신청 완료에서 심사 서류는 미리 보기만 | `DocumentStageRuleTest.winFirstSubmittedRecordSeesReviewDocumentsOnlyAsPreview`(단위). 샘플 공고에 당첨 먼저 공고의 서류 요건이 없어 통합 테스트는 없다 |

- 생략·실행 불가 항목과 이유: 「10 목록·10-1이 실 API로 동작」은 FE 연동(-334)의 범위라 확인하지 않았다. 로컬 서버를 띄워 화면으로 확인하지도 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop` 6e496a2(-436 머지)까지 반영했다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「10 목록·10-1이 실 API로 동작」: FE 연동(-334) 후 확인이 필요하다.
  - 「일반 안내 라벨」(발급 기준 상세): 서류 사전 데이터가 없어 구현하지 않았다. 공고 값이 없으면 `null`이다.
- 남은 작업·위험
  - 서류 사전·기관 대표 링크·「세대원 전원 동의 필요」 문구는 근거 데이터가 없다. 후속 티켓이 필요하다.
  - 판정 기록이 공고 현재 버전·규칙 차수와 다르면(정정 뒤 재판정 전) 판정 결과가 없는 것으로 보아 모두 확인 필요가 된다.
  - 엔진의 「세대범위 판정 불가」 한 줄을 `EXPR_ERROR`와 `member_id=null`로 추정한다. 엔진 계약이 바뀌면 함께 고쳐야 한다.
  - B20·B21 계약은 FE(-334)와 아직 합의하지 않았다.
- 전달 상태: 미커밋·미push·MR 없음.
