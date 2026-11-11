# S15P31A303-625 — 중복신청 대조 결과 이름과 안내 조립 클래스 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-625](https://ssafy.atlassian.net/browse/S15P31A303-625)
- 브랜치: `refactor/S15P31A303-625-restriction-match-naming`
- 완료 기준:
  - [ ] 대조 결과 record `Review`를 `RestrictionMatch`로 바꾼다
  - [ ] 대조 서비스·조회 계약(+ `Jdbc` 구현)·조회 계약의 `Context` 이름을 `RestrictionMatch`에 맞춰 정한다
  - [ ] `MultipleApplicationNoticeAssembler`의 상품 이름 조회를 대조 서비스로 옮기고, Assembler는 생성자 없는 static 변환만 남긴다. 두 호출 서비스는 Assembler를 주입받지 않는다
  - [ ] 이 파일들의 `*QueryRepository` 필드 `query` 2곳을 `...QueryRepository`로 바꾼다
  - [ ] notification의 `*QueryRepository` 필드 4곳을 같은 규칙에 맞춘다
  - [ ] 대조 규칙에 남은 화면 이름 `card`·`cards`를 정리한다
  - [ ] 전체 테스트 통과, OpenAPI·JSON 변화 없음

## 왜 필요한가

대조 결과 한 건("기록 X에 제한 조항 Y가 걸려 이 안내가 붙는다")의 이름이 `Review`라 무엇인지 드러나지 않는다. `MultipleApplicationNoticeAssembler`는 이름은 Assembler인데 빈으로 등록되어 조회 계약을 주입받고 상품 이름을 DB에서 읽는다. function-naming.md 7절의 `*Assembler`(DB를 부르지 않는 static 변환)와 `*QueryRepository` 필드 규칙에 맞지 않는 곳이 이 묶음과 notification에 남아 있다.

## 현황 — 2026-11-11 `origin/develop`(`b5fec559`) 기준

### 클래스별 실제 역할

| 클래스 | 하는 일 |
| --- | --- |
| `MultipleApplicationReviewService` (`@Service`) | 본인 기록(또는 신규 공고)과 현재 공개 차수의 중복 조항을 읽어 domain 규칙(`MultipleApplicationRule`·`ReserveReplacementRule`·`MoveInClearRule`·`SameNoticeDateRule`)으로 대조하고, 걸린 조항마다 결과 한 건(`Review`)을 만든다. 공개 메서드는 `findForRecords`(B15·B1 기록 대조)·`findForNotice`(B14 신규 공고 대조) 두 개 |
| `MultipleApplicationReviewQueryRepository` | 대조에 필요한 본인 기록·대상 공고·조항·상품 이름을 읽는 계약. 결과 모양은 `Context`(기록 한 건 + 조항·절차·짝짓기 사실)와 `SourceRestriction`(조항 ID + 규칙) |
| `JdbcMultipleApplicationReviewQueryRepository` | 위 계약의 JDBC 구현 |
| `MultipleApplicationReviewQueryRepository.Context` | 대조에 넣는 기록 한 건: 기록 ID·원문 버전·조항 차수·기록 사실(`Record`)·절차·조항 목록·짝짓기 사실. 신규 공고도 같은 모양(기록 ID 0)으로 읽는다 |
| `MultipleApplicationNoticeAssembler` (`@Component`) | 대조 결과를 표시 순서로 정렬해 건수와 함께 `MultipleApplicationNoticeResponse`로 바꾼다 |
| `MultipleApplicationNoticeService` | 진행 중 기록을 정해 대조 서비스를 부르고 Assembler로 응답을 만든다(B15 전체, B1 기록별 한 건) |
| `NoticeMultipleApplicationService` | 공고 존재와 진행 중 기록을 확인해 신규 공고 대조를 부르고, 이미 신청한 공고면 안내를 고친 뒤 Assembler로 응답을 만든다(B14) |

### `MultipleApplicationNoticeAssembler`의 메서드

| 메서드 | DB | 내용 |
| --- | --- | --- |
| `toResponse(List<Review>)` | **읽음** | 결과의 상품 키를 모아 `query.findProductNames`로 이름을 읽고, 정렬·변환·건수를 만든다 |
| `toItem(Review, Map)` (private static) | 안 읽음 | 결과 한 건 → 응답 항목 |
| `findSameTypeNames(List, Map)` (private static) | 안 읽음 | 비교 범위 상품 키 → 표시 이름. 하나라도 없으면 빈 목록 |
| `DISPLAY_ORDER` (static) | 안 읽음 | 지금 신청 불가 먼저, 최근 기록 먼저, 같은 기록에서 `MOVE_IN_CLEAR`는 뒤 |

