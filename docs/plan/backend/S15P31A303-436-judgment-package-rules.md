# S15P31A303-436 — judgment 모듈에 패키지 배치·명칭 규칙 적용과 적용 모듈 목록 제거 (MR 5/5)

## 티켓·완료 기준

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436), 현재 진행 중. 담당자는 비어 있다.
- 브랜치: `refactor/S15P31A303-436-judgment-package-rules` (`origin/develop` 6e496a29에서 분리). 4/5(housingapplication, !316)가 머지된 뒤다. 열린 MR은 !315(S15P31A303-517, member 프로필) 하나뿐이다.
- 작업 크기: 중간. `judgment` main 파일 118개 가운데 약 20개를 옮기거나 새로 만들고, 테스트 약 15개를 함께 고친다. 검사 테스트의 구조를 바꾼다.
- 이 계획서의 범위: 티켓의 MR 다섯 개 중 마지막이다. `judgment`에 규칙을 적용하고, 적용 모듈 목록(`APPLIED_MODULES`)을 없애 전체 모듈에 적용한다.
- 이 MR에서 채우는 완료 기준(티켓):
  - [ ] ArchUnit 배치·명칭·`@ResponseStatus` 규칙이 다섯 모듈 전체에 적용되어 통과(목록 제거)
  - [ ] ArchUnit 동결 목록에 새 항목 없음
  - [ ] 전체 테스트 통과, OpenAPI·JSON 변화 없음
- 이 MR로 닫히는 티켓 기준: 화면 이름 변경(`HomeNoticeCountResponse`→2/5, `HomeApplications*`→4/5)과 다섯 모듈 적용. 남는 것은 MR 다섯 개 머지뿐이다. Jira 상태는 사람이 머지한 뒤에 확인한다.

## 왜 필요한가

적용 모듈에 `judgment`를 넣고 `PackagePlacementRulesTest`를 돌리면 아래처럼 실패한다(6e496a29 기준).

| 규칙 | 내용 | 위반 |
| --- | --- | --- |
| P3 | application의 `*Exception`은 `application.exception`에 있다 | 10 |
| P6 | presentation의 `*Request`는 `presentation.dto`에 있다 | 2 |
| P7 | `*Api`·`*Examples`는 `presentation.api`에 있다 | 5 |
| P8 | `presentation` 루트는 `io.swagger`를 참조하지 않는다 | 391(애너테이션 참조 수) |
| P9 | `@ResponseStatus`를 쓰지 않는다 | 1 |

`judgment`는 응답이 이미 `application/dto/response`에 있고 조회 계약 `ClosedApplicationQueryRepository`는 4/5에서 바꿨다. Controller에는 Swagger 애너테이션이 없다. P8의 391건은 `*Api`가 presentation 루트에 있어서 걸린다.

## 할 일 — 파일 단위

경로의 `J`는 `backend/src/main/java/com/oinkoink/domain/judgment`, `T`는 `backend/src/test/java/com/oinkoink`다.

### 1. 예외 10개를 `application/exception`으로

- `J/application/exception/`(새 패키지, `package-info.java` 포함): `AssessmentNotFoundException`, `AssessmentRecordNotFoundException`, `GateNotAnsweredException`, `MemberNotFoundException`, `NoticeNotFoundException`, `NoticeVersionNotFoundException`, `QuestionNotAvailableException`, `QuestionNotFoundException`, `TrackNotAvailableException`, `TrackNotFoundException`.
- 본문은 그대로다. 쓰는 곳은 `judgment` main 20개, 다른 모듈 main 2개, 테스트 9개이고 import만 바뀐다.

### 2. `@ResponseStatus` 제거

`NoticeVersionNotFoundException`의 `@ResponseStatus(HttpStatus.NOT_FOUND)`와 import 두 줄을 지운다.

