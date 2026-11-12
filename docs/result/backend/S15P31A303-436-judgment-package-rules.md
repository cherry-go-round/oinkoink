# S15P31A303-436 — judgment 모듈에 패키지 배치·명칭 규칙 적용과 적용 모듈 목록 제거 (MR 5/5)

## 1. 머리말

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436)
- 브랜치: `refactor/S15P31A303-436-judgment-package-rules` (`origin/develop` 6e496a29에서 분리, 커밋 뒤 afdc2113 위로 rebase)
- 계획서: [docs/plan/backend/S15P31A303-436-judgment-package-rules.md](../../plan/backend/S15P31A303-436-judgment-package-rules.md)
- 한 줄 요약: `judgment` 모듈의 예외·요청 DTO·`*Api`를 하위 패키지로 옮기고, `@ResponseStatus`를 없애고, 프로필 스냅샷을 서비스와 읽기 전용 조회로 나눴다. 검사의 적용 모듈 목록을 없애 다섯 모듈 전체에 규칙을 적용한다. OpenAPI 문서와 JSON 응답은 그대로다.

## 2. 구조

`judgment` 모듈의 바뀐 배치다. 괄호 안에 옮기거나 새로 만든 것을 적었다.

```text
judgment/
├── presentation/
│   ├── Controller 3개, JudgmentExceptionHandler
│   ├── api/   AdditionalQuestionApi, AssessmentApi, NoticeAssessmentApi,
│   │          AssessmentExamples, NoticeAssessmentExamples          (presentation 루트에서 옮김)
│   └── dto/   AnswerSaveRequest, MyTrackRequest                    (presentation 루트에서 옮김)
├── application/
│   ├── 서비스, 조립 클래스, ClosedApplicationQueryRepository
│   ├── MemberProfileSnapshotService                                (infrastructure의 Reader에서 옮김)
│   ├── RegionNameQueryRepository                                   (새 interface)
│   ├── dto/response/   (변경 없음)
│   └── exception/      예외 10개                                   (application 루트에서 옮김)
├── domain/             (변경 없음)
└── infrastructure/
    ├── persistence/    JdbcRegionNameQueryRepository               (새 구현)
    └── profile/        (패키지를 없앰)
```

| 종류 | 수 |
| --- | --- |
| 옮기거나 이름을 바꾼 파일(main 18, test 1) | 19 |
| 새 파일(`RegionNameQueryRepository`, `JdbcRegionNameQueryRepository`, `package-info.java` 3) | 5 |
| import·타입 이름만 바뀐 main 파일(`judgment` 9, `housingapplication` 2) | 11 |
| 고친 테스트 파일(`judgment` 9, `housingapplication` 1, 검사 1) | 11 |
| 문서(`backend/AGENTS.md`, `judgment` README) | 2 |

## 3. 코드

### 예외와 요청 DTO, 계약

- 예외 10개를 `application/exception`으로 옮겼다. 본문은 그대로다. 쓰는 곳은 `judgment` main 20개, `housingapplication` main 2개, 테스트 9개이고 import만 바뀌었다.
- `AnswerSaveRequest`, `MyTrackRequest`를 `presentation/dto`로, `*Api` 3개와 `*Examples` 2개를 `presentation/api`로 옮겼다. 주석의 `{@link …Controller}`는 `{@code …Controller}`로 바꿨다.
- 요청→서비스 변환은 바꾸지 않았다. `AnswerSaveRequest`는 Controller가 서비스의 중첩 record `AdditionalQuestionService.AnswerInput`으로 옮겨 담고(이름이 `*Request`로 끝나지 않아 P4 대상이 아니다), `MyTrackRequest`는 `trackId` 값만 넘긴다.

### `@ResponseStatus` 제거

`NoticeVersionNotFoundException`의 `@ResponseStatus(NOT_FOUND)`와 import를 지웠다.

