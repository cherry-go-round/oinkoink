# S15P31A303-443 — notice 모듈의 순서 위반 참조 해소(judgment·housingapplication)

## 티켓·완료 기준

- 티켓: [S15P31A303-443](https://ssafy.atlassian.net/browse/S15P31A303-443). 2026-11-09에 상태를 `진행 중`, 담당자를 홍석호, 스프린트를 6주차로 바꿨다. [S15P31A303-435](https://ssafy.atlassian.net/browse/S15P31A303-435)(공고 목록 응답에서 판정 API 계약 DTO 제거)는 본문에 443으로 합친다고 적혀 있어 여기서 함께 채운다.
- 브랜치: `refactor/S15P31A303-443-notice-order-violations`. `origin/develop`(ec60586c)에서 분리했다. 아래 건수는 이 커밋 기준이다.
- 작업 크기: 큼. 모듈 세 개(`notice`, `judgment`, `housingapplication`)와 의존 규칙 테스트, 설계 결정(ADR)이 걸린다.
- 완료 기준(443):
  - [ ] 해소 방식(이동 또는 의존성 역전)과 기능별 위치를 ADR로 기록
  - [ ] `notice` 모듈에서 `judgment`·`housingapplication` 참조 0건. ArchUnit 동결 목록과 `DependencyRulesTest`의 `MODULES_WITH_FROZEN_VIOLATIONS` 제거
  - [ ] A11·A13·A17·A21·B8 응답 JSON 동일(테스트)
- 완료 기준(435):
  - [ ] `notice` 모듈에서 `judgment.infrastructure` import 0건
  - [ ] A11·A13 응답 JSON 동일(테스트)
- 작업 지시에서 더한 기준: `HomeScheduleService`·`HomeScheduleResponse`에서 화면 이름(Home)을 뺀다.

## 왜 필요한가

모듈은 `member`·`notice` → `judgment` → `housingapplication` → `preparation` 순서에서 앞 모듈만 참조한다(`backend/AGENTS.md` "의존과 계약"). `notice`만 뒤 모듈을 참조해 `notice`와 `judgment`, `notice`와 `housingapplication`이 서로 물려 있다(순환). 그 참조 79줄이 `backend/config/archunit/`에 동결돼 있다.

순환 때문에 생기는 비용은 세 가지다. 실행에는 문제가 없다.

- Python 판정 계약이 바뀌면 `notice`의 코드와 테스트가 같이 바뀐다(435). `NoticeListServiceTest`가 `TrackSummary`·`NoticeResult`를 직접 만든다.
- `notice`에서 이름을 바꿀 때마다 동결 목록을 다시 적어야 한다.
- 다시 적는 명령(`-PrefreezeArchRules`)은 새 위반도 함께 받아들인다.

### 모듈 순서가 맞는지(코드에서 센 사실)

main 코드에서 다른 모듈을 import하는 파일 수(행이 참조하는 쪽).

| 참조하는 쪽 ＼ 참조받는 쪽 | member | notice | judgment | housingapplication | preparation |
| --- | --- | --- | --- | --- | --- |
| member | - | 0 | 0 | 0 | 0 |
| notice | 0 | - | 5 | 2 | 0 |
| judgment | 6 | 13 | - | 0 | 0 |
| housingapplication | 3 | 7 | 3 | - | 0 |
| preparation | 1 | 4 | 0 | 13 | - |

순서를 거스르는 참조는 `notice`의 7개 파일뿐이다. 순서를 뒤집으면 `judgment`의 13개 파일이 위반이 되므로 순서는 그대로 두고 `notice`의 참조를 없앤다.

### 위반 현황

| 기능 | URL | `notice`의 파일 | 동결 줄 | 참조하는 뒤 모듈의 타입 |
| --- | --- | --- | --- | --- |
| A11·A13 공고 목록·건수의 판정 | `/api/notices`, `/api/notices/count` | `NoticeListService` 42, `NoticePageAssembler` 16, `NoticeListResponse` 3 | 61 | `NoticeJudgmentService`, `NoticeJudgmentSummary`·`JudgmentStatus`, `infrastructure.client.dto`의 `TrackSummary`·`NoticeResult`·`ScopeUnit` |
| A17 임대조건 행의 해당 여부 | `/api/notices/{id}/rent-conditions` | `NoticeDetailService` 9, `RentConditionsResponse` 3 | 12 | `RentApplicabilityService`와 그 안의 `RentApplicability`, `AssessmentCondition.MissingField` |
| A21 홈 공고 일정 | `/api/me/home/schedules` | `HomeScheduleService` 3 | 3 | `housingapplication`의 `ActiveApplicationNoticeQueryRepository` |
| B8 신청 기록용 공고 검색 | `/api/me/housing-applications/notice-search` | `ApplicationNoticeSearchService` 3 | 3 | `housingapplication`의 `NoticeRecordCountQueryRepository` |

- 79줄 가운데 15줄이 `judgment.infrastructure.client.dto`(Python 판정 계약 DTO)를 직접 쓴다. 435의 대상이다.
- `NoticeListResponse`는 HTTP로 나가지 않는 내부 자료다(주석에 공개 계약은 `NoticePageResponse`라고 적혀 있고, `NoticeListController`는 `NoticePageResponse`·`NoticeCountResponse`·`NoticeStatusCountResponse`만 돌려준다). 그 안의 판정 필드 타입을 바꿔도 JSON·OpenAPI에 영향이 없다.
- `notice`가 판정 요약에서 읽는 값은 `noticeVersionId`, `judgmentStatus`, 대표 결과의 `result`·`eligibleCount`·`totalCount`·`bestApplyTrackId`, 경로별 `applyTrackId`·`idStatus`, 대표 경로의 `bestScopeUnit`(순위 계산용)뿐이다. `failureReason`·`unitCountLabel`은 읽지 않는다.
- `NoticeJudgmentSummary`와 `findNoticeJudgmentSummaries`를 쓰는 main 코드는 `NoticeJudgmentService` 자신과 `notice`뿐이다. 타입 주석도 "목록·Home 카드용"이다.
- `RentApplicabilityService`는 주석에 "공고 모듈이 부르는 공개 계약"이라고 적혀 있고 main에서 부르는 곳은 `NoticeDetailService` 하나다.
- B8의 `ApplicationNoticeSearchApi`는 이미 OpenAPI 태그 "신청 기록"에 묶여 있고, B8 전용 예외 핸들러는 없다. 검색 SQL(`ApplicationNoticeSearchQueryRepository`·`JdbcApplicationNoticeSearchQueryRepository`)은 공고 테이블만 읽는다.
- `PackagePlacementRulesTest`의 `implementAQueryContract`는 앞 모듈이 정의한 조회 계약을 뒤 모듈이 구현하는 경우를 이미 허용한다.

### 해소 방식

순환을 끊는 방법은 세 가지다: (가) 쓰는 쪽이 interface를 두고 뒤 모듈이 구현하는 의존성 역전, (나) 기능을 뒤 모듈로 옮기기, (다) 양쪽이 함께 쓰는 것을 새 패키지로 빼기. 기준은 "그 기능의 주인이 누구인가"다. 공고 기능에 회원별 값 한 칸이 얹힌 것이면 (가), 뒤 모듈의 기능이면 (나)로 한다. (다)는 `MODULE_ORDER` 밖의 위치와 규칙을 새로 만들어야 해서 쓰지 않는다. 판정 값을 받아 와야 하는 조회라 도메인 이벤트도 맞지 않는다.

| 기능 | 방식 | 근거 |
| --- | --- | --- |
| A11·A13 | 가 | `NoticeListService` 471줄 대부분이 후보 조회·지역 필터·정렬·노출 범위·페이지다. 판정은 배지와 결과 필터 칸이다 |
| A17 | 가 | 임대조건 표는 공고 내용이고 해당 여부는 행마다 붙는 한 칸이다 |
| A21 | 가 | 회원 정보는 "신청 중인 공고 ID 집합" 하나다. 조회 계약 interface 파일만 `notice`로 옮긴다 |
| B8 | 나 | URL·OpenAPI 태그·이름(`Application…`)이 모두 신청 기록 기능이라고 말한다. 검색 SQL은 `notice`에 남고 `housingapplication`이 부른다(허용 방향) |

외부 자료(2026-11-09에 읽어 확인):

- [Acyclic dependencies principle(위키백과)](https://en.wikipedia.org/wiki/Acyclic_dependencies_principle): 패키지 의존 그래프에 순환이 없어야 하고, 끊는 흔한 방법으로 DIP 적용과 새 패키지 만들기를 든다.
- 조영호 「우아한 객체지향」(2019 우아한테크세미나): 정리 글 [gist](https://gist.github.com/ksundong/0ac48bb80d49813235ec789cb6afea58)·[velog](https://velog.io/@codemcd/%EC%9A%B0%EC%95%84%ED%95%9C%ED%85%8C%ED%81%AC%EC%84%B8%EB%AF%B8%EB%82%98-%EC%9A%B0%EC%95%84%ED%95%9C%EA%B0%9D%EC%B2%B4%EC%A7%80%ED%96%A5-%EC%9D%98%EC%A1%B4%EC%84%B1%EC%9D%84-%EC%9D%B4%EC%9A%A9%ED%95%B4-%EC%84%A4%EA%B3%84-%EC%A7%84%ED%99%94%EC%8B%9C%ED%82%A4%EA%B8%B0-By-%EC%9A%B0%EC%95%84%ED%95%9C%ED%98%95%EC%A0%9C%EB%93%A4-%EA%B0%9C%EB%B0%9C%EC%8B%A4%EC%9E%A5-%EC%A1%B0%EC%98%81%ED%98%B8%EB%8B%98-vkk5brh7by)으로 확인했다(슬라이드 본문은 읽지 못함). 주문·가게 패키지의 순환을 중간 객체, 의존성 역전, 로직 옮기기, 도메인 이벤트, 새 패키지로 끊고 상황에 따라 고른다고 한다.
- [Spring Modulith 검증](https://docs.spring.io/spring-modulith/reference/verification.html): 모듈 사이 순환을 허용하지 않는다.

### 이름

- 다른 모듈이 구현하는 계약은 `*Port`로 부른다. DB를 읽기만 하는 계약은 구현이 다른 모듈에 있어도 지금처럼 `*QueryRepository`다(A21).
- interface는 쓰는 쪽(`notice`)의 필요로 이름 짓고 `application` 루트에 둔다. 결과 타입은 `*QueryRepository`처럼 계약 안에 중첩 record로 둔다.
- 구현은 `judgment`의 기존 서비스가 `implements`하고 자기 이름을 유지한다. `Impl`이나 interface로 된 `*Service`는 쓰지 않는다. 이 저장소의 `*Service`는 모두 interface 없는 구현 클래스이고, 기존 interface 세 개도 하는 일로 이름 짓고 구현 앞에 방법을 붙인다(`FileUrlSigner` ← `S3FileUrlSigner`, `ApplicationRecordWriter` ← `JdbcApplicationRecordWriter`, `ApplicationStatusWriter` ← `JdbcApplicationStatusWriter`).
- `Port`를 고른 이유: 나중에 판정 모듈의 Python 경계에 포트를 두게 되면(ADR 0001의 재검토 조건) 같은 말을 쓴다. 헥사고날 패키지 구조를 들이는 것은 아니다.
- 근거 자료(읽어 확인): Cockburn의 [Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture/)는 포트를 기술이 아니라 대화의 목적으로 이름 짓는다. Fowler의 [Role Interface](https://martinfowler.com/bliki/RoleInterface.html)는 interface를 쓰는 쪽의 필요에서 출발하라고 한다. `Impl` 접미사는 [Spring Data](https://docs.spring.io/spring-data/commons/reference/repositories/custom-implementations.html)에서 구현을 찾는 장치이고 일반 권장은 아니며, [Adam Bien](https://www.adam-bien.com/roller/abien/entry/service_s_new_serviceimpl_why)·[OctoPerf](https://blog.octoperf.com/impl-classes-are-evil/)는 의미 없는 이름이라고 비판한다. 이름에 관한 공식 표준은 없다.

```java
// notice.application
public interface NoticeJudgmentPort {
    /** 받은 공고 버전 순서대로 회원의 대표 판정을 돌려준다. */
    List<Judgment> findJudgments(long memberId, List<String> noticeVersionIds);

    record Judgment(String noticeVersionId, Status status, @Nullable Outcome outcome,
        @Nullable List<TrackIdentity> tracks) {
        public enum Status { JUDGED, NOT_EVALUATED, UPDATING, NOT_SUPPORTED, FAILED }
        public record Outcome(String result, int eligibleCount, int totalCount, @Nullable Integer bestRank) { }
        public record TrackIdentity(String applyTrackId, @Nullable String idStatus) { }
    }
}

public interface RentApplicabilityPort {
    /** @return 임대조건 id → 해당 여부. 판정 기록이 없으면 빈 맵 */
    Map<String, Applicability> findApplicability(long memberId, long noticeVersionId, int ruleRevision);

    record Applicability(String appliesToMe, List<RentConditionsResponse.MissingField> missingFields) { }
}

// judgment.application
public class NoticeJudgmentService implements NoticeJudgmentPort { ... }
public class RentApplicabilityService implements RentApplicabilityPort { ... }
```

- `Status`의 상수는 `JudgmentStatus`와 같게 둔다. `NoticePageAssembler.assessment`가 상태 이름을 응답의 `state`로 그대로 내기 때문이다.
- 순위(`bestRank`) 계산은 `NoticePageAssembler.bestRank`의 식을 그대로 `judgment`로 옮긴다. `ScopeUnit`의 해석은 Python 계약을 아는 쪽의 일이다.
- `tracks`의 null과 빈 목록을 지금과 똑같이 구분해 넘긴다. `matchesUser`가 둘을 다르게 처리한다.
- `RentConditionsResponse.MissingField(field, relation)`를 새로 두고 `judgment`의 `AssessmentCondition.MissingField`는 그대로 둔다.

### A21의 새 이름

이 서비스는 기간(최대 31일)과 지역을 받아 여러 공고의 일정을 날짜별로 돌려준다. 회원이 신청 중인 공고는 모든 일정을, 그 밖의 공고는 지역이 맞고 취소·마감이 아닐 때 접수 일정만 낸다. `NoticeScheduleService` / `NoticeScheduleResponse`로 바꾼다. `preparation`의 `PreparationScheduleService` / `PreparationScheduleResponse(from, to, events)`와 같은 모양이다. 공고 하나의 일정(A16)은 `ScheduleResponse`로 남아 이름이 비슷하지만 이번 범위에서는 바꾸지 않는다.

## 할 일 — 파일 단위

`N`은 `backend/src/main/java/com/oinkoink/domain/notice`, `J`는 `…/domain/judgment`, `H`는 `…/domain/housingapplication`, `T`는 `backend/src/test/java/com/oinkoink`다.

### 1. ADR과 규칙 문서

- `backend/docs/adr/0017-notice-module-order-violations.md`(신규): 기능별 해소 방식, 버린 대안(새 패키지, 이벤트, FE 합치기, 순서 뒤집기), `*Port` 이름과 그 이유. 계획서 승인을 결정 확인으로 보고 `Accepted`로 적는다.
- `backend/docs/adr/README.md`: 목록에 0017 추가.
- `docs/conventions/backend/function-naming.md` 7절: 표에 `*Port`(다른 모듈이 구현하는 계약, interface는 쓰는 모듈의 `application` 루트, 구현은 다른 모듈의 기존 클래스) 한 줄과 `Impl`을 쓰지 않는다는 문장.
- `backend/AGENTS.md` "의존과 계약": 동결 목록 문장을 지우고, "앞 모듈이 인터페이스를 정의하고 뒤 모듈이 구현한다"에 이름 규칙 링크를 붙인다.

### 2. A11·A13(435 포함)

- `N/application/NoticeJudgmentPort.java`(신규).
- `J/application/NoticeJudgmentService.java`: `NoticeJudgmentPort`를 구현한다. `findNoticeJudgmentSummaries`가 하던 일을 `findJudgments`로 옮기고 결과를 `NoticeJudgmentPort.Judgment`로 만든다. 순위 계산을 여기로 옮긴다. `getNoticeJudgment`(공고 하나의 판정)는 손대지 않는다.
- `J/application/dto/response/NoticeJudgmentSummary.java`: 쓰는 곳이 없어지면 지운다(열린 질문 1).
- `N/application/NoticeListService.java`: 주입 타입과 맵의 값 타입. 로직은 그대로다.
- `N/application/NoticePageAssembler.java`: `assessment`가 `Outcome`을 읽고 `bestRank`를 지운다.
- `N/application/dto/response/NoticeListResponse.java`: `Card.judgment`의 타입.
- `J/README.md`: 목록용 묶음 판정 설명을 `NoticeJudgmentPort` 구현으로 고친다.
- 테스트: `T/domain/notice/application/NoticeListServiceTest.java`는 판정 값을 새 타입으로 만든다. `unitCountLabel` 단언 한 줄(79행)은 `notice`가 읽지 않는 값이라 지우고, 같은 값을 `NoticeJudgmentServiceTest`가 다루는지 확인해 없으면 그쪽에 둔다. `T/domain/judgment/application/NoticeJudgmentServiceTest.java`·`NoticeJudgmentRecordTest.java`는 새 메서드와 타입으로 바꾸고, 상태별 변환·순위 계산·`tracks` null과 빈 목록 구분을 단언한다.

### 3. A17

- `N/application/RentApplicabilityPort.java`(신규).
- `N/application/dto/response/RentConditionsResponse.java`: `MissingField`를 안에 두고 `judgment` import를 지운다.
- `N/application/NoticeDetailService.java`: 주입 타입과 `RentRowContext`의 타입.
- `J/application/RentApplicabilityService.java`: `RentApplicabilityPort`를 구현한다. 안의 `RentApplicability` record를 지운다.
- 테스트: `T/domain/notice/application/NoticeDetailRentOrderTest.java`, `T/domain/judgment/application/RentApplicabilityServiceTest.java`.

### 4. A21 — 계약 이동과 이름 변경

- `H/application/ActiveApplicationNoticeQueryRepository.java` → `N/application/`(이동, 이름 그대로).
- `H/infrastructure/JdbcActiveApplicationNoticeQueryRepository.java`: import.
- `N/application/HomeScheduleService.java` → `NoticeScheduleService.java`, `N/application/dto/response/HomeScheduleResponse.java` → `NoticeScheduleResponse.java`.
- `N/presentation/HomeScheduleController.java`, `N/presentation/api/HomeScheduleApi.java`: 타입 이름만 바꾼다. Controller와 `*Api`의 Home은 규칙이 허용하므로 그대로 둔다.
- 테스트: `T/domain/notice/application/HomeScheduleServiceTest.java` → `NoticeScheduleServiceTest.java`, `T/domain/housingapplication/application/MyApplicationServiceTest.java`의 import.

### 5. B8 — housingapplication으로 이동

- `N/presentation/ApplicationNoticeSearchController.java` → `H/presentation/`.
- `N/presentation/api/ApplicationNoticeSearchApi.java`·`ApplicationNoticeSearchExamples.java` → `H/presentation/api/`.
- `N/presentation/dto/ApplicationNoticeSearchRequest.java` → `H/presentation/dto/`.
- `N/application/ApplicationNoticeSearchService.java` → `H/application/`.
- `N/application/dto/response/ApplicationNoticeSearchResponse.java` → `H/application/dto/response/`.
- `N/application/NoticePageAssembler.java`: `summarizeRegions`를 다른 모듈에서 부를 수 있게 클래스와 메서드를 public으로 연다. 지역 요약은 A11과 같은 계산이라 `notice`에 남긴다.
- `N/application/ApplicationNoticeSearchQueryRepository.java`, `N/infrastructure/JdbcApplicationNoticeSearchQueryRepository.java`: 그대로 둔다.
- 테스트: `T/domain/notice/presentation/ApplicationNoticeSearchControllerTest.java` → `T/domain/housingapplication/presentation/`, `T/domain/notice/application/ApplicationNoticeSearchServiceTest.java` → `T/domain/housingapplication/application/`. 단언은 고치지 않는다.

### 6. 동결 제거와 문서

- `backend/config/archunit/stored.rules`, `backend/config/archunit/0be7c8c8-0c8f-449f-85a8-83dffe942fca`: 삭제.
- `T/architecture/DependencyRulesTest.java`: `MODULES_WITH_FROZEN_VIOLATIONS`와 `FreezingArchRule` 사용을 지운다.
- `backend/build.gradle`의 `-PrefreezeArchRules`·`config/archunit` 입력, `backend/src/test/resources/archunit.properties`: 동결 설정을 지운다. 다른 설정이 남지 않으면 properties 파일도 지운다.
- `backend/README.md` "의존 규칙 테스트": 동결 목록 설명을 지운다.
- `backend/src/main/java/com/oinkoink/domain/README.md`, `N/README.md`: B8의 위치, 두 포트, 바뀐 이름. `housingapplication`에는 모듈 README가 없어 새로 만들지 않는다.
- `docs/result/backend/S15P31A303-443-notice-order-violations.md`: 결과 문서.

### MR 구성

MR 하나, 커밋은 위 1~6 단위로 나눈다. 동결 목록은 네 기능을 모두 끝낸 뒤에야 지울 수 있어서 나누면 마지막 MR이 앞의 것에 묶인다.

### 다른 티켓과의 순서

- S15P31A303-434(`JudgmentTargetReader` 통합): 443 본문은 "434 이후"라고 적었지만 겹치는 파일을 찾지 못했다. 434는 `judgment`의 조회기와 `NoticeTrackQueryRepository`를 고치고, 이 계획이 고치는 `NoticeJudgmentService`의 메서드는 목록용 묶음 판정뿐이다. 기다리지 않는다(열린 질문 2).
- S15P31A303-442(홈 일정 N+1): 같은 서비스 파일을 고친다. 이름이 여기서 바뀌므로 443 머지 뒤에 한다.
- S15P31A303-611(Card 이름 정리): `NoticeListResponse.Card`의 이름은 바꾸지 않고 판정 필드의 타입만 바꾼다. 443 머지 뒤에 한다. `NoticePageAssembler`를 public으로 여는 것도 611의 조립 클래스 이름 정리 대상이 된다.

## 검증 — 단계 → 확인 방법

- 작업 전 OpenAPI 저장 → `./gradlew bootTestRun`(8080)으로 띄워 `/v3/api-docs`를 받아 키를 정렬해 둔다.
- 참조 0건 → `notice` main에서 `domain.judgment`·`domain.housingapplication` import를 grep해 0건.
- 의존 규칙 → 단계 2~5를 마칠 때마다 `./gradlew test --tests "*DependencyRulesTest" -PrefreezeArchRules`로 목록을 다시 적고, diff가 삭제뿐이며 새 줄이 없는지 본다. 79 → 18 → 6 → 3 → 0으로 줄어야 한다. 0줄이 된 뒤 동결을 걷어 내고 `DependencyRulesTest`가 통과하는지 본다.
- 배치 규칙 → `PackagePlacementRulesTest` 11건 통과.
- 전체 → `./gradlew build` 성공(Docker 필요), Checkstyle 0건.
- JSON 동일 → `NoticeListControllerTest`, `NoticeDetailControllerTest`, `ApplicationNoticeSearchControllerTest`와 통합 테스트가 단언 수정 없이 통과. 고친 단언이 `NoticeListServiceTest`의 `unitCountLabel` 한 줄 밖에 생기면 결과 문서에 적는다.
- OpenAPI → 작업 후 같은 방법으로 받아 비교한다. 차이는 A21 응답 스키마 이름(`HomeScheduleResponse` → `NoticeScheduleResponse`)뿐이어야 한다. B8은 태그와 경로가 같아 차이가 없어야 한다.
- 가독성 → 바뀐 선언·생성·사용 흐름을 읽고 결과 문서에 검사 결과와 구분해 적는다.

위험:

- `MissingField`라는 단순 이름의 클래스가 `judgment`와 `notice`에 하나씩 생긴다. springdoc이 모양이 같은 두 클래스를 스키마 하나로 둘 것으로 예상하지만 확인하지 않았다. OpenAPI 비교에서 차이가 나오면 멈추고 알린다.
- 판정 변환을 옮기면서 null 처리(JUDGED인데 대표 결과가 null인 경우 등)가 달라지지 않게 한다. `NoticeJudgmentServiceTest`로 고정한다.

## 하지 않을 것

- 헥사고날 패키지 구조 도입, 판정 모듈의 Python 계약 경계 포트화(ADR 0001 재검토 대상, 별도 티켓).
- `getNoticeJudgment`와 Python 계약 DTO의 수정.
- `Card`·`NoticeCardResponse`·조립 클래스 이름 정리(611), 홈 일정 N+1 제거(442), `JudgmentTargetReader` 통합(434), A16 `ScheduleResponse` 이름.
- `HomeScheduleController`·`HomeScheduleApi`·`HomeNoticeCountRequest`처럼 `presentation`에 있는 Home 이름 변경.
- URL·상태 코드·JSON 필드·예외 종류와 순서의 변경.
- 머지와 Jira 완료 처리.

## 열린 질문

1. `NoticeJudgmentSummary`와 `findNoticeJudgmentSummaries`를 지우고 `findJudgments`로 바꿔도 되는가? 쓰는 곳이 `notice`뿐이었고 HTTP로 나가지 않는다. 남기면 같은 일을 하는 메서드가 둘이 된다. 권장은 지우기다.
2. 434를 기다리지 않고 진행해도 되는가?
