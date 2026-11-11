# S15P31A303-665 — 직접 확인 조건 「해당 없음」 체크 저장·조회 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-665
- 브랜치: `feat/S15P31A303-665-direct-check-confirmations`
- 계획서: [S15P31A303-665-direct-check-confirmations.md](../../plan/backend/S15P31A303-665-direct-check-confirmations.md)
- 한 줄 요약: 결격 직접 확인 줄의 「해당 없음」 체크를 새 표에 저장하는 A31(`PUT`)·A32(`DELETE`)를 만들고, A3 직접 확인 줄에 `checked`를 내린다. 체크는 판정 결과를 바꾸지 않는다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `backend/src/main/resources/db/migration/V202611111354__create_direct_check_confirmation.sql` | 새 표 `housing.direct_check_confirmation`(회원·공고 버전·규칙 id 유일, 회원 삭제 시 함께 삭제, `backend`만 권한) |
| `judgment/application/DirectCheckService` | A31·A32. 판정 기록으로 체크할 수 있는 조건인지 확인하고 저장·삭제 |
| `judgment/application/DirectCheckQueryRepository` + `infrastructure/persistence/JdbcDirectCheckQueryRepository` | 회원·공고 버전의 체크한 규칙 id 읽기 |
| `judgment/infrastructure/persistence/DirectCheckWriter` | 체크 넣기(있으면 그대로)·지우기 |
| `judgment/application/ConditionAssembler`·`AssessmentConditionService` | A3 직접 확인 줄에 `checked`를 채움. 판별은 `isDirectCheck` 하나 |
| `judgment/application/dto/response/AssessmentCondition`·`DirectCheckResponse` | A3 `checked` 칸, A31·A32 응답 |
| `judgment/application/exception/DirectCheckNotFoundException`, `presentation/JudgmentExceptionHandler` | 체크할 수 없는 조건 → 404 `SUBJECT_NOT_FOUND` |
| `judgment/presentation/api/AssessmentApi`·`AssessmentExamples`, `presentation/AssessmentController` | A31·A32 HTTP 계약·문서·실행 |
| 테스트 | `DirectCheckServiceTest`(새, DB), `DirectCheckConfirmationMigrationTest`(새, DB), `ConditionAssemblerTest`·`AssessmentControllerTest`·`DbRolePermissionTest`·`OpenApiDocumentationTest` 보강 |
| 문서 | ADR 0026과 ADR 목록, `judgment/README.md`, `db/migration/README.md`, `docs/api/notice-analysis-api.md`(엔드포인트 표·A3 `checked`·A31·A32 절·변경 이력) |

## 3. 코드

계획서 결정(11/11): D1 A3에 `checked` + 저장 API만 새로, D2 회원·공고 버전·규칙 id로 묶음(차수 없음), D3 새 표, D4 상태·개수는 FE가 셈, D5 직접 확인 줄이 아니면 404.

- **판정과 분리**: 체크는 판정 요청(`notice_answers`)·판정 기록·재사용 키에 들어가지 않는다. 그래서 체크해도 A1이 같은 기록을 재사용하고 판정 API를 다시 부르지 않는다(`DirectCheckServiceTest.checkDoesNotChangeJudgment`).
- **체크 대상 확인**: `DirectCheckService.findCheckedRule`이 `AssessmentRecordLookup`으로 본인 기록·신청 구분을 찾고, 그 신청 구분의 신청 자격 조건(계약·입주 단계 제외) 중 대표 사유가 `DIRECT_CHECK`인 규칙만 받는다. A3 `checked`를 정하는 `ConditionAssembler.isDirectCheck`와 같은 기준이다.
- **같은 요청 반복**: 넣기는 `on conflict … do nothing`이라 처음 체크한 시각을 지킨다. 지우기는 없어도 아무것도 하지 않는다. 유일 제약이 DB에서 중복을 막는다.
- **공고 버전**: 저장 키의 공고 버전은 화면에 보인 판정 기록의 버전이다. A3가 이전 기준 결과를 보여 줄 때도 줄과 체크가 같은 버전을 가리킨다.
- **API 모양**: 팀의 켜기·끄기(찜 F2·F3)와 같이 `PUT`·`DELETE`, 응답은 `{conditionId, checked}`. 경로를 `assessmentId` 아래에 둬 A3와 같은 권한·404 규칙을 쓴다.

### 개발 DB에서 확인한 것