- 이 예외는 `NoticeJudgmentService.getNoticeJudgment` 한 곳만 던진다. 그 메서드는 HTTP 경로가 없고 운영 코드에서 부르는 곳도 없다(테스트만 부른다). 그래서 HTTP 응답은 달라지지 않는다.
- `JudgmentExceptionHandler`에는 이 예외의 처리기가 없다. 앞으로 이 예외를 HTTP로 내보내는 경로를 만들면 핸들러에 처리기를 둬야 한다.
- `J/README.md` 25행("기존 404 예외인 … `@ResponseStatus`는 호환성을 위해 application에 남긴다")을 이 내용으로 고친다. S15P31A303-432가 `getNoticeJudgment`와 이 예외를 지우면 그 문장도 함께 정리된다. 432는 아직 시작 전이다.

### 3. 프로필 스냅샷 조회를 서비스와 읽기 전용 조회로 나누기

`MemberProfileSnapshotReader`(`J/infrastructure/profile`)는 이름과 달리 읽기만 하는 객체가 아니다. 하는 일은 넷이다.

| 단계 | 하는 일 | 성격 |
| --- | --- | --- |
| 1 | member 모듈의 `MemberProfileQueryService.findCompletedProfile`로 저장 프로필을 받는다 | 다른 모듈의 서비스 호출 |
| 2 | 프로필의 지역 코드(5자리)를 `housing.region.full_name`으로 바꾼다 | SQL 한 줄(유일한 DB 읽기) |
| 3 | `ClosedApplicationQueryRepository`로 종료 목록 기록을 받는다 | 계약 호출 |
| 4 | 답을 상태별로 나누고 사람·세대원·이력을 판정 엔진 요청 모양(`ProfileSnapshot`)으로 바꾼다 | 순수 변환 |

`*QueryRepository`는 "DB를 읽기만 하는 조회 객체"라서 이 클래스 전체에 붙일 수 없다. 읽기만 하는 부분을 떼어 조회 객체로 두고, 나머지는 그 조회 객체를 쓰는 서비스로 둔다.

| 지금 | 바꾼 뒤 | 위치 |
| --- | --- | --- |
| 1·3·4단계 | `MemberProfileSnapshotService`(`@Service`) | `J/application` |
| 2단계 | `RegionNameQueryRepository`(interface)와 `JdbcRegionNameQueryRepository`(구현) | `J/application`, `J/infrastructure/persistence` |

- `MemberProfileSnapshotService.findSnapshot(long memberId)`는 지금 `findSnapshot`과 같은 시그니처와 결과다. 변환 코드(약 120줄)는 그대로 옮긴다.
- `RegionNameQueryRepository`는 `Map<String, String> findFullNames(List<String> codes)` 하나다. 코드가 없으면 빈 결과다. SQL은 그대로다.
- 서비스로 부르는 이유: 이 모듈의 `*Assembler`(`AssessmentAssembler` 등)는 생성자도 없는 패키지 전용 변환 클래스인데, 이 클래스는 다른 모듈의 서비스와 조회 계약을 직접 불러 흐름을 짠다.
- 의존 방향: 서비스는 `application`에서 member 모듈의 `application`을 부른다. 조회 구현은 member를 모른다. `ProfileSnapshot`은 `infrastructure.client`에 있지만 `application`은 이미 그 타입을 쓴다(ADR 0001).
- `infrastructure/profile` 패키지는 비어서 없앤다.
- 쓰는 곳은 `NoticeAssessmentService`, `NoticeJudgmentService`다. 필드 타입과 이름(`profileReader` → `profileSnapshots`)만 바꾼다. 테스트 6개가 mock하거나 만들고, `infrastructure/profile`의 DB 통합 테스트 `MemberProfileSnapshotReaderTest`는 `application`의 `MemberProfileSnapshotServiceTest`로 옮긴다. 단언은 그대로다.
- 티켓 문구("Reader에 interface를 만들고 `*QueryRepository`로 바꾼다")와 달라진다. 조사해 보니 그 문구가 전제한 DB 조회 객체가 아니어서다. 결과 문서에 적는다.
- 하지 않는 것: `JudgmentTargetReader`는 S15P31A303-434에서 통합하므로 건드리지 않는다. `NoticeAnswerRepository`, `AssessmentRecordRepository`, `MyTrackWriter`는 저장용이라 대상이 아니다. `QuestionLinks`는 패키지 전용 조립 interface라 조회 계약이 아니다.