두 호출 서비스는 모두 `assembler.toResponse(...)` 하나만 쓴다. `MultipleApplicationNoticeService.findNotices`는 그 응답의 `items()`를 기록별로 첫 건만 고른다. 둘 다 상품 이름을 따로 쓰지 않는다.

### 규칙과 다른 `*QueryRepository` 필드(6곳)

| 클래스 | 타입 | 지금 필드 |
| --- | --- | --- |
| `MultipleApplicationReviewService` | `MultipleApplicationReviewQueryRepository` | `query` |
| `MultipleApplicationNoticeAssembler` | `MultipleApplicationReviewQueryRepository` | `query` |
| `DeadlineCandidateService` | `ApplicationRecordQueryRepository` | `applications` |
| `DeadlineCandidateService` | `DocumentSubmissionQueryRepository` | `submissions` |
| `DeadlineCandidateService` | `NoticeQueryRepository` | `notices` |
| `DeadlineSnapshotService` | `DeadlineTargetQueryRepository` | `applications` |

### 대조 규칙의 `card`·`cards`

| 위치 | 지금 이름 | 실제로 담는 것 |
| --- | --- | --- |
| `MultipleApplicationReviewService.pairMoveInClear(cards, signals)` | `cards` | 요청한 진행 중 기록의 `Context` |
| `MoveInClearRule.pair(cards, signals)` | `cards` | 요청한 진행 중 기록 후보(예비 상태만 씀) |
| `MoveInClearRule.guide(card, signals)`·`toPairing(card, signal)` | `card` | 안내를 받을 예비 기록 후보 하나 |
| `ReserveReplacementRule.pair`의 반복 변수, `counterpartFor(card, …)`·`isPair(card, other)`·`toPairing(card, counterpart, …)` | `card` | 안내를 받을 예비 기록 후보 하나 |

## 이름 결정 — 후보에서 골라 주세요

`Review` → `RestrictionMatch`는 611에서 결정했다. 나머지는 후보를 역할과 함께 둔다. **굵게**가 추천이다.

### 1. 대조 서비스·조회 계약·Jdbc 구현

역할: 기록(또는 신규 공고)에 중복 조항을 대조해 `RestrictionMatch` 목록을 만든다 / 그 대조에 필요한 것을 읽는다.

| 안 | 서비스 | 조회 계약 | Jdbc 구현 | 생각 |
| --- | --- | --- | --- | --- |
| **A** | **`RestrictionMatchService`** | **`RestrictionMatchQueryRepository`** | **`JdbcRestrictionMatchQueryRepository`** | 결과 이름과 바로 이어진다. 짧다. 다만 `MultipleApplication…` 묶음(`MultipleApplicationRule`·`MultipleApplicationNoticeService`)과 앞말이 달라진다 |
| B | `MultipleApplicationMatchService` | `MultipleApplicationMatchQueryRepository` | `JdbcMultipleApplicationMatchQueryRepository` | 중복신청 묶음 앞말을 유지한다. 길고, "Match"만으로 무엇이 맞는지(조항)가 덜 드러난다 |
| C | `RestrictionMatchingService` | `RestrictionMatchingQueryRepository` | `JdbcRestrictionMatchingQueryRepository` | 동작(대조함)을 강조한다. 결과 타입과 한 글자 다르게 갈려 찾기가 덜 편하다 |

### 2. 조회 계약의 `Context`

역할: 대조에 넣는 기록 한 건과 그 기록 공고의 조항·절차·짝짓기 사실. 신규 공고도 같은 모양으로 읽는다.

| 후보 | 생각 |
| --- | --- |
| **`MatchRecord`** | "대조에 넣는 기록"이 바로 읽힌다. 신규 공고도 기록 모양(ID 0)이라 어긋나지 않는다. 안에 `record()`(`MultipleApplicationRule.Record`)가 있어 `matchRecord.record()`처럼 읽힌다 |
| `RecordRestrictions` | 기록과 그 조항 묶음이라는 구성이 드러난다. 절차·짝짓기 사실도 들어 있어 이름보다 넓다 |
| `MatchInput` | 대조 입력임은 분명하지만 무엇(기록)인지가 사라진다 |

### 3. 상품 이름 조회를 옮기는 방식