- 이 예외를 던지는 곳은 `NoticeJudgmentService.getNoticeJudgment` 한 곳이다. 이 메서드는 HTTP 경로가 없고 운영 코드에서 부르는 곳도 없다(테스트만 부른다). 그래서 HTTP 응답은 달라지지 않는다.
- `JudgmentExceptionHandler`에는 이 예외의 처리기가 없다. 앞으로 이 예외를 HTTP로 내보내는 경로를 만들면 처리기를 둬야 한다. `judgment` README의 "기존 계약의 호환성" 절에 이 내용을 적었다.
- S15P31A303-432가 `getNoticeJudgment`와 이 예외를 지울 예정이다. 432는 아직 시작 전이다.

### 프로필 스냅샷 조회를 나눔

`MemberProfileSnapshotReader`는 읽기만 하는 객체가 아니었다.

| 단계 | 하는 일 | 성격 |
| --- | --- | --- |
| 1 | member 모듈의 `MemberProfileQueryService.findCompletedProfile`로 저장 프로필을 받는다 | 다른 모듈의 서비스 호출 |
| 2 | 지역 코드를 `housing.region.full_name`으로 바꾼다 | SQL 한 줄(유일한 DB 읽기) |
| 3 | `ClosedApplicationQueryRepository`로 종료 목록 기록을 받는다 | 계약 호출 |
| 4 | 답을 상태별로 나누고 판정 엔진 요청 모양(`ProfileSnapshot`)으로 바꾼다 | 순수 변환 |

2단계만 `RegionNameQueryRepository`(application interface)와 `JdbcRegionNameQueryRepository`(SQL, 코드가 없으면 빈 결과)로 떼고, 나머지는 `application`의 `MemberProfileSnapshotService`(`@Service`)로 옮겼다. 변환 코드는 그대로다.

- `Assembler`가 아니라 `Service`로 부른 이유: 이 모듈의 `*Assembler`는 생성자도 없는 패키지 전용 변환 클래스인데, 이 클래스는 다른 모듈의 서비스와 조회 계약을 직접 불러 흐름을 짠다.
- 호출하는 `NoticeAssessmentService`, `NoticeJudgmentService`는 `findSnapshot(memberId)`를 그대로 부른다. 필드 타입과 이름(`profileReader` → `profileSnapshots`)만 바뀌었다.
- `ProfileSnapshot`은 `infrastructure.client`에 있지만 `application`은 이미 그 타입을 쓴다(ADR 0001). 의존 방향은 달라지지 않았다.
- DB 통합 테스트 `MemberProfileSnapshotReaderTest`는 `application`의 `MemberProfileSnapshotServiceTest`(4건)로 옮겼다. 단언은 그대로다.

### 적용 모듈 목록 제거

`PackagePlacementRulesTest`는 규칙 9개를 `for (String module : APPLIED_MODULES)` 안에서 모듈마다 만들었다. 이를 와일드카드 패키지(`com.oinkoink.domain.*.application` 등)를 쓰는 `@ArchTest static final ArchRule` 하나씩으로 바꿨다. 이미 있던 P1·P10과 같은 모양이다.

- `APPLIED_MODULES`와 모듈 이름을 조립하던 보조 메서드를 지웠다. 테스트는 11건 그대로다.
- `allowEmptyShould(true)`를 뺐다. 대상이 하나도 없는 규칙은 이제 실패한다. 이름 변경 등으로 규칙이 조용히 빈 검사가 되는 것을 막는다.
- 규칙 이름이 메서드 이름(`applicationResponsesResideInDtoResponse`)에서 상수 이름(`APPLICATION_RESPONSES_RESIDE_IN_DTO_RESPONSE`)으로 바뀌었다.
- `backend/AGENTS.md` 55행을 고쳤다. "아직 옮기지 않은 모듈에서도 … 목록은 S15P31A303-436이 끝나면 없앤다." → "모든 모듈이 이 표를 따르고, 테스트가 전체 모듈을 검사한다."

### 계획과 달라진 점

