# S15P31A303-625 — 중복신청 대조 결과 이름과 안내 조립 클래스 정리

## 1. 머리말

- 티켓: [S15P31A303-625](https://ssafy.atlassian.net/browse/S15P31A303-625)
- 브랜치: `refactor/S15P31A303-625-restriction-match-naming` (`origin/develop` `b5fec559`에서 분리)
- 계획서: [docs/plan/backend/S15P31A303-625-restriction-match-naming.md](../../plan/backend/S15P31A303-625-restriction-match-naming.md)
- 한 줄 요약: 중복신청 대조 결과 `Review`를 `RestrictionMatch`로, 대조 서비스·조회 계약·Jdbc 구현을 `RestrictionMatch…`로, 조회 계약의 `Context`를 `MatchRecord`로 바꿨다. `MultipleApplicationNoticeAssembler`는 상품 이름 조회를 대조 서비스로 넘기고 생성자 없는 static 변환만 남겼다. 규칙과 다른 `*QueryRepository` 필드 6곳과 대조 규칙의 `card`·`cards`를 정리했다. OpenAPI·JSON은 그대로다.

## 2. 구조

### 이름 변경

| 지금 이름 | 바뀐 이름 | 하는 일 |
| --- | --- | --- |
| `MultipleApplicationReviewService` | `RestrictionMatchService` | 기록(또는 신규 공고)에 중복 조항을 대조해 결과 목록을 만든다. 결과의 상품 이름도 읽는다(새 메서드 `findProductNames`) |
| `MultipleApplicationReviewService.Review` | `RestrictionMatchService.RestrictionMatch` | 대조 결과 한 건: 기록 하나에 제한 조항 하나가 걸려 붙는 안내 |
| `MultipleApplicationReviewQueryRepository` | `RestrictionMatchQueryRepository` | 대조에 필요한 본인 기록·대상 공고·조항·상품 이름을 읽는 계약 |
| `…QueryRepository.Context` | `RestrictionMatchQueryRepository.MatchRecord` | 대조에 넣는 기록 한 건과 그 조항·절차·짝짓기 사실 |
| `JdbcMultipleApplicationReviewQueryRepository` | `JdbcRestrictionMatchQueryRepository` | 위 계약의 JDBC 구현 |

### 클래스 배치

```text
housingapplication/application/
├── RestrictionMatchService              (이동·이름 변경, findProductNames 추가)
├── RestrictionMatchQueryRepository      (이동·이름 변경, Context → MatchRecord)
├── MultipleApplicationNoticeAssembler   (@Component·필드·생성자 제거 → static 변환)
├── MultipleApplicationNoticeService     (Assembler 주입 제거)
└── NoticeMultipleApplicationService     (Assembler 주입 제거)
housingapplication/infrastructure/
└── JdbcRestrictionMatchQueryRepository  (이동·이름 변경)
housingapplication/domain/
├── MoveInClearRule                      (card·cards → reserve·records)
└── ReserveReplacementRule               (card → reserve)
notification/application/
├── DeadlineCandidateService             (필드 이름 3개)
└── DeadlineSnapshotService              (필드 이름 1개)
```

### 필드·변수 이름

| 위치 | 지금 | 바뀐 이름 |
| --- | --- | --- |
| `RestrictionMatchService` 조회 계약 필드 | `query` | `matchQueryRepository` |
| `MultipleApplicationNoticeAssembler` 조회 계약 필드 | `query` | 없어짐 |
| 두 호출 서비스의 대조 서비스 필드 | `reviews` | `matchService` |
| 두 호출 서비스의 Assembler 필드 | `assembler` | 없어짐 |
| `DeadlineCandidateService` | `applications`·`submissions`·`notices` | `recordQueryRepository`·`submissionQueryRepository`·`noticeQueryRepository` |
| `DeadlineSnapshotService` | `applications` | `targetQueryRepository` |
| `RestrictionMatchService.pairMoveInClear`, `MoveInClearRule.pair` | `cards` | `records` |
| `MoveInClearRule.guide`·`toPairing`, `ReserveReplacementRule`의 반복 변수·`counterpartFor`·`isPair`·`toPairing` | `card` | `reserve` |

## 3. 코드

### 상품 이름 조회를 대조 서비스로

`MultipleApplicationNoticeAssembler.toResponse`는 결과의 상품 키를 모아 `query.findProductNames`로 DB를 읽었다. 이 조회를 `RestrictionMatchService.findProductNames(List<RestrictionMatch>)`로 옮겼다. 호출 서비스는 대조 결과와 상품 이름을 받아 `MultipleApplicationNoticeAssembler.toResponse(matches, productNames)`에 넘긴다.

- 이름을 결과 record에 담지 않고 따로 넘긴 이유: "비교 범위 이름이 하나라도 없으면 비움" 규칙(`findSameTypeNames`)이 Assembler에 남아 mock 없이 값으로 테스트된다. 결과 record는 표시용 이름을 갖지 않는다.
- `NoticeMultipleApplicationService`는 이미 신청한 공고면 안내를 고치면서 일부를 뺀다(`reviewForAppliedNotice`). 상품 이름은 뺀 뒤의 목록으로 읽어, 전에 Assembler가 받던 목록과 같은 키를 읽는다.
- `MultipleApplicationNoticeService`는 두 공개 메서드가 같은 순서(대조 → 이름 → 조립)를 밟아 private `matchRecords`로 묶었다.

### Assembler

`@Component`·필드·public 생성자를 없애고 private 생성자와 `public static toResponse`만 두었다. 기존 `HouseComplexAssembler`처럼 `final` 클래스다. 정렬 기준 `DISPLAY_ORDER`와 `toItem`·`findSameTypeNames`는 그대로다.

### 대조 서비스 안의 이름

결과 이름에 맞춰 private 메서드와 변수를 바꿨다: `review(…)` → `matchRestrictions(…)`, `toReviews`·`toNoticeReviews`·`toSameNoticeReviews` → `toMatches`·`toNoticeMatches`·`toSameNoticeMatches`, `contexts` → `records`, `context` → `matchRecord`. 공개 메서드 `findForRecords`·`findForNotice`는 새 서비스 이름과 함께 읽혀 그대로 두었다. domain 규칙의 메서드(`MultipleApplicationRule.review`·`reviewForAppliedNotice`)는 바꾸지 않았다.

### 주석의 화면 이름

이름을 바꾼 변수를 설명하는 주석의 "카드"를 "기록"으로 고쳤다(`RestrictionMatchService`·`MoveInClearRule`·`ReserveReplacementRule`·`MultipleApplicationNoticeAssembler`). 화면 단위 서비스인 `MultipleApplicationNoticeService`의 클래스 주석("신청 기록 카드의 중복신청 안내")은 화면을 설명하는 문장이라 두었다.

### 테스트

컴파일에 필요한 곳만 고쳤다. 테스트 안의 mock 변수 이름(`reviews`·`cards` 등)은 계획대로 두었다.

- 이동: `MultipleApplicationReviewServiceTest` → `RestrictionMatchServiceTest`, `JdbcMultipleApplicationReviewQueryRepositoryTest` → `JdbcRestrictionMatchQueryRepositoryTest`, `MultipleApplicationReviewIntegrationTest` → `RestrictionMatchIntegrationTest`
- `MultipleApplicationNoticeAssemblerTest`: 인스턴스 대신 `MultipleApplicationNoticeAssembler.toResponse(…, Map.of())`. 전에는 mock 조회 계약이 빈 Map을 돌려줬으므로 같은 입력이다.
- `MultipleApplicationNoticeServiceTest`·`NoticeMultipleApplicationServiceTest`: 조회 계약 mock을 없애고, `query.findProductNames(Set.of(…))` stub을 대조 서비스 mock의 `findProductNames(anyList())` stub으로 바꿨다. 돌려주는 이름은 같다.
- 통합 테스트 2개: 호출 서비스 생성자에서 Assembler 인자를 뺐다.

### 문서

- `backend/src/main/java/com/oinkoink/domain/README.md`: 중복신청 대조 구성의 클래스 이름과 Assembler 설명
- `docs/api/S15P31A303-188-duplicate-application-contract.md`: 구현 클래스 이름과 반환 타입 `List<RestrictionMatch>`
- 지난 계획서·결과 문서(311·312·376·377·380 등)는 당시 기록이라 고치지 않았다.

### 가독성 검토

- 선언: 결과 타입 `RestrictionMatch`와 서비스·조회 계약이 같은 앞말을 써서 찾기 쉽다. `MatchRecord`는 안에 `record()`를 가져 `matchRecord.record()`처럼 읽히며, 기록 한 건과 그 기록 사실의 관계가 드러난다.
- 생성: 호출 서비스 생성자에서 Assembler 인자가 빠져 테스트·통합 테스트의 조립이 짧아졌다.
- 사용: 호출 서비스에서 "대조 → 이름 읽기 → 조립"이 한 줄씩 보인다. 대신 호출 서비스가 `findProductNames`를 잊으면 이름이 비는데, 두 호출처뿐이고 각각 한 곳에서만 조립한다.
- 남은 한계: 줄 길이 때문에 `pairSameNoticeDates`의 생성식을 다시 줄바꿈했다. 생성식 자체(위치 인자 나열)는 이 범위에서 바꾸지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew bootTestRun`(8080) 후 `curl /v3/api-docs` (작업 전) | 200, 174,633바이트 저장 |
| `./gradlew build` 1회차 | 실패: Checkstyle 줄 길이 5건, `MultipleApplicationNoticeAssemblerTest` 컴파일 오류 1건(static 호출 누락) → 수정 |
| `./gradlew build` 2회차 | 실패: 테스트 1,590개 통과, Checkstyle 4건(줄 길이 3건·import 순서 1건) → 수정 |
| `./gradlew build` 3회차 | `BUILD SUCCESSFUL in 7m 23s`. 테스트 1,590개 중 실패·오류·건너뜀 0, Checkstyle main·test 0건, ArchUnit `DependencyRulesTest` 5개·`PackagePlacementRulesTest` 11개 통과 |
| `./gradlew bootTestRun --args='--server.port=8081 --management.server.port=8091'` 후 `curl /v3/api-docs` (작업 후) | 200, 174,633바이트. 바이트 비교는 `JsonNode` 스키마 속성 순서 한 곳에서 달랐다 |
| 두 문서의 객체 키를 정렬해(`node`) `diff` | 차이 없음. 스키마 이름 변경 없음 |
| 8080(작업 전 서버) `/v3/api-docs` 재조회와 처음 저장본 바이트 비교 | 같음 |
| `git grep`: `backend/src/main`의 `*QueryRepository` 타입 필드·생성자 매개변수 중 `QueryRepository`로 끝나지 않는 것 | 0건(144곳 모두 규칙대로). 같은 식을 `origin/develop`에 돌리면 6개 필드(+생성자 매개변수)가 잡힌다 |
| `git grep -w card cards`: 대조 규칙 3개 파일 | 0건 |
| `git diff`의 테스트 단언 줄(`assertThat`·`verify` 등) | 4줄이 바뀌었으나 타입·생성자 이름만 바뀌었다(`new MultipleApplicationReviewService(…)` → `new RestrictionMatchService(…)` 3줄, `Review::restrictionId` → `RestrictionMatch::restrictionId` 1줄과 그 줄의 줄바꿈). 기댓값은 그대로다 |

- 생략·실행 불가 항목과 이유: 없음. 작업 후 서버를 8081로 띄운 이유는 작업 전 서버 프로세스(PID 62356)가 8080·8090을 계속 잡고 있었고, 그 프로세스를 끄는 명령이 권한 확인에서 막혔기 때문이다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop` `2743e9c1` 위로 rebase했다. 그 사이 들어온 558(푸시 알림)이 `DeadlineCandidateService`의 필드 바로 위에 상수 `ROUNDS`를 더해 필드 선언에서 충돌이 났다. 상수는 두고 필드 이름만 이 작업의 것으로 맞췄다. 558이 더한 코드는 바뀐 필드를 쓰지 않는다.

| rebase 뒤 확인 | 결과 |
| --- | --- |
| `./gradlew build` | `BUILD SUCCESSFUL in 8m`. 테스트 1,604개 중 실패·오류·건너뜀 0, Checkstyle main·test 0건, ArchUnit 16개 통과 |
| `git grep`: `*QueryRepository` 필드·생성자 매개변수 중 `QueryRepository`로 끝나지 않는 것 | 0건 |
| `git grep`: `MultipleApplicationReview`·`new MultipleApplicationNoticeAssembler` | 0건 |
| OpenAPI 비교 | rebase 전에만 했다. rebase로 들어온 변경은 이 작업의 파일과 겹치는 곳이 위 필드 선언뿐이라 다시 하지 않았다 |

## 5. 남은 것·위험

- 미충족 완료 기준: 없음
- 남은 작업·위험:
  - 범위 밖으로 둔 화면 이름 변수: `housingapplication/application/NextTaskService`의 `RecordSummary card`, `notification/application/DeadlineCandidateService`의 `card`(신청 기록 한 건). 티켓의 `card`·`cards` 항목은 대조 규칙만 대상이라 바꾸지 않았다.
  - 작업 중 띄운 `bootTestRun` 서버 두 개(PID 62356: 8080·8090, PID 25896: 8081·8091)가 아직 떠 있다. 종료 명령이 권한 확인에서 막혔다.
- 전달 상태: 로컬 커밋 완료, 미push·MR 없음. push·MR은 별도 승인이 필요하다.