- 같은 공고 버전의 규칙을 다시 뽑아도 `source_rule_id`는 같았다(버전 36 차수 0~4의 `R-b4fd83a5-B13-03` 등). 그래서 차수를 키에 넣지 않았다.
- 규칙 `natural_key`는 `GENERAL|GENERAL|DEFAULT|-|APPLY|OTHER_DUPLICATE`처럼 항목 단위라 규칙 하나를 가리키지 못한다.

### 커밋 전 규칙 대조(11/11)

읽은 것: `backend/AGENTS.md`, [Java/Spring 메서드 네이밍](../../conventions/backend/function-naming.md), [Java 코드 가독성](../../conventions/backend/readability.md), [ADR 목록](../../../backend/docs/adr/README.md)(0014·0015·0016·0017·0021), `judgment/README.md` 호환성 규칙, `db/migration/README.md`. 석호님 리팩터링(-436 하위 패키지, -443·-434 모듈 순서·Port, -610 애그리거트 루트, -611 조회 서비스 분리, -625·-626 `*QueryRepository` 필드 이름)도 같이 대조했다.

| 규칙 | 이 티켓 코드 | 결과 |
| --- | --- | --- |
| 하위 패키지(-436): 서비스·조회 계약은 `application` 루트, 응답은 `application/dto/response`, 예외는 `application/exception`, 문서는 `presentation/api` | `DirectCheckService`·`DirectCheckQueryRepository`, `DirectCheckResponse`, `DirectCheckNotFoundException`, `AssessmentApi`·`AssessmentExamples` | 맞음 |
| 조회 계약은 `*QueryRepository` interface + `Jdbc*` 구현(ADR 0015), 쓰기는 대상 아님 | `DirectCheckQueryRepository`/`JdbcDirectCheckQueryRepository`, 쓰기 `DirectCheckWriter`(`MyTrackWriter`와 같은 모양) | 맞음 |
| `*QueryRepository` 필드 이름(-625·-626) | `directCheckQueryRepository`(「DirectCheck」를 빼면 무엇을 읽는지 사라짐) | 맞음 |
| 모듈 순서(-443·-434, ADR 0017) | `judgment` 안에서만 새 참조. 다른 모듈 참조 추가 없음 | 맞음 |
| 요청 DTO를 서비스에 넘기지 않음(ADR 0014), 응답은 application(ADR 0016), `@ResponseStatus` 없음 | 경로 값만 받아 Controller가 꺼내 넘김. 200만 씀 | 맞음 |
| 이름: Repository는 Spring Data 어휘, 서비스는 업무 동작, 목록 조회는 빈 집합 | `saveCheck`·`deleteCheck`, `checkCondition`·`uncheckCondition`(찜 `likeHouse`·`unlikeHouse`와 같은 꼴), `findCheckedRuleIds`는 없으면 빈 집합 | 맞음 |
| 업무 규칙 위치(DDD) | 「직접 확인 줄만 체크」는 `DirectCheckService`·`ConditionAssembler.isDirectCheck`(application) | 그대로 둠. 판단 재료가 판정 응답 DTO(`infrastructure/client/dto`)라 domain 계층이 참조할 수 없다. A3의 `linkAction` 같은 규칙도 같은 곳에 있다 |
| 애그리거트 구조도(`backend/docs/애그리거트구조.mmd`) | 새 엔티티 없이 JDBC로 쓰는 회원 데이터 | 구조도에 넣지 않음. 같은 판정 모듈의 공고별 응답(내 신청 구분·공고 전용 답, `MyTrackWriter`·`NoticeAnswerRepository`)도 엔티티 없이 쓰고 구조도에 없다. 체크 대상 확인은 판정 기록 애그리거트를 읽어 한다 |
| 가독성: 같은 타입 위치 인자 | 처음 설계는 `saveCheck(long memberId, long noticeVersionId, String ruleId)` | `DirectCheckWriter.CheckedRule` record로 묶어 회원·버전 long이 뒤바뀌지 않게 함 |
| 가독성: 문서 애너테이션은 속성·파라미터별 한 줄 | A31·A32 `@Operation`·`@ApiResponse`·파라미터 | 맞음(A4·A7과 같은 꼴) |
| Null 계약 | A3 `checked`는 `@Nullable Boolean`(직접 확인 줄이 아니면 null), 나머지 null 없음 | NullAway 컴파일 통과 |
| 시각은 `Clock`(ADR 0011) | Java에서 시각을 만들지 않음. `checked_at`은 DB `clock_timestamp()` | 맞음 |
| 새 표 GRANT·권한 테스트·README | 같은 파일에 GRANT, `DbRolePermissionTest` 분류, `db/migration/README.md` 한 줄 | 맞음 |
| 저장 방식 결정은 ADR | ADR 0026(Accepted, D2·D3 지영 확인) | 맞음 |