- 프로필 스냅샷: 계획서 초안은 `MemberProfileSnapshotQueryRepository` interface와 `Jdbc…` 구현으로 나누자고 했다. 사용자 의견("Repository는 읽기만 하고, 그걸 쓰는 서비스가 member 서비스를 쓰는 게 맞다")에 따라 읽기 전용 조회와 서비스로 나눴다. 티켓 문구와 달라졌다.
- 이름: 서비스 이름을 `Assembler`로 하자는 제안이 있었으나 사용자 지적으로 `Service`로 했다.
- 변수 이름: 계획서에 있던 대로 서비스 두 곳의 필드 이름만 `profileSnapshots`로 바꿨다. 테스트의 `profileReader` 변수는 그대로 뒀다.
- 이 계획서의 다른 항목(예외·요청·`*Api` 이동, `@ResponseStatus` A안, 목록 제거)은 계획대로다.

### 가독성 검토

- 테스트 6개에 `profileReader`라는 변수 이름이 남아 타입(`MemberProfileSnapshotService`)과 어긋난다. 다른 MR과 같은 원칙(테스트 변수 이름은 바꾸지 않는다)으로 뒀다.
- `AssessmentAssembler`에 이번 변경과 무관한 쓰지 않는 import(`LinkAction`)가 있다. 건드리지 않았다.

## 4. 검증 결과