| 안 | 모양 | 생각 |
| --- | --- | --- |
| **A** | 대조 서비스에 `findProductNames(List<RestrictionMatch>)`를 두고, 호출 서비스가 그 결과를 `MultipleApplicationNoticeAssembler.toResponse(matches, productNames)`에 넘긴다 | 변경이 가장 작다. "이름이 하나라도 없으면 비움" 규칙이 Assembler에 남아 mock 없이 값으로 테스트된다. 호출 서비스 단위 테스트는 stub 대상만 `query.findProductNames` → `matchService.findProductNames`로 바뀌고 단언은 그대로다 |
| B | 대조 서비스가 이름까지 채워 `RestrictionMatch`에 `sameTypeNames`를 담는다. Assembler는 `toResponse(matches)` | 호출이 한 번이다. 대신 결과 record가 표시용 이름을 갖고, 이름 규칙 테스트(`sameTypeNamesKeepOrder…`)를 대조 서비스 테스트로 옮겨야 한다. `findForRecords`·`findForNotice` 각각과 B14의 안내 고치기에서 이름을 이어 붙여야 한다 |

### 4. 필드·변수 이름

| 위치 | 지금 | 후보(추천 먼저) |
| --- | --- | --- |
| 대조 서비스의 조회 계약 필드 | `query` | 1안 A면 **`matchQueryRepository`** / `restrictionMatchQueryRepository`. B면 `matchQueryRepository` |
| Assembler의 `query` | `query` | 필드가 없어진다 |
| 두 호출 서비스의 대조 서비스 필드 | `reviews` | **`matchService`** / `restrictionMatchService` |
| 두 호출 서비스의 `assembler` | `assembler` | 필드가 없어진다(static 호출) |
| `DeadlineCandidateService` `applications` | `ApplicationRecordQueryRepository` | **`recordQueryRepository`**(626과 같음) |
| `DeadlineCandidateService` `submissions` | `DocumentSubmissionQueryRepository` | **`submissionQueryRepository`** / `documentSubmissionQueryRepository` |
| `DeadlineCandidateService` `notices` | `NoticeQueryRepository` | **`noticeQueryRepository`** |
| `DeadlineSnapshotService` `applications` | `DeadlineTargetQueryRepository` | **`targetQueryRepository`**(클래스 이름에 Deadline이 있어 자명) / `deadlineTargetQueryRepository` |
| `pairMoveInClear(cards, …)`, `MoveInClearRule.pair(cards, …)` | `cards` | **`records`**(요청한 기록이라는 사실 그대로) / `reserves` |
| `MoveInClearRule.guide`·`toPairing`, `ReserveReplacementRule`의 `card` | `card` | **`reserve`**(예비 기록 후보 하나. `ReserveReplacementRule`은 이미 목록을 `reserves`라 부른다) / `candidate` |

대조 서비스 안의 private 메서드와 지역 변수도 결과 이름에 맞춘다: `review(…)` → `matchRestrictions(…)`, `toReviews`·`toNoticeReviews`·`toSameNoticeReviews` → `toMatches`·`toNoticeMatches`·`toSameNoticeMatches`, `contexts` → `records`, `found` → `matches`. 공개 메서드 `findForRecords`·`findForNotice`는 새 서비스 이름과 함께 읽혀 그대로 둔다.

## 할 일 — 파일 단위

main(`backend/src/main/java/com/oinkoink/domain/`):

- `housingapplication/application/MultipleApplicationReviewService.java` → 고른 서비스 이름으로 옮김: `Review` → `RestrictionMatch`, 필드 `query` 이름, `pairMoveInClear(cards, …)` 매개변수, private 메서드·변수 이름, `findProductNames(List<RestrictionMatch>)` 추가(3안 A)
- `housingapplication/application/MultipleApplicationReviewQueryRepository.java` → 고른 계약 이름으로 옮김, `Context` 이름
- `housingapplication/infrastructure/JdbcMultipleApplicationReviewQueryRepository.java` → 고른 구현 이름으로 옮김, `Context`·`toContext` 이름
- `housingapplication/application/MultipleApplicationNoticeAssembler.java`: `@Component`·필드·생성자 제거, private 생성자, `public static toResponse(List<RestrictionMatch>, Map<String, String>)`
- `housingapplication/application/MultipleApplicationNoticeService.java`·`NoticeMultipleApplicationService.java`: Assembler 주입 제거, 대조 서비스 필드 이름, 상품 이름을 대조 서비스에서 받아 static 호출
- `housingapplication/domain/MoveInClearRule.java`·`ReserveReplacementRule.java`: `card`·`cards` 이름과 그 이름을 설명하는 주석의 "카드" → "기록"
- `notification/application/DeadlineCandidateService.java`·`DeadlineSnapshotService.java`: 필드·생성자 매개변수 이름
- `README.md`(domain): 중복신청 대조 구성의 클래스 이름

