# S15P31A303-436 — notice 모듈에 패키지 배치·명칭 규칙 적용 (MR 2/5)

## 티켓·완료 기준

- 티켓: [S15P31A303-436](https://ssafy.atlassian.net/browse/S15P31A303-436), 현재 진행 중. 담당자는 비어 있다.
- 브랜치: `refactor/S15P31A303-436-notice-package-rules`. 열려 있는 MR(!264, !265)이 모두 머지된 뒤의 `origin/develop`에서 분리한다. 아래 건수와 파일 목록은 c50f771 기준이므로 시작할 때 다시 센다.
- 작업 크기: 큼. `notice` main 파일 86개 가운데 약 47개를 옮기거나 이름을 바꾸고, 나머지 대부분은 import가 바뀐다. 조회 계약을 쓰는 다른 모듈 main 13개 파일과 테스트 최대 44개도 함께 고친다.
- 이 계획서의 범위: 티켓의 MR 다섯 개 중 두 번째다. 규칙은 첫 MR([계획서](S15P31A303-436-package-rules.md), ADR 0014~0016)에서 정했고, 여기서는 `notice`에 적용한다. 규칙 문서는 조회 결과 타입의 위치 한 줄만 보탠다(열린 질문 절의 결정).
- 이 MR에서 채우는 완료 기준(티켓):
  - [ ] ArchUnit 배치·명칭 규칙의 적용 모듈에 `notice` 추가, 통과
  - [ ] ArchUnit 동결 목록에 새 항목 없음(이름·패키지 변경만 반영)
  - [ ] 화면 이름 변경: `HomeNoticeCountResponse`, 서비스의 `countHomeNotices`
  - [ ] 전체 테스트 통과, JSON 응답 변화 없음. OpenAPI는 응답 클래스 이름 변경에 따라 스키마 이름 두 개가 바뀜(의도한 변경). 그 밖의 차이는 없음
- 이 MR에서 채우지 않는 기준: `housingapplication`·`judgment`·`member` 적용, `HomeApplications*` 이름 변경, MR 다섯 개 머지.

## 왜 필요한가

`notice`는 규칙을 어기는 곳이 가장 많은 모듈이다. 적용 모듈에 `notice`를 넣고 `PackagePlacementRulesTest`를 돌리면 아래처럼 실패한다(c50f771 기준).

| 규칙 | 내용 | 위반 |
| --- | --- | --- |
| P2 | application의 `*Response`는 `application.dto.response`에 있다 | 17 |
| P3 | application의 `*Exception`은 `application.exception`에 있다 | 6 |
| P6 | presentation의 `*Request`는 `presentation.dto`에 있다 | 3 |
| P7 | `*Api`·`*Examples`는 `presentation.api`에 있다 | 8 |
| P8 | `presentation` 루트는 `io.swagger`를 참조하지 않는다 | 300(애너테이션 참조 수) |

검사가 이름으로 찾지 못하는 것도 있다. 조회 계약 세 개는 이름이 `*Query`이고, 조회 객체 두 개는 interface 없이 `infrastructure`에 `*Reader`로 있으며, 서비스 입력은 `NoticeSearchQuery`다. 이들은 이름을 바꾼 뒤에야 P4·P5가 검사한다.

## 할 일 — 파일 단위

경로의 `N`은 `backend/src/main/java/com/oinkoink/domain/notice`, `T`는 `backend/src/test/java/com/oinkoink`다.

### 1. 조회 계약 이름 변경과 interface 추가

| 지금 | 바꾼 뒤 | 위치 |
| --- | --- | --- |
| `NoticeQuery` | `NoticeQueryRepository` | `N/application` |
| `NoticeTrackQuery` | `NoticeTrackQueryRepository` | `N/application` |
| `NoticeEvidenceQuery` | `NoticeEvidenceQueryRepository` | `N/application` |
| `JdbcNoticeQuery` | `JdbcNoticeQueryRepository` | `N/infrastructure` |
| `JdbcNoticeTrackQuery` | `JdbcNoticeTrackQueryRepository` | `N/infrastructure` |
| `JdbcNoticeEvidenceQuery` | `JdbcNoticeEvidenceQueryRepository` | `N/infrastructure` |
| `NoticeListReader`(클래스) | `NoticeListQueryRepository`(interface) + `JdbcNoticeListQueryRepository`(구현) | `N/application` + `N/infrastructure` |
| `ApplicationNoticeSearchReader`(클래스) | `ApplicationNoticeSearchQueryRepository`(interface) + `JdbcApplicationNoticeSearchQueryRepository`(구현) | `N/application` + `N/infrastructure` |

- `NoticeListQueryRepository`의 메서드는 지금 `NoticeListReader`의 공개 메서드 네 개(`findNotices`, `findNotice`, `findRegions`, `findRegionCodes`) 그대로다. `ApplicationNoticeSearchQueryRepository`는 `findNotices` 하나다. 시그니처와 SQL은 바꾸지 않는다.
- `N/infrastructure/NoticeCandidate.java`: application의 interface가 `infrastructure` 타입을 반환할 수 없으므로 `N/application/NoticeCandidate.java`로 옮긴다. package 선언과 import만 바뀌고 필드와 Javadoc은 그대로다. (열린 질문 절의 결정)
- `ApplicationNoticeSearchReader`의 `SearchResult`, `Row`: 같은 이유로 `ApplicationNoticeSearchQueryRepository` 안으로 옮긴다.
- 이 변경으로 `NoticeListService`, `HomeScheduleService`, `ApplicationNoticeSearchService`가 `infrastructure`를 import하지 않게 된다. `NoticeBatchScheduler`의 `NoticeBatchClient` 참조는 조회 객체가 아니라서 그대로 둔다.
- 계약을 쓰는 다른 모듈 main 13개 파일은 타입 이름과 import만 바꾼다. 변수·필드 이름은 그대로 둔다.
  - `judgment/application` 9개: `AdditionalQuestionService`, `AssessmentAssembler`, `AssessmentConditionService`, `AssessmentRankingService`, `MyTrackService`, `NoticeAssessmentService`, `PointsAssembler`, `QuestionResolver`, `QuestionResolverFactory`
  - `housingapplication/application` 3개: `ApplicationCardParts`, `HousingApplicationFormService`, `NoticeMultipleApplicationService`
  - `preparation/application` 1개: `PreparationScheduleService`

### 2. application 하위 패키지

- `N/application/dto/response/` (새 패키지, `package-info.java` 포함): `*Response` 17개를 옮긴다. 이름은 아래 한 개만 바꾼다.
  - `HomeNoticeCountResponse` → `NoticeStatusCountResponse`. 접수 전·접수 중·마감 건수를 담는 응답이다. 목록 총건수를 담는 `NoticeCountResponse`와 구분한다.
  - `HomeScheduleResponse`는 위치만 옮긴다. 이름은 S15P31A303-443에서 다룬다.
- `NoticeFilterChoices`, `NoticeRegionOption`: !265가 `NoticeFilterChoices`와 필터 선택지 API를 지운다. 머지 뒤 `NoticeRegionOption`이 응답 본문에 실리지 않고 조회 결과로만 쓰이면 application 루트에 그대로 둔다. 응답 본문에 실리면 `N/application/dto/response/`로 옮긴다. 시작할 때 사용처를 확인해 정한다.
- `N/application/exception/` (새 패키지): 예외 6개를 옮긴다. `EvidenceSubjectNotFoundException`, `InvalidEvidenceSubjectException`, `InvalidNoticeFilterException`, `NoticeDetailNotFoundException`, `NoticeFileNotFoundException`, `RentConditionNotFoundException`.
- `N/application/dto/request/` (새 패키지): `NoticeSearchQuery` → `NoticeSearchServiceRequest`. 필드와 메서드는 그대로다.
- `N/application/NoticeListService.java`: `countHomeNotices` → `countNoticesByStatus`. 본문은 그대로다.
- application 루트에 남는 것: 서비스 9개, `NoticeBatchScheduler`, `NoticePageAssembler`, `EvidenceClauseFilter`, `FileUrlSigner`, 조회 계약 5개.

### 3. presentation 하위 패키지

- `N/presentation/api/` (새 패키지): `*Api` 4개와 `*Examples` 4개를 옮긴다. `*Examples`의 패키지 전용 상수는 같은 패키지의 `*Api`만 쓰므로 접근 제한자를 바꾸지 않는다.
- `N/presentation/api/HomeScheduleApi.java` (새 파일): `HomeScheduleController`의 매핑·`@Operation`·`@Parameter`·바인딩을 옮긴다. Controller는 `implements HomeScheduleApi`와 `@Override`만 남기고, `region`이 빈 목록일 때 예외를 던지는 본문은 그대로 둔다.
- `N/presentation/dto/` (새 패키지): `ApplicationNoticeSearchRequest`, `HomeNoticeCountRequest`, `NoticeSearchRequest`를 옮긴다.
  - `ApplicationNoticeSearchRequest`의 `keyword()`, `pageOrDefault()`, `sizeOrDefault()`는 패키지 전용이다. Controller와 패키지가 달라지므로 `public`으로 바꾼다.
  - `NoticeSearchRequest.toQuery()` → `toServiceRequest()`.
- presentation에서는 화면 이름을 쓸 수 있으므로 `HomeNoticeCountRequest`, `NoticeListApi.countHomeNotices`, `HomeScheduleController`의 이름은 그대로 둔다.
- presentation 루트에 남는 것: Controller 5개, 예외 핸들러 3개.

### 4. 검사와 동결 목록

- `T/architecture/PackagePlacementRulesTest.java`: `APPLIED_MODULES`에 `"notice"`를 추가한다. 규칙은 고치지 않는다.
- `backend/config/archunit/0be7c8c8-…`: 동결 목록 79줄이 `notice` 클래스 이름과 패키지를 글자로 담고 있다. `./gradlew test --tests "*DependencyRulesTest" -PrefreezeArchRules`로 다시 적는다. 줄 수가 79줄 그대로이고 diff가 이름·패키지 변경뿐인지 확인한다.

### 5. 테스트

- `T/domain/notice/` 28개와 `notice` 타입을 import하는 다른 테스트 16개 가운데 해당하는 파일: import와 타입 이름을 바꾼다. 단언은 고치지 않는다.
- 이름을 바꾸는 테스트: `NoticeListReaderTest` → `JdbcNoticeListQueryRepositoryTest`, `JdbcNoticeTrackQueryTest` → `JdbcNoticeTrackQueryRepositoryTest`.
- `NoticeListServiceTest`, `HomeScheduleServiceTest`는 `mock(NoticeListReader.class)`를 interface의 mock으로 바꾼다.

### 6. 문서

지금 상태를 설명하는 문서만 고친다. 과거 계획서·결과 문서는 기록이라 고치지 않는다.

- `N/README.md`: 클래스 이름과 경로 6곳.
- `backend/src/main/java/com/oinkoink/domain/judgment/README.md`: `NoticeTrackQuery` 등 3곳.
- `docs/conventions/backend/readability.md`: `NoticeCandidate`, `NoticeListReader` 링크 2곳.
- `backend/AGENTS.md`: "계층 안의 하위 패키지" 표의 `application/` 행에 조회 결과 타입을 보탠다(열린 질문 절의 결정).
- `docs/result/backend/S15P31A303-436-notice-package-rules.md` (새 파일): 결과 문서.

### 커밋 단위(예정)

1. `refactor`: 조회 계약 이름 변경과 interface 추가(1절, 동결 목록 포함)
2. `refactor`: application 하위 패키지 분리와 화면 이름 변경(2절, 동결 목록 포함)
3. `refactor`: presentation 하위 패키지와 HTTP 계약 분리(3절)
4. `test`: 검사의 적용 모듈에 notice 추가
5. `docs`: README와 가독성 문서의 이름·경로 갱신
6. `docs`: 계획서와 결과 문서

## 검증 — 단계 → 확인 방법

- 전체 검사 → `./gradlew build` 성공. 테스트 수가 작업 전과 같다(이름만 바뀌고 없어진 테스트가 없다).
- 규칙 적용 → `./gradlew test --tests "*PackagePlacementRulesTest"` 통과(`APPLIED_MODULES`가 `preparation`, `notice`일 때).
- 이름으로 못 잡는 것 → `N/application`, `N/infrastructure`에 `*Query` interface와 `*Reader` 클래스가 남지 않았는지, `N/application`이 `N/infrastructure`의 조회 객체를 import하지 않는지 검색으로 확인한다.
- 화면 이름 → `N`의 presentation 밖에서 `Home`을 검색해 `HomeScheduleService`, `HomeScheduleResponse`(S15P31A303-443 대상)만 남았는지 확인한다.
- 동결 목록 → `DependencyRulesTest` 통과. `backend/config/archunit/`의 diff가 79줄 그대로이고 이름·패키지 변경뿐이다.
- 공개 API → `./gradlew bootTestRun`으로 띄워 `/v3/api-docs`를 작업 전후로 저장하고 키를 정렬해 비교한다. 차이는 스키마 이름 `HomeNoticeCountResponse` → `NoticeStatusCountResponse`, `ApiResponseHomeNoticeCountResponse` → `ApiResponseNoticeStatusCountResponse`와 그 참조뿐이어야 한다. 경로·파라미터·필드는 같아야 한다.
- JSON 응답 → Controller 테스트 4개와 `OpenApiDocumentationTest`가 단언 수정 없이 통과한다.

## 하지 않을 것

- 규칙 문서와 ADR 수정. 열린 질문 절에 적은 `backend/AGENTS.md` 표 한 줄만 예외다.
- `HomeScheduleService`, `HomeScheduleResponse` 이름 변경과 `notice`의 모듈 순서 위반 해소: S15P31A303-443.
- `JudgmentTargetReader` 통합: S15P31A303-434.
- `housingapplication`의 `NoticeRecordCountQuery`, `ActiveApplicationNoticeQuery` 이름 변경: MR 3/5.
- SQL, 응답 필드, 서비스 로직 변경. 다른 모듈에서 변수·필드 이름 변경.
- `FileUrlSigner`, `NoticeBatchScheduler`, `NoticeBatchClient`, 저장용 Repository 정리.
- `*Query`·`*Reader` 이름을 막는 새 검사 규칙 추가.

## 열린 질문

없음. 아래는 사용자와 정한 내용이다.

- 순서: 열려 있는 MR이 모두 머지된 뒤에 시작한다. !264는 머지됐고 !265(S15P31A303-480, 필터 선택지 API 삭제)가 남아 있다. !265는 이 작업과 8개 파일에서 겹친다.
- 새 이름: `HomeNoticeCountResponse` → `NoticeStatusCountResponse`, 서비스의 `countHomeNotices` → `countNoticesByStatus`. OpenAPI 스키마 이름 두 개도 함께 바뀐다(의도한 변경).
- `NoticeCandidate`의 위치: application 루트의 별도 파일(`N/application/NoticeCandidate.java`)로 옮긴다.
  - `NoticeCandidate`는 목록 조회 SQL이 공고 한 건마다 돌려주는 행이다. API 응답이 아니고, `NoticeListService`가 이 행을 걸러 내고 정렬해 카드 응답으로 만든다. 조회 계약(interface)을 application에 만들면 그 반환 타입도 application에 있어야 한다.
  - 외부 자료: Spring Data JPA 참조 문서의 예제는 조회 결과 타입(projection)을 Repository와 따로 선언한 타입으로 보여 준다. Microsoft의 CQRS 안내와 eShopOnContainers는 조회 interface(`IOrderQueries.cs`)와 결과 타입(`OrderViewModel.cs`)을 application 계층의 같은 폴더에 다른 파일로 둔다(파일 이름으로 확인했고 내용은 열어 보지 않았다). Effective Java 항목 24는 중첩 클래스가 바깥 클래스를 돕는 용도로만 있어야 하고, 다른 맥락에서도 쓸모가 있으면 최상위 클래스로 두라고 한다.
  - 이 저장소에 적용한 판단: `NoticeCandidate`는 `NoticeListService`가 15곳에서 다루는 주된 작업 대상이고, 자기 안에 record 6개를 가진다. 지금도 별도 파일이라 옮기면 package 선언과 import만 바뀐다. 계약 안에 넣으면 121줄을 다시 들여 쓰고 이름이 세 단계(`NoticeListQueryRepository.NoticeCandidate.Applicant`)가 된다.
  - 버린 대안: 계약 interface 안의 중첩 record. 기존 계약이 쓰는 방식이지만 위 이유로 이 타입에는 맞지 않는다.
- 규칙 표 한 줄: `backend/AGENTS.md` 표의 `application/` 행을 "서비스, 조립 클래스, 조회 계약(`*QueryRepository` interface)과 그 결과 타입"으로 고친다. 결과 타입은 계약 안에 중첩해도 되고 계약 옆에 별도 파일로 둬도 된다. 기존 계약의 중첩 record(6개 계약에 35개)는 그대로 둔다.
- `ApplicationNoticeSearchReader`의 `SearchResult`, `Row`는 지금도 중첩 record이고 조회 결과를 나르기만 하므로 새 interface 안에 중첩한 채로 옮긴다. `NoticeRegionOption`은 이미 application 루트에 있어 옮기지 않는다.