첫 행만 rebase 뒤(`origin/develop` afdc2113 위)에 실행했다. 나머지는 rebase 전 6e496a29 위의 작업 트리에서 실행했고 rebase 뒤에 다시 하지 않았다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| rebase 뒤 `./gradlew build` | 성공(2분 41초). 테스트 126개 묶음 1,205건 중 실패·오류·건너뜀 0건. Checkstyle `main`·`test` 위반 0건. `PackagePlacementRulesTest` 11건, `DependencyRulesTest` 5건, `OpenApiDocumentationTest` 3건이 여기에 들어 있다. 새로 머지된 S15P31A303-517의 `member` 코드도 목록 없는 규칙을 통과했다 |
| rebase 전 `./gradlew build` | 성공(2분 22초). 테스트 126개 묶음 1,201건 중 실패·오류·건너뜀 0건. Checkstyle `main`·`test` 위반 0건 |
| `PackagePlacementRulesTest`(목록 없이 다섯 모듈 전체) | 11건 통과. `judgment`를 넣고 돌렸을 때는 P3 10건, P6 2건, P7 5건, P8 391건, P9 1건으로 실패했다 |
| 임시 위반 클래스 10개(`member`·`notice`·`preparation`·`housingapplication`·`judgment`에 하나씩, 예외·응답·요청·Api·조회 계약·`@Operation`·`@ResponseStatus` 등)를 넣고 같은 테스트 실행 | 11개 규칙 중 10개가 실패했다. 문서 애너테이션을 presentation 밖에서 쓰지 않는 규칙(P1)은 이번에 시험하지 않았다. 목록과 무관한 규칙이고 MR 1/5에서 확인했다. 임시 파일은 모두 지웠다 |
| `DependencyRulesTest` | 5건 통과. 동결 목록을 `-PrefreezeArchRules`로 다시 적어도 변경이 없었다(`backend/config/archunit/` diff 없음) |
| `judgment` 테스트 22개 묶음 | 179건 통과. `MemberProfileSnapshotServiceTest` 4건 포함 |
| 테스트 애너테이션·파일 수를 작업 전후로 세어 비교 | 768개, 129개로 같다 |
| `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 작업 전후로 저장하고 키를 정렬해 비교 | 차이 0건. 경로 59개, 스키마 193개로 같다 |
| 옮기거나 이름을 바꾼 파일 19개를 옮기기 전 내용과 대조(package·import 줄을 빼고 이름 변경을 적용해 공백 무시 비교) | 17개는 같다. 2개는 의도한 변경이다: `NoticeVersionNotFoundException`(`@ResponseStatus` 제거), `MemberProfileSnapshotService`(지역 이름 SQL을 조회 객체 호출로 교체) |
| 전체 main에서 `@ResponseStatus` 검색 | 0건 |
| `judgment`의 application에서 `presentation` import 검색 | 0건 |
| 현행 문서에서 `MemberProfileSnapshotReader`·`infrastructure/profile` 검색 | 0건 |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: **반영했다.** 커밋 네 개를 만든 뒤 `git fetch`로 확인하니 develop이 afdc2113(S15P31A303-517 머지)으로 움직여 있었고, 그 위로 충돌 없이 rebase했다. 517이 바꾼 파일은 `member` 10개이고 이번 변경과 겹치지 않는다. `backend/` 내용이 달라져 빌드를 다시 실행했다(첫 행). `/v3/api-docs` 비교와 옮긴 파일 대조는 다시 하지 않았다. 517은 `member`의 프로필 편집 API를 더했으므로 문서 비교는 rebase 전 결과다.

## 5. 남은 것·위험

- 이 MR의 기준: 모두 충족했다.
- 티켓 전체의 완료 기준 확인표

| 기준 | 상태 | 근거 |
| --- | --- | --- |
| `backend/AGENTS.md` "패키지 배치" 표와 인터페이스 문구, `function-naming.md`의 명칭·화면 이름 규칙 반영 | 충족 | MR 1/5(!257). 이번 MR에서 `AGENTS.md`의 적용 모듈 문장을 현재형으로 고침 |
| 결정 근거와 버린 대안을 ADR로 기록 | 충족 | ADR 0014~0016(MR 1/5) |
| ArchUnit 배치·명칭·`@ResponseStatus` 규칙이 다섯 모듈 전체에 적용되어 통과 | 충족 | 이번 MR에서 목록 제거. 전체 11건 통과 |
| ArchUnit 동결 목록에 새 항목 없음 | 충족 | 79줄 그대로. MR 2/5·4/5는 이름 변경만 반영, 나머지 MR은 변경 없음 |
| 화면 이름 변경 | 충족 | `HomeNoticeCountResponse` → `NoticeStatusCountResponse`(MR 2/5, !271), `HomeApplicationsService`·`HomeApplicationsResponse` → `ActiveApplicationService`·`ActiveApplicationsResponse`(MR 4/5, !316). `HomeScheduleService`·`HomeScheduleResponse`는 S15P31A303-443 범위 |
| MR마다 전체 테스트 통과, OpenAPI·JSON 변화 없음 | 충족 | MR마다 빌드와 OpenAPI 비교를 했다. 스키마 이름이 바뀐 MR 2/5·4/5의 차이는 의도한 이름 변경뿐이었다 |
| MR 다섯 개 모두 머지 | **미충족** | 1/5(!257), 2/5(!271), 3/5(!273), 4/5(!316)는 머지됐다. 5/5는 이 MR이다 |

- 남은 작업·위험:
  - Jira 436 본문의 "MR 단위" 목록은 실제 순서(preparation → notice → member → housingapplication → judgment)와 다르다. 사람이 마지막 MR을 머지한 뒤 Jira 완료 조건을 확인하고 본문을 정리한다.
  - `*Query`·`*Reader` 이름을 막는 검사는 없다. 새로 그런 이름이 들어와도 테스트가 잡지 못한다. `judgment`에는 `JudgmentTargetReader`가 남아 있고 S15P31A303-434에서 통합한다.
  - `Card` 이름은 `housingapplication`의 `ApplicationCardParts`, `notice`의 `NoticeCardResponse`·`NoticeListResponse.Card`에 남아 있다. 후속으로 둔다.
  - ADR 0014의 "모듈별 적용은 S15P31A303-436의 MR에서 순서대로 한다"는 결정 당시의 계획이라 고치지 않았다.
- 전달 상태: 커밋 네 개를 만들고 rebase했다. push와 MR은 하지 않았고 승인이 필요하다. 머지는 사람이 한다.