### 4. presentation 하위 패키지

- `J/presentation/dto/`(새 패키지): `AnswerSaveRequest`, `MyTrackRequest`를 옮긴다. `@Schema` 등 필드 애너테이션은 그대로다(요청 DTO에는 허용).
- `J/presentation/api/`(새 패키지): `AdditionalQuestionApi`, `AssessmentApi`, `NoticeAssessmentApi`, `AssessmentExamples`, `NoticeAssessmentExamples`를 옮긴다. 주석의 `{@link …Controller}`는 `{@code …Controller}`로 바꾼다(링크를 유지하려면 `api`가 Controller를 import해야 한다).
- Controller 3개는 이미 `implements …Api` 모양이라 Swagger를 뽑을 일이 없다. import만 바뀐다.
- 요청→서비스 변환은 바꾸지 않는다. `AnswerSaveRequest`는 Controller가 서비스의 중첩 record `AdditionalQuestionService.AnswerInput`으로 옮겨 담고 있고(이름이 `*Request`로 끝나지 않아 P4 대상이 아니다), `MyTrackRequest`는 `trackId` 값만 넘긴다.
- presentation 루트에 남는 것: Controller 3개와 `JudgmentExceptionHandler`.

### 5. 적용 모듈 목록 제거

`T/architecture/PackagePlacementRulesTest.java`의 규칙 9개는 `for (String module : APPLIED_MODULES)` 안에서 모듈마다 같은 규칙을 만든다. 이를 와일드카드 패키지(`com.oinkoink.domain.*.application..` 등)를 쓰는 규칙 하나로 바꾼다. 이미 있는 P1·P10과 같은 모양이다.

- `APPLIED_MODULES`, `module()`, `application()`, `presentation()`을 지운다.
- 규칙은 `@ArchTest static final ArchRule`로 둔다. 테스트 개수는 11건 그대로다.
- `allowEmptyShould(true)`를 뺀다. 지금은 모듈 목록에 아무것도 걸리지 않아도 통과하지만, 전체 모듈에 쓰는 규칙은 대상이 하나도 없으면 실패하는 편이 안전하다(규칙이 이름 변경 등으로 조용히 빈 검사가 되는 것을 막는다). 규칙마다 대상이 있음은 빌드에서 확인한다.
- 의미는 같다. 다만 "이 모듈의 `application` 안에서 이 모듈의 `dto.response`"라는 짝 짓기가 "어떤 모듈이든 `application` 안에서 같은 모듈의 `dto.response`"로 느슨해질 수 있어, `should`는 패턴 대신 같은 모듈 안인지 확인하는 조건을 둘지 구현하며 정한다. 필요하면 `ArchCondition`을 쓴다.
- 검증: 잘못 놓은 임시 클래스(예: `member/application/FooException`)를 넣어 규칙이 실패하는지 확인하고 지운다. 새 모듈이 생겨도 목록 갱신 없이 걸린다.

### 6. 규칙 문서

이 MR에서 규칙 문서 한 곳을 고친다. 승인이 필요하다.

- `backend/AGENTS.md` 55행:
  - 지금: "아직 옮기지 않은 모듈에서도 새 코드는 이 표를 따른다. 테스트는 적용 모듈 목록에 든 모듈만 검사하며, 목록은 S15P31A303-436이 끝나면 없앤다."
  - 바꾼 뒤: "모든 모듈이 이 표를 따르고, 테스트가 전체 모듈을 검사한다."