test(`backend/src/test/java/com/oinkoink/domain/`): 이름이 바뀐 타입·생성자에 맞춰 컴파일되도록만 고친다. 단언은 바꾸지 않는다.

- `housingapplication/application/MultipleApplicationReviewServiceTest.java` → 새 서비스 이름의 테스트로 옮김
- `housingapplication/infrastructure/JdbcMultipleApplicationReviewQueryRepositoryTest.java`·`MultipleApplicationReviewIntegrationTest.java` → 새 이름으로 옮김(통합 테스트 이름은 서비스 이름에 맞춤)
- `MultipleApplicationNoticeAssemblerTest.java`: 인스턴스 대신 static 호출
- `MultipleApplicationNoticeServiceTest.java`·`NoticeMultipleApplicationServiceTest.java`: 생성자 인자, `query.findProductNames` stub → 대조 서비스 `findProductNames` stub
- `MultipleApplicationNoticeIntegrationTest.java`·`NoticeMultipleApplicationIntegrationTest.java`·`NextTaskIntegrationTest.java`(참조가 있으면): 생성자 인자
- `MoveInClearRuleTest`·`ReserveReplacementRuleTest`·`DeadlineCandidateServiceTest` 등: 컴파일 영향이 있을 때만

docs:

- `docs/api/S15P31A303-188-duplicate-application-contract.md`: 구현 클래스 이름과 `List<Review>` 표기
- 지난 계획서·결과 문서(311·312·376·377·380 등)는 당시 기록이므로 고치지 않는다

## 검증 — 단계 → 확인 방법

- 작업 전 기준 → 구현 전에 `./gradlew bootTestRun`(8080)으로 `/v3/api-docs`를 저장한다
- 빌드 → `./gradlew build` 성공(Docker 필요): 전체 테스트·Checkstyle 0건·ArchUnit 통과
- 테스트 단언 → `git diff`에서 `assertThat`·`assertThatThrownBy`·`verify` 줄이 바뀌지 않았는지 확인
- OpenAPI → 작업 후 `/v3/api-docs`를 다시 저장해 비교. 응답 클래스 이름은 바꾸지 않으므로(`MultipleApplicationNoticeResponse` 유지) 차이가 없어야 한다
- 필드 규칙 → `backend/src/main`에서 `*QueryRepository` 타입 필드·생성자 매개변수 중 `QueryRepository`로 끝나지 않는 것이 0건인지 `git grep`으로 확인
- 화면 이름 → 대조 규칙 3개 파일에 `card`·`cards` 식별자가 0건인지 `git grep`으로 확인
- Assembler → `MultipleApplicationNoticeAssembler`에 `@Component`·인스턴스 필드·public 생성자가 없는지 확인

## 하지 않을 것

- 응답 DTO(`MultipleApplicationNoticeResponse`)·JSON 필드·OpenAPI 스키마 이름 변경
- domain 규칙의 메서드·타입 이름(`MultipleApplicationRule.review`·`reviewForAppliedNotice`, `ReserveReplacementRule.Candidate`·`Pairing` 등) 변경. `reviewForAppliedNotice`를 부르는 `NoticeMultipleApplicationService`의 private 메서드 이름도 domain 이름을 따라 둔다
- 테스트 안의 mock 변수 이름(`cards`·`query` 등) 정리. 컴파일에 필요한 곳만 고친다
- 대조·정렬·이름 규칙 동작 변경
- 지난 계획서·결과 문서 수정

## 열린 질문

1. 서비스·조회 계약·Jdbc 구현 이름: A(`RestrictionMatch…`) / B(`MultipleApplicationMatch…`) / C(`RestrictionMatching…`)
2. `Context` 이름: `MatchRecord` / `RecordRestrictions` / `MatchInput`
3. 상품 이름 조회를 옮기는 방식: A(서비스 메서드 + Assembler 인자) / B(결과에 이름 포함)
4. 4절 필드·변수 이름: 추천대로 갈지, 바꿀 것이 있는지(특히 `targetQueryRepository`, `records`·`reserve`)

**결정(2026-11-11)**: 네 질문 모두 추천안(굵게 표시한 이름, 1안 A, `MatchRecord`, 3안 A)으로 진행한다.
