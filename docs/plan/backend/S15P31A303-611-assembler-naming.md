# S15P31A303-611 — Card 이름과 조립 클래스 역할 정리

## 티켓·완료 기준

- 티켓: [S15P31A303-611](https://ssafy.atlassian.net/browse/S15P31A303-611)
- 브랜치: `refactor/S15P31A303-611-assembler-naming` (`origin/develop` `9c261c31`에서 분기. 434 MR !347은 `8101c2cb`로 이미 들어가 있음)
- 완료 기준:
  - [ ] `ApplicationCardParts`의 이름과 역할을 정해 바꾼다
  - [ ] `MultipleApplicationNoticeAssembler`를 같은 기준으로 정리한다 → [S15P31A303-625](https://ssafy.atlassian.net/browse/S15P31A303-625)로 옮김(아래 "범위 조정")
  - [ ] `ApplicationRecordQueryRepository`를 받는 필드 `cards` 등 Card가 남은 변수 이름을 정리한다
  - [ ] `NoticeCardResponse`, `NoticeListResponse.Card` 이름을 바꾼다. 바뀌는 OpenAPI 스키마 이름을 결과 문서에 적는다
  - [ ] 전체 테스트 통과, JSON 응답 변화 없음

## 왜 필요한가

`housingapplication`·`notice`의 `application`·`infrastructure`에 화면 부품 이름 "Card"가 남아 있고, 다른 모듈 두 곳을 부르는 클래스가 `Parts`라는 이름이라 역할이 드러나지 않는다. 이름 기준은 다음과 같다.

- `presentation` 밖에는 화면 이름(Home, Card 등)을 쓰지 않는다(`function-naming.md` 7절).
- `Assembler`: 생성자 없는 static 변환. `@Component`를 붙이지 않는다.
- `Service`: 다른 모듈의 서비스·조회 계약을 불러 흐름을 짠다.

## 범위 조정

- **625로 옮김**: 중복신청 대조 결과 `Review`의 이름(`RestrictionMatch`로 결정)과 같은 묶음(`MultipleApplicationReviewService`·조회 계약·Jdbc 구현), `MultipleApplicationNoticeAssembler`의 DB 조회 분리. 메인 체크아웃의 S15P31A303-311 미커밋 변경이 이 파일들을 고치고 있어 311 머지 뒤로 미룬다(311 blocks 625로 연결).
- **625로 옮김(구현 중 추가)**: 중복신청 대조 규칙에 남은 변수 `card`·`cards`(`MultipleApplicationReviewService.pairMoveInClear`, domain의 `MoveInClearRule`·`ReserveReplacementRule`). 같은 대조 묶음이라 `RestrictionMatch` 이름과 함께 정한다. 625 본문에 추가했다.
- **추가(구현 중)**: `function-naming.md` 7절에 `*Assembler`(생성자 없는 static 변환)와 `*Service`의 구분도 적는다. 이 작업의 이름 기준이어서 규칙 문서에 남긴다.
- **626으로 옮김**: judgment·preparation·member의 `*QueryRepository` 필드 이름(29개). 이 작업에서 규칙을 문서에 적은 뒤 같은 규칙으로 맞춘다(611 blocks 626).
- **추가**: A14 응답 `NoticeSummaryResponse`를 `NoticeStatusResponse`로 바꾼다. B9의 새 이름과 짝을 맞추기 위해서다.
- **추가**: housingapplication·notice의 `*QueryRepository` 필드 이름을 `...QueryRepository`로 끝나게 바꾸고 규칙을 `function-naming.md`에 적는다.

## 정한 이름

### 1. `ApplicationCardParts` → 둘로 나눔

| 새 클래스 | 옮길 코드 | 의존성 | 쓰는 서비스 |
| --- | --- | --- | --- |
| `LinkedNoticeService` (`@Service`), 중첩 record `LinkedNotice`(지금 `CardNotice`) | `findNotice`: 기록에 연결된 공고의 현재 버전·일정. `LinkedNotice`의 `corrected()`·`flow()`·`decideFlow()` | notice `NoticeQueryRepository` | `ActiveApplicationService`, `MyApplicationService`, `HousingApplicationStatusService`, `StatusConfirmationService` |
| `RecordAssessmentService` (`@Service`) | `findAssessment`: 기록한 신청 구분의 판정 요약, 판정이 없으면 `NOT_EVALUATED` | judgment `NoticeAssessmentService` | `ActiveApplicationService`, `MyApplicationService` |

메서드 이름 `findNotice`·`findAssessment`는 그대로 둔다. 메서드 본문은 옮기기만 한다. 주입받는 필드 이름은 `linkedNoticeService`·`recordAssessmentService`로 한다.

### 2. 응답 이름 (OpenAPI 스키마 이름 변경)

| 지금 | 새 이름 | 담는 것 |
| --- | --- | --- |
| `NoticeSummaryResponse` (A14 `GET /api/notices/{noticeId}`) | `NoticeStatusResponse` | 부른 시각(`asOf`) 기준 공고의 현재 상황: 접수 상태·취소·정정·호수·원문 |
| `NoticeCardResponse` (B9 응답의 `notice` 칸) | `NoticeBasicsResponse` | 시점에 따라 변하지 않는 공고의 기본 정보: 제목·기관·지역·공고일 |

- 서비스 메서드: `NoticeDetailService.getSummary` → `getStatus`, `getNoticeCard` → `getNoticeBasics`.
- `NoticeDetailApi`·`NoticeDetailController`의 메서드 이름 `getSummary`는 바꾸지 않는다. springdoc이 메서드 이름으로 `operationId`를 만들기 때문에, 바꾸면 의도하지 않은 OpenAPI 차이가 생긴다.
- `ApiResponse<T>`로 감싼 스키마 이름(예: `ApiResponseNoticeSummaryResponse`)도 함께 바뀌는지 api-docs 비교에서 확인해 결과 문서에 적는다.

### 3. `NoticeListResponse.Card` → `NoticeListResponse.NoticeItem` (OpenAPI 비노출)

`NoticeListService.findCard`·`toCard`는 `findNoticeItem`·`toNoticeItem`으로, 변수 `card`·`cards`는 `item`·`items`로 바꾼다.

### 4. 변수·메서드 이름

| 대상 | 새 이름 |
| --- | --- |
| `RecordSummary card` (지역 변수·매개변수) | `summary` |
| `JdbcApplicationRecordQueryRepository.toCard`·`toRecordedCard` | `toSummary`·`toDetail` |
| `NoticePageAssembler`·`NoticeDetailService`의 `Card card` | `NoticeItem item` |

### 5. `*QueryRepository` 필드 이름 (housingapplication·notice)

규칙: 필드는 `QueryRepository`로 끝낸다. 앞말은 타입 이름에서 클래스 문맥상 자명한 말(모듈 이름 등)을 빼고 줄이되, 남은 말만으로 무엇을 읽는지 알 수 있어야 한다. `query`·`reader`처럼 대상이 없는 이름은 쓰지 않는다.

| 타입 | 지금 필드 | 새 필드 | 줄인 이유 |
| --- | --- | --- | --- |
| `ApplicationRecordQueryRepository` | `cards` | `recordQueryRepository` | housingapplication 안에서 "기록"이면 신청 기록이다 |
| `NoticeQueryRepository` | `notices`·`noticeQuery`·`query` | `noticeQueryRepository` | 더 줄일 말이 없다 |
| `NoticeTrackQueryRepository` | `noticeTrackQuery` | `trackQueryRepository` | 신청 구분은 공고에만 있다 |
| `NoticeListQueryRepository` | `reader` | `noticeListQueryRepository` | `list`만 남기면 무엇의 목록인지 사라진다 |
| `NoticeComplexQueryRepository` | `complexQuery` | `complexQueryRepository` | |
| `NoticeEvidenceQueryRepository` | `evidenceQuery` | `evidenceQueryRepository` | |
| `ActiveApplicationNoticeQueryRepository` | `applications` | `activeNoticeQueryRepository` | 진행 중 신청이 있는 공고를 읽는다 |
| `ApplicationNoticeSearchQueryRepository` | `reader` | `noticeSearchQueryRepository` | |
| `NoticeRecordCountQueryRepository` | `records` | `recordCountQueryRepository` | |
| `DocumentSubmissionQueryRepository` | `submissions` | `submissionQueryRepository` | |
| `ConfirmationPreferenceQueryRepository` | `preferences` | `preferenceQueryRepository` | |

`MultipleApplicationNoticeAssembler`·`MultipleApplicationReviewService`의 `query`는 625에서 바꾼다(311과의 충돌을 피하기 위해).

## 할 일 — 파일 단위

main (`backend/src/main/java/com/oinkoink/domain/` 아래)

- `housingapplication/application/ApplicationCardParts.java`: 삭제. `LinkedNoticeService.java`·`RecordAssessmentService.java` 새로 만든다
- `housingapplication/application/ActiveApplicationService.java`·`MyApplicationService.java`·`HousingApplicationStatusService.java`·`StatusConfirmationService.java`: 주입 대상, 필드·변수 이름
- `housingapplication/application/MultipleApplicationNoticeService.java`·`NoticeMultipleApplicationService.java`: 필드 이름만(Assembler 주입은 625)
- `housingapplication/application/ApplicationNoticeSearchService.java`·`HousingApplicationRecordService.java`·`HousingApplicationFormService.java`: 필드 이름, `NoticeBasicsResponse`·`getNoticeBasics`
- `housingapplication/application/dto/response/HousingApplicationFormResponse.java`: `NoticeBasicsResponse`
- `housingapplication/infrastructure/JdbcApplicationRecordQueryRepository.java`: `toSummary`·`toDetail`
- `notice/application/dto/response/NoticeCardResponse.java` → `NoticeBasicsResponse.java`, `NoticeSummaryResponse.java` → `NoticeStatusResponse.java`
- `notice/application/dto/response/NoticeListResponse.java`: `Card` → `NoticeItem`
- `notice/application/NoticeDetailService.java`·`NoticeListService.java`·`NoticePageAssembler.java`: 메서드·변수·필드 이름
- `notice/application/DepositConversionService.java`·`JeonseEstimateService.java`·`NoticeComplexService.java`·`NoticeEvidenceService.java`·`NoticeFileService.java`·`NoticeScheduleService.java`·`NoticeSelectionService.java`: 필드 이름
- `notice/presentation/api/NoticeDetailApi.java`·`notice/presentation/NoticeDetailController.java`: 반환 타입 `NoticeStatusResponse`, 서비스 호출 `getStatus`(메서드 이름 `getSummary`는 유지)

test

- 생성자 인자·타입 이름·메서드 이름을 쓰는 테스트(`ActiveApplicationServiceTest`, `MyApplicationServiceTest`, `StatusConfirmationIntegrationTest`, `MultipleApplicationNoticeIntegrationTest`, `HousingApplicationFormRulesTest`, `HousingApplicationFormControllerTest`, `NoticeListServiceTest`, `NoticeDetailServiceTest` 등). 컴파일에 필요한 줄만 바꾸고 단언은 고치지 않는다

문서

- `docs/conventions/backend/function-naming.md` 7절: `*QueryRepository` 필드 이름 규칙 한 줄 추가
- `backend/src/main/java/com/oinkoink/domain/README.md`, `notice/README.md`, `docs/api/notice-analysis-api.md` 4840행: 바뀐 클래스·메서드 이름
- ADR과 지난 계획서·결과 문서는 당시 기록이므로 고치지 않는다
- 결과 문서 `docs/result/backend/S15P31A303-611-assembler-naming.md`

## 검증 — 단계 → 확인 방법

- 작업 전 `./gradlew bootTestRun`(8080)으로 띄워 `/v3/api-docs`를 스크래치 폴더에 저장 → 키 정렬 JSON
- 구현 후 같은 방법으로 저장 → 바꾼 스키마 이름(`NoticeCardResponse`→`NoticeBasicsResponse`, `NoticeSummaryResponse`→`NoticeStatusResponse`, 감싼 이름과 `$ref` 포함)만 되돌려 치환한 뒤 비교해 차이 0건
- `./gradlew build`(Docker 필요) 성공, Checkstyle 0건
- `PackagePlacementRulesTest`·`DependencyRulesTest` 통과
- Controller·통합 테스트가 단언 수정 없이 통과 → `git diff`에서 테스트 변경이 생성자·타입·메서드 이름·import 줄뿐인지 확인
- `grep`: housingapplication·notice `presentation` 밖 main 코드의 `Card`가 0건, `*QueryRepository` 필드가 625 대상 두 곳을 빼고 모두 `QueryRepository`로 끝남

## 하지 않을 것

- JSON 필드 이름·URL·`operationId` 변경
- 중복신청 대조 이름, `MultipleApplicationNoticeAssembler` 정리(625)
- judgment·preparation·member 필드 이름(626)
- `NoticeListResponse`(내부 자료인데 `Response`로 끝남) 이름
- `presentation`의 Controller·`*Api`·`*Examples` 이름
- Javadoc의 화면 설명("A11 카드" 등). 바꾼 식별자를 가리키는 문장만 고친다

## 겹치는 작업과 순서

- 610(신청 기록 애그리거트 모델링): 시작 전이다. 같은 서비스 파일을 고치지만 이 작업은 이름과 주입 대상만 바꾸므로 610이 뒤에 오면 rebase로 맞출 수 있다.
- 311: 이 작업은 311이 고치는 파일(Assembler, 대조 서비스·조회 계약·Jdbc 구현, 응답, Api)을 건드리지 않는다.

## 열린 질문

없음. 이름은 논의에서 모두 정했다.
