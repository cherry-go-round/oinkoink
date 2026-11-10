# S15P31A303-611 — Card 이름과 조립 클래스 역할 정리

## 1. 머리말

- 티켓: [S15P31A303-611](https://ssafy.atlassian.net/browse/S15P31A303-611)
- 브랜치: `refactor/S15P31A303-611-assembler-naming` (`origin/develop` `9c261c31`에서 분리)
- 계획서: [docs/plan/backend/S15P31A303-611-assembler-naming.md](../../plan/backend/S15P31A303-611-assembler-naming.md)
- 한 줄 요약: housingapplication·notice의 `presentation` 밖 코드에서 화면 이름 Card를 없앴다. 다른 모듈 두 곳을 부르던 `ApplicationCardParts`는 하는 일별로 `LinkedNoticeService`·`RecordAssessmentService`로 나눴다. 공고 응답 두 개는 `NoticeStatusResponse`·`NoticeBasicsResponse`로 바꿔 서로의 차이(시각에 따라 바뀌는 현재 상황과 바뀌지 않는 기본 정보)가 이름에서 보이게 했다. 두 모듈의 `*QueryRepository` 필드는 모두 `...QueryRepository`로 끝나게 바꿨다. JSON 응답은 그대로이고, OpenAPI는 의도한 스키마 이름 3개만 바뀌었다.

## 2. 구조

### 이름 기준

이 작업의 판단 기준이다. 아래 두 줄은 `docs/conventions/backend/function-naming.md` 7절에 새로 적었다.

| 접미사 | 뜻 | 빈 등록 |
| --- | --- | --- |
| `*Assembler` | 입력을 모두 매개변수로 받아 다른 모양으로 바꾸는 static 변환. DB나 다른 서비스를 부르지 않는다 | 하지 않는다. 생성자를 막는다 |
| `*Service` | 조회 계약이나 다른 모듈의 서비스를 주입받아 흐름을 짠다 | `@Service` |

- `presentation` 밖에는 화면 이름(Home, Card 등)을 쓰지 않는다. 이 규칙은 원래 있었다.
- `*QueryRepository` 타입의 필드는 `QueryRepository`로 끝낸다. 앞말은 클래스 안에서 자명한 말을 빼고 줄이되, 남은 말만으로 무엇을 읽는지 알 수 있게 한다. 이 규칙도 새로 적었다.

### 클래스 배치

```text
housingapplication/application/
├── ApplicationCardParts               (삭제)
├── LinkedNoticeService                (새 파일. 중첩 record LinkedNotice ← CardNotice)
├── RecordAssessmentService            (새 파일)
└── Active·My·HousingApplicationStatus·StatusConfirmation 서비스   (주입 대상 변경)

notice/application/dto/response/
├── NoticeCardResponse    → NoticeBasicsResponse
├── NoticeSummaryResponse → NoticeStatusResponse
└── NoticeListResponse.Card → NoticeListResponse.NoticeItem
```

`ApplicationCardParts`가 하던 일은 다음과 같이 나뉘었다.

| 새 클래스 | 하는 일 | 의존성 | 쓰는 서비스 |
| --- | --- | --- | --- |
| `LinkedNoticeService` | 신청 기록에 **연결된** 공고의 현재 버전과 일정을 읽는다. 공고 정정 여부와 신청 흐름은 결과 `LinkedNotice`가 계산한다. 직접 입력 기록은 공고가 없으므로 결과가 비어 있다 | notice `NoticeQueryRepository` | 진행 중 기록(`ActiveApplicationService`), 내 신청(`MyApplicationService`), 상태 변경(`HousingApplicationStatusService`), 상태 확인(`StatusConfirmationService`) |
| `RecordAssessmentService` | 기록에 적힌 신청 구분 하나의 판정 요약을 읽는다. 판정이 없으면 `NOT_EVALUATED`로 채운다. judgment의 `NoticeAssessmentService`가 공고 단위라면 이 서비스는 기록 단위다 | judgment `NoticeAssessmentService` | 진행 중 기록, 내 신청 |

나눈 결과 상태 변경·상태 확인 서비스는 판정 모듈에 묶이지 않는다.

### 공고 응답 두 개

| 이름 | API | 담는 것 | 시각 |
| --- | --- | --- | --- |
| `NoticeStatusResponse` (← `NoticeSummaryResponse`) | A14 `GET /api/notices/{noticeId}` | 접수 상태·취소·정정·호수·원문 링크 등 공고의 **현재 상황** | `asOf` 기준으로 바뀐다 |
| `NoticeBasicsResponse` (← `NoticeCardResponse`) | B9 응답의 `notice` 칸 | 제목·기관·지역·공고일 등 공고를 알아보는 **기본 정보** | 바뀌지 않는다 |

서비스 메서드는 `NoticeDetailService.getStatus`·`getNoticeBasics`로 바꿨다. `NoticeDetailApi`·`NoticeDetailController`의 메서드 이름 `getSummary`는 그대로 두었다. springdoc이 메서드 이름으로 `operationId`를 만들기 때문이다.

### 필드 이름

housingapplication·notice main 코드의 `*QueryRepository` 필드 34개 중 32개를 바꿨다. 남은 2개는 625에서 바꾼다(5절).

| 타입 | 이전 | 이후 |
| --- | --- | --- |
| `ApplicationRecordQueryRepository` | `cards` | `recordQueryRepository` |
| `NoticeQueryRepository` | `notices`·`noticeQuery`·`query` | `noticeQueryRepository` |
| `NoticeTrackQueryRepository` | `noticeTrackQuery` | `trackQueryRepository` |
| `NoticeListQueryRepository` | `reader` | `noticeListQueryRepository` |
| `ApplicationNoticeSearchQueryRepository` | `reader` | `noticeSearchQueryRepository` |
| `NoticeRecordCountQueryRepository` | `records` | `recordCountQueryRepository` |
| `ActiveApplicationNoticeQueryRepository` | `applications` | `activeNoticeQueryRepository` |
| `DocumentSubmissionQueryRepository` | `submissions` | `submissionQueryRepository` |
| `ConfirmationPreferenceQueryRepository` | `preferences` | `preferenceQueryRepository` |
| `NoticeComplexQueryRepository` | `complexQuery` | `complexQueryRepository` |
| `NoticeEvidenceQueryRepository` | `evidenceQuery` | `evidenceQueryRepository` |

### 그 밖의 이름

| 위치 | 이전 | 이후 |
| --- | --- | --- |
| housingapplication 서비스 4개 | `RecordSummary card` | `summary` |
| `JdbcApplicationRecordQueryRepository` | `toCard`·`toRecordedCard` | `toSummary`·`toDetail`(반환 타입 `RecordSummary`·`RecordDetail`에 맞춤) |
| `NoticeListService` | `findCard`·`toCard`, `cards` | `findNoticeItem`·`toNoticeItem`, `items` |
| `NoticePageAssembler`·`NoticeDetailService` | `Card card` | `NoticeItem item` |

### 파일 수

| 종류 | 수 |
| --- | --- |
| main 코드 수정(이름 변경 2개 포함) | 26 |
| main 새 파일 / 삭제 | 2 / 1 |
| test 수정 | 9 |
| 문서 수정(모듈 README 2, API 명세 1, 네이밍 규칙 1) | 4 |

## 3. 코드

- **메서드 본문은 옮기기만 했다.** `LinkedNoticeService.findNotice`와 `RecordAssessmentService.findAssessment`는 `ApplicationCardParts`의 본문을 그대로 옮기고, 매개변수 이름만 `card`에서 `summary`로 바꿨다. 동작 변화가 없다는 것은 기존 단위·통합 테스트가 단언 수정 없이 통과하는 것으로 확인했다.
- **기계적 이름 변경은 스크립트로 했다.** 파일마다 단어 경계 치환으로 바꾸고, 바뀐 줄을 모두 diff로 읽어 다른 식별자가 같이 바뀌지 않았는지 확인했다. `query`·`records`처럼 흔한 말도 대상 파일 안에서는 모두 필드였다.
- **Javadoc은 바뀐 식별자를 가리키는 문장만 고쳤다.** 각 응답 Javadoc에는 짝이 되는 응답을 `{@link}`로 걸어, 어떤 경우에 어느 쪽을 쓰는지 적었다. 화면 설명("A11 카드" 등)은 남은 곳이 있지만 이 작업의 범위가 아니다.
- **줄 길이.** 이름이 길어져 Checkstyle 120자를 넘은 생성자 시그니처·호출 30여 곳을 줄바꿈했다. 줄바꿈은 기존 4칸 들여쓰기를 따랐다.

가독성 검토 결과:
- 호출부의 `linkedNoticeService.findNotice(summary)`, `recordAssessmentService.findAssessment(memberId, summary)`는 "기록 요약으로 연결된 공고를 찾는다", "기록의 판정을 찾는다"로 읽힌다. 이전의 `parts.findNotice(card)`보다 무엇을 어디서 가져오는지가 드러난다.
- 남은 한계: `recordQueryRepository`·`noticeListQueryRepository` 등은 이전보다 길어서 한 줄에 들어가지 않는 생성자가 늘었다. 이름이 길어진 대가로 줄바꿈이 늘었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew bootTestRun` 후 `GET /v3/api-docs` (작업 전, `9c261c31`) | 저장. 스키마 209개 |
| `./gradlew build` (Docker 29.9.2) | BUILD SUCCESSFUL. 테스트 1342개, 실패·오류·건너뜀 0. Checkstyle main·test 위반 0 |
| `PackagePlacementRulesTest`·`DependencyRulesTest` (위 build 안에서 실행) | 11개·5개 모두 통과 |
| `./gradlew bootTestRun` 후 `GET /v3/api-docs` (작업 후)를 키 정렬해 비교 | 스키마 209 → 209. 바뀐 스키마 이름 3개: `NoticeSummaryResponse`→`NoticeStatusResponse`, `ApiResponseNoticeSummaryResponse`→`ApiResponseNoticeStatusResponse`, `NoticeCardResponse`→`NoticeBasicsResponse`. 그대로 비교한 차이 8곳. 이 3개 이름 변경을 작업 전 문서에 적용한 뒤 비교한 차이 **0곳**(경로·`operationId`·필드·예시 동일) |
| `git diff -- backend/src/test` 검토 | 바뀐 줄은 생성자 인자·타입 이름·서비스 메서드 이름·import뿐이다. 단언 줄(`assertThat`·`jsonPath` 등)은 그대로다 |
| `git grep`: housingapplication·notice main의 `presentation` 밖 Java에서 `Card` 타입·메서드 이름 | 0건 |
| `git grep`: 같은 범위의 `card`·`cards` 변수 | 625로 넘긴 대조 규칙 3개 파일에만 남음(5절) |
| `git grep`: 같은 범위의 `*QueryRepository` 필드 중 `Repository`로 끝나지 않는 것 | 2건(`MultipleApplicationNoticeAssembler`·`MultipleApplicationReviewService`의 `query`, 625 범위) |

- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: 반영했다. 위 검증 뒤 `origin/develop`이 앞서 나가서(311·412·533·578 등 머지) 커밋 두 개를 `origin/develop` `c384e573` 위로 rebase했다. 충돌은 없었다. 겹친 파일은 문서 두 개(`backend/src/main/java/com/oinkoink/domain/README.md`, `docs/api/notice-analysis-api.md`)였고 자동으로 합쳐졌다. `backend/`가 달라졌으므로 아래를 다시 실행했다.

| rebase 뒤 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` | BUILD SUCCESSFUL. 테스트 1364개(develop에서 22개 늘어남), 실패·오류·건너뜀 0. Checkstyle 통과 |
| `PackagePlacementRulesTest`·`DependencyRulesTest` | 11개·5개 모두 통과 |
| `git grep`: 이전 이름(`ApplicationCardParts`·`NoticeCardResponse`·`NoticeSummaryResponse`·`getNoticeCard`·`NoticeListResponse.Card`·`findCard`)이 develop에서 새로 들어온 코드에 쓰였는지 | 0건 |
| `git grep`: housingapplication·notice의 `*QueryRepository` 필드 중 `Repository`로 끝나지 않는 것 | 625 범위 2건 그대로. develop에서 새로 들어온 위반 없음 |

- rebase 뒤 api-docs 비교는 다시 하지 않았다. 새 기준선이 되는 develop 쪽 api-docs를 따로 띄워 받아야 하는데, 이번 rebase로 이 작업의 Java 변경은 달라지지 않았기 때문이다. MR 파이프라인에서 다시 확인된다.

## 5. 남은 것·위험

- 미충족 완료 기준: `MultipleApplicationNoticeAssembler` 정리는 [S15P31A303-625](https://ssafy.atlassian.net/browse/S15P31A303-625)로 옮겼다(계획서 "범위 조정"). 나머지 기준은 충족했다.
- 후속 티켓:
  - **[S15P31A303-625](https://ssafy.atlassian.net/browse/S15P31A303-625)** 중복신청 대조 이름 정리. 할 일:
    - 대조 결과 `Review`를 `RestrictionMatch`로 바꾸고, 서비스·조회 계약 이름을 정한다.
    - `MultipleApplicationNoticeAssembler`에서 DB 조회를 떼어 낸다.
    - `query` 필드 2개를 바꾼다.
    - 대조 규칙의 `card`·`cards` 변수(`MultipleApplicationReviewService.pairMoveInClear`, `MoveInClearRule`, `ReserveReplacementRule`)를 정리한다. 이 항목은 작업 중 찾아서 티켓 본문에 추가했다.
    - 막고 있던 311은 develop에 머지되었다.
  - **[S15P31A303-626](https://ssafy.atlassian.net/browse/S15P31A303-626)** judgment·preparation·member의 `*QueryRepository` 필드 29개에 같은 규칙을 적용한다. 이 작업이 머지되어야 시작할 수 있다(611 blocks 626).
- 위험:
  - 610(신청 기록 애그리거트 모델링)이 같은 서비스 파일을 고친다. 610은 아직 시작 전이므로, 이 작업이 먼저 들어가면 610이 새 이름 위에서 시작하게 된다.
  - 이름이 바뀐 응답 클래스를 FE가 OpenAPI 생성 코드로 쓰고 있다면, 생성되는 타입 이름이 바뀐다. JSON 모양은 그대로다.
- 전달 상태: `refactor`·`docs` 커밋 2개를 만들고 `origin/develop` 위로 rebase했다. rebase 뒤 검증을 덧붙인 이 문서는 세 번째 `docs` 커밋으로 넣는다. push·MR은 승인을 받은 뒤 하고, 머지는 사람이 한다.