- `backend/README.md` 235행의 검사 설명은 목록을 언급하지 않아 그대로다.
- ADR 0014의 "모듈별 적용은 S15P31A303-436의 MR에서 순서대로 한다"는 결정 당시의 계획이라 고치지 않는다.

### 7. 동결 목록과 테스트

- 동결 목록(`backend/config/archunit/`)은 `judgment` 클래스 이름을 거의 담지 않는다. `-PrefreezeArchRules`로 다시 적어 변경이 없거나 이름 변경뿐인지 확인한다.
- 테스트: 예외 import를 쓰는 9개, `MemberProfileSnapshotReader`를 쓰는 6개(1개는 `application`으로 옮기며 이름 변경)의 import와 타입 이름만 바꾼다. 단언은 고치지 않는다.

### 8. 문서

- `J/README.md`: `NoticeAssessmentApi` 등의 위치(9행), `MemberProfileSnapshotReader`와 `infrastructure/profile`(16·56행), `@ResponseStatus` 문장(25행)을 고친다.
- `docs/result/backend/S15P31A303-436-judgment-package-rules.md`(새 파일): 결과 문서. 이 MR 뒤 티켓 전체의 완료 기준 확인표를 함께 적는다.

### 커밋 단위(예정)

1. `refactor`: 코드(예외 이동, `@ResponseStatus` 제거, 조회 interface 추가, `api`·`dto` 이동)
2. `test`: 적용 모듈 목록 제거와 규칙 구조 변경
3. `docs`: `backend/AGENTS.md`, `judgment` README
4. `docs`: 계획서와 결과 문서

## 검증 — 단계 → 확인 방법

- 전체 검사 → `./gradlew build` 성공. 테스트 애너테이션 수(768)와 파일 수(129)가 작업 전과 같다.
- 전체 모듈 규칙 → `PackagePlacementRulesTest` 11건 통과(목록 없이).
- 규칙이 비어 있지 않은지 → 위의 임시 클래스를 넣어 실패하는 것을 확인한 뒤 지운다.
- 동결 목록 → `DependencyRulesTest` 통과. `backend/config/archunit/` diff가 없거나 이름 변경뿐이다.
- 공개 API → `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 작업 전후로 저장하고 키를 정렬해 비교한다. 이름이 바뀌는 응답·요청이 없어 차이가 0건이어야 한다.
- application에서 `presentation`을 import하지 않는지, `@ResponseStatus`가 전체 main에 0건인지 검색한다.
- 옮긴 파일 → 옮기기 전 내용과 대조해 package·import·이름 말고 달라진 파일을 가려낸다.

## 하지 않을 것

- `JudgmentTargetReader`(S15P31A303-434), `getNoticeJudgment`·`TrackJudgmentAssembler` 제거(S15P31A303-432).
- 저장용 Repository, `QuestionLinks`, `infrastructure/client`의 외부 계약 DTO 정리.
- ADR 수정. 규칙 문서는 6절의 한 문장만 고친다.
- 응답·요청 필드, SQL, 프로필 변환 로직 변경.
- Jira 상태 변경. 사람이 머지한 뒤 완료 조건을 확인한다.

## 열린 질문

없음. 아래는 사용자와 정한 내용이다. 3번은 사용자가 따로 답하지 않아 제안대로 진행하며, 규칙 문서 수정(6절)은 커밋 확인 때 다시 보여 준다.

1. 프로필 스냅샷: 읽기 전용 조회(`RegionNameQueryRepository`)와 서비스(`MemberProfileSnapshotService`)로 나눈다. 이름은 `Assembler`가 아니라 `Service`다(3절의 이유).
2. `@ResponseStatus`: 제거하고 README에 HTTP 경로가 없다는 사실과 경로를 만들 때 처리기를 둬야 한다는 점을 적는다(2절의 A안). 핸들러 추가나 유지는 하지 않는다.
3. 적용 모듈 목록 제거와 `backend/AGENTS.md` 한 문장 수정, 규칙 구조 변경(5·6절).