가독성 남은 한계: `ConditionAssembler.createConditions`가 매개변수 5개가 됐다. 타입이 모두 달라(Track·요청·기준일·질문 연결·규칙 id 집합) 뒤바뀔 위험은 낮아 묶지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileJava compileTestJava` | 성공(NullAway 포함) |
| `.\gradlew.bat test --tests "*DirectCheck*" --tests "*ConditionAssemblerTest" --tests "*AssessmentControllerTest" --tests "*DbRolePermissionTest" --tests "*AssessmentConditionServiceTest"` | 성공. `DirectCheckServiceTest` 5, `DirectCheckConfirmationMigrationTest` 4, `ConditionAssemblerTest` 8, `AssessmentControllerTest` 8, `DbRolePermissionTest` 5, `AssessmentConditionServiceTest` 5 모두 통과 |
| `.\gradlew.bat build` (1차) | 실패 2건. ① `checkstyleTest`: `DirectCheckServiceTest` 한 줄이 120자를 넘음 → SQL을 텍스트 블록으로 나눔. ② `OpenApiDocumentationTest`: 문서 경로 수 72 → 73(A31·A32가 한 경로) → 기대값을 73으로 고치고 A31·A32 요약·404 코드 검사를 더함. 나머지 1615개는 통과 |
| `.\gradlew.bat checkstyleMain checkstyleTest`, `test --tests "*OpenApiDocumentationTest" --tests "*DirectCheckServiceTest"` | 고친 뒤 성공 |
| `.\gradlew.bat build` (2차) | 성공(checkstyle·NullAway 컴파일·테스트 1616개 모두 통과, 건너뜀 0) |

새 테스트가 보는 것:

- A3: 체크 전 `false`, 체크 뒤 `true`, 직접 확인이 아닌 줄은 `null`
- 같은 요청 반복: 체크 두 번에 행 하나·처음 시각 그대로, 체크 풀기 두 번도 `false`
- 거절: 직접 확인이 아닌 줄·없는 조건은 `DirectCheckNotFoundException`, 남의 기록은 `AssessmentRecordNotFoundException`, 거절하면 저장하지 않음
- 판정 불변: 체크 뒤 A1이 같은 `assessmentId`를 재사용하고 판정 API 호출 1번 그대로, 판정 기록 수·조건 결과 그대로
- 공고 버전: 정정 버전에서는 체크가 보이지 않음
- DB 제약: 같은 키 중복 거절, 다른 회원·버전은 따로, 빈 규칙 id 거절, 회원 삭제 시 함께 삭제
- HTTP: A31·A32 주소·응답 모양, 404 코드 두 가지, `conditionId` 모양 오류 400

- 생략·실행 불가 항목과 이유: 로컬 `bootTestRun` curl 확인은 하지 않았다. `bootTestRun`의 판정 API 주소가 테스트용 가짜라 A2로 판정 기록을 만들 수 없고, 직접 확인 줄이 있는 판정 기록이 있어야 A31을 부를 수 있다. 같은 흐름(A2 → A31 → A3, 실제 DB)은 `DirectCheckServiceTest`가 보고, HTTP 모양은 `AssessmentControllerTest`가 본다. 머지·배포 뒤 개발 서버에서 직접 확인 줄이 있는 공고로 A3 → A31 → A3을 확인한다.
- 최신 기준 브랜치 반영 여부: develop `316f7675`에서 땄다. 11/11 fetch 기준 develop은 `c8d28afd`다. 그 사이 바뀐 파일 중 이 브랜치와 겹치는 것은 `docs/api/notice-analysis-api.md`뿐이고 다른 절(B22·변경 이력 -649)이다. 이 브랜치의 마이그레이션(`V202611111354`)보다 늦은 마이그레이션은 develop에 없다. rebase는 MR 직전에 한다.

## 5. 남은 것·위험

- 미충족 완료 기준: DB 마이그레이션 가은님 승인, FE -485와 칸 이름 맞추기(FE 작업 때 확인), 리뷰와 develop Merge.
- 남은 작업·위험:
  - 마이그레이션 파일 버전은 `V202611111354`다. 머지 전에 이보다 늦은 마이그레이션이 develop에 먼저 들어가면 버전을 올려야 한다.
  - 노션 FE-BE API 명세에 A31·A32와 A3 `checked`를 더해야 한다(지영).
  - 재추출이 같은 규칙 id를 다른 규칙에 쓰면 남은 체크가 다른 줄에 붙을 수 있다(ADR 0026 재검토 조건). 개발 DB에서는 보지 못했다.
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 허락을 받는다.
