# Java 코드 가독성

Java 코드 변경 시 선언·생성·사용 흐름을 함께 검토한다. 테스트와 정적 검사 결과에 더해,
처음 읽는 사람이 값의 의미와 처리 순서를 파악할 수 있는지를 확인한다.
메서드 네이밍은 [별도 규칙](function-naming.md), 패키지·null 계약은 [백엔드 지침](../../../backend/AGENTS.md)을 따른다.

## 적용 순서

1. 읽기 어려운 구체적인 부분을 찾는다. 같은 타입의 위치 인자, 의미가 다른 상태, 흩어진 판단 조건 등을 지목한다.
2. 선언과 생성부, 주요 사용부를 함께 읽는다. 어디에서 함께 만들어지고 어디에서 함께 쓰이는지 확인한다.
3. 값의 묶음·이름·처리 순서를 정리한다. 줄바꿈과 주석만으로 해결되지 않는 구조 문제를 남겨 두지 않는다.
4. 값의 의미·null 허용·외부 계약을 보존했는지 확인하고 관련 기존 검사를 실행한다.
5. 무엇이 더 읽기 쉬워졌는지와 추가된 타입·접근 단계의 비용을 결과에 기록한다.

## 사례: NoticeCandidate의 긴 위치 인자

변경 전에는 목록 조회에 필요한 값 22개를 한 record에 나열했다. 아래는 실제 변경 전 선언이다.

```java
public record NoticeCandidate(String noticeId, @Nullable String versionId, String title, String agency,
    @Nullable String displayType, @Nullable String productKey, @Nullable String supplyTypeName,
    @Nullable String supplyFrame, @Nullable LocalDate firstNoticeDate, @Nullable LocalDate noticeDate,
    boolean corrected, boolean canceled, boolean firstCome, List<Region> regions, boolean nationwide,
    boolean unknownRegion, List<ReceiptPeriod> periods, List<Applicant> applicants,
    List<String> recruitmentGroups, Amounts amounts, boolean judgmentEnabled, @Nullable String processingStatus) {
```

`String`·boolean·날짜 값은 타입만으로 뒤바뀜을 막을 수 없다. 예를 들어 `firstNoticeDate`와 `noticeDate`는 용도가 다르고,
`nationwide`와 `unknownRegion`은 둘 다 true일 수 있다. 줄바꿈을 해도 22개 위치를 대조해야 하는 부담은 남는다.

이 사례에서는 생성부·사용부에서 함께 다루는 값을 다음 단위로 나눴다.

| 묶음 | 기존 값 | 함께 다루는 이유 |
| --- | --- | --- |
| `SupplyClassification` | 표시 유형·상품 키·상품명·공급 구조 | 공급유형 선택지와 카드의 분류 표시를 조립한다 |
| `Publication` | 최초 공고일·현재 공고일·정정·취소 | 정렬 기준과 현재 게시 상태를 구별한다 |
| `RegionCoverage` | 확인된 지역·전국·지역 미확인 | 지역 필터·미확인 건수·지역 요약에서 같은 범위를 해석한다 |
| `Recruitment` | 선착순·접수 기간·신청 경로·모집 구분·금액·공급 호수 | 현재 모집의 방식·대상·일정·임대조건을 전달한다 |
| `Analysis` | 판정 지원 여부·분석 처리 상태 | 상품 지원 여부와 현재 처리 상태를 함께 전달하되 사용자 판정 결과와 구별한다 |

공고·버전 식별자와 제목·기관은 상위에 남겼다. 다음은 변경 후 선언부의 발췌다.

```java
public record NoticeCandidate(
    String noticeId,
    @Nullable String versionId,
    String title,
    String agency,
    SupplyClassification supply,
    Publication publication,
    RegionCoverage regionCoverage,
    Recruitment recruitment,
    Analysis analysis) {
```

최상위 인자는 9개이며, 각 묶음은 2~5개 값을 가진다. 묶음 record는 이 투영에만 쓰이므로 같은 파일 안에 둔다.
이 예시의 개수는 해당 코드의 선택 결과이며 다른 DTO에 일괄 적용하는 제한이 아니다.
외부 API 응답 구조와 DB 조회 계약은 유지하고 내부 투영의 생성·접근 구조를 바꿨다.

### 생성부도 같은 단위로 작성한다

생성부의 22개 값을 다른 팩터리로 그대로 옮기면 위치를 대조하는 부담도 함께 옮겨진다.
Reader에서는 컬럼을 의미별 묶음으로 먼저 조립하고, 상위 생성자에 전달한다. 아래는 실제 매핑의 일부다.

```java
Publication publication = new Publication(
    rs.getObject("first_date", LocalDate.class),
    rs.getObject("notice_date", LocalDate.class),
    rs.getBoolean("corrected"),
    rs.getBoolean("canceled"));
RegionCoverage regionCoverage = new RegionCoverage(
    regions,
    rs.getBoolean("nationwide"),
    rs.getBoolean("unknown_region"));
```

다른 묶음도 같은 방식으로 조립한 뒤 반환한다.

```java
return new NoticeCandidate(
    rs.getString("service_notice_id"),
    rs.getString("source_notice_version_id"),
    rs.getString("title"),
    rs.getString("agency"),
    supply,
    publication,
    regionCoverage,
    recruitment,
    analysis);
```

SQL 별칭·타입과 실제 전달 값을 함께 대조한다. 테스트 픽스처도 같은 생성 구조를 사용하되,
공급유형·공고일·모집 상태처럼 시나리오를 결정하는 값이 보이게 작성한다.

### 사용부에서 묶음의 이점을 확인한다

지역 필터에 필요한 값은 `RegionCoverage`에서 함께 읽는다.

```java
RegionCoverage coverage = notice.regionCoverage();
List<String> actualCodes = coverage.regions().stream().map(NoticeListResponse.Region::code).toList();
return RegionSelection.matchesAny(codes, actualCodes, coverage.nationwide());
```

필드마다 기존 접근자를 위임 구현해 평탄한 구조를 다시 만들지 않는다.
같은 묶음을 반복해서 사용할 때는 위처럼 의미 있는 지역 변수로 받아 접근 경로를 줄인다.

실제 코드:

- [NoticeCandidate](../../../backend/src/main/java/com/oinkoink/domain/notice/search/application/NoticeCandidate.java): 묶음과 Javadoc.
- [JdbcNoticeListQueryRepository](../../../backend/src/main/java/com/oinkoink/domain/notice/search/infrastructure/JdbcNoticeListQueryRepository.java): SQL 컬럼의 묶음별 매핑.
- [NoticeListService](../../../backend/src/main/java/com/oinkoink/domain/notice/search/application/NoticeListService.java): 지역 필터·정렬·카드 조립의 사용부.
- [NoticeListServiceTest](../../../backend/src/test/java/com/oinkoink/domain/notice/search/application/NoticeListServiceTest.java): 실제 생성 픽스처.

## 타입과 메서드를 나누는 기준

- 값들이 하나의 이름으로 설명되고 생성부·사용부에서 함께 다뤄지면 묶음을 검토한다.
  같은 타입이거나 줄 수가 많다는 이유만으로 묶지 않는다.
- 내부에서만 쓰는 묶음은 필요한 위치에 둔다. DTO 가독성 개선 때문에 공통 Entity·서비스·인터페이스를 만들지 않는다.
- 분리 후에도 호출자가 대부분의 내부 필드를 계속 추적해야 하거나, 파일·메서드 이동만 늘면 경계를 다시 검토한다.
- 메서드는 호출부에서 업무 의도를 설명하고 세부 판단을 감출 수 있을 때 추출한다.
  줄 수·복잡도 점수만 줄이는 한 줄 위임 메서드를 늘리지 않는다.
- 서비스의 공개 메서드에서는 주요 처리 순서를 읽을 수 있어야 한다. 예를 들어 결과 필터가 있으면
  전체 후보 판정 → 결과 필터 → 페이지 순서가 필요하며, 이를 일반적인 `process` 이름 뒤에 숨기지 않는다.
- 긴 record와 생성자 호출은 필드·인자별 한 줄로 배치한다. 구체적인 형식은 기존 Checkstyle 규칙을 함께 따른다.
  짧고 한눈에 대응되는 선언까지 기계적으로 늘리지 않는다.

이 사례에서는 묶음 타입 다섯 개와 접근 단계가 늘었다. 그 대신 22개 위치 인자의 대응과 상태 해석을
작은 정보 단위에서 확인할 수 있다. 원래 개별 값을 뒤바꿀 가능성이 모두 사라진 것은 아니다.
SQL 컬럼 매핑·필드 순서·API 조립은 여전히 함께 검토한다.

A11 계약 정렬 때 공급 호수 `totalUnits`를 Recruitment에 추가했다. 현재는 그 묶음이 6개 값이지만
최상위 인자는 9개로 유지한다. 위 22개 값은 최초 개선 전의 비교 기준이다.
공개 응답 계약은 `NoticePageResponse`와 `NoticePageAssembler`에서 조립해 내부 조회 투영과 구별한다.

## HTTP 계약의 애너테이션과 파라미터

- 속성이 여러 개인 문서 애너테이션은 속성별 한 줄로 배치한다. `Content`·`ExampleObject`처럼 중첩되면
  단계별로 들여쓰고 닫는 괄호도 해당 단계에 맞춰 줄을 나눈다. 줄 길이 제한 안에 들어간다는 이유로 합치지 않는다.
- 애너테이션이 여러 개 붙는 메서드 파라미터는 여는 괄호 다음 줄부터 선언한다. 애너테이션별로 줄을 나누고
  타입·이름을 그 아래에 두어 각 애너테이션의 적용 대상을 확인할 수 있게 한다. 짧은 무인자 선언은 한 줄로 둔다.
- import는 이름 충돌까지 확인한다. Swagger의 `@ApiResponse`와 공통 응답 `ApiResponse<T>`가 겹치면
  공통 응답 타입을 import하고 Swagger 애너테이션에 전체 이름을 쓴다. Java에는 import 별칭이 없으며,
  개행을 줄이려고 외부 이름을 바꾸거나 문서 전용 애너테이션을 새로 만들지 않는다.

[NoticeListApi](../../../backend/src/main/java/com/oinkoink/domain/notice/search/presentation/api/NoticeListApi.java)의 선언 예:

```java
ApiResponse<NoticePageResponse> findNotices(
    @Valid
    @ParameterObject
    @ModelAttribute
    NoticeSearchRequest request,
    @Parameter(hidden = true)
    @AuthenticationPrincipal
    Long memberId
);
```

## 이름·상태·Javadoc

- 이름은 [메서드 네이밍 규칙](function-naming.md)을 따른다. 의미가 다른 날짜·버전·상태를 같은 이름으로 축약하지 않는다.
- 같은 값에 대한 정보가 아니라면 하나의 상태로 합치지 않는다. 이 사례에서 판정 지원 여부는 상품 속성이고,
  처리 상태는 현재 분석 차수의 상태다. `unknownRegion=true`도 확인된 일부 지역과 함께 존재할 수 있다.
- `null`을 설명 없이 0·false·빈 문자열로 바꾸지 않는다. 정보 미확인과 확정된 부정을 구별한다.
- 타입·record 컴포넌트·메서드의 역할, 반환 계약, null·상태의 의미와 필요한 이유는 **Javadoc**으로 작성한다.
  `@param`은 이름만 반복하지 않고 기준·해석·주의할 관계를 설명한다.
- 필드마다 줄 끝 주석을 붙여 설명을 대체하지 않는다. 이름과 구조로 드러낼 수 있는 의미는 먼저 코드에 반영한다.
  단순한 접근자·지역 변수까지 설명을 반복하지 않는다.

예를 들어 `Publication`은 두 날짜의 사용처를 다음처럼 설명한다. 실제 코드에는 게시 상태의 설명도 함께 있다.

```java
/**
 * 공고 이력의 날짜와 현재 버전의 게시 상태.
 *
 * @param firstNoticeDate 최초 버전의 공고일. 정정 여부와 무관한 보조 정렬 기준이며 미확인이면 null
 * @param noticeDate 현재 버전의 공고일. 금액 기준일 표시에도 사용하며 미확인이면 null
 * @param corrected 현재 버전 번호가 1보다 크면 true
 * @param canceled 현재 버전의 게시 상태가 취소이면 true
 */
```

## 검토와 검증

다음 질문으로 변경한 선언과 생성·사용부를 함께 검토한다.

1. 주요 처리 순서와 값의 묶음을 이름만으로 설명할 수 있는가?
2. 같은 타입의 인자가 어떤 값인지 생성부와 선언을 대조할 수 있는가?
3. 날짜·버전·상태·null의 기준이 분명하며 다른 개념을 합치지 않았는가?
4. 메서드·타입을 따라가는 횟수가 불필요하게 늘지 않았는가?
5. Javadoc은 이름을 반복하지 않고 판단에 필요한 의미를 설명하는가?
6. 테스트가 외부 응답·필터·실패 처리 등 기존 동작을 계속 검증하는가?

검사 명령은 [backend README](../../../backend/README.md#검사-명령)와 실제 Gradle 설정을 따른다.
타입 구조가 바뀌면 기존 회귀 테스트와 NullAway·Checkstyle을 실행한다.
동작이 없는 선언 정리를 확인하려고 구현 형태를 그대로 검사하는 테스트를 추가하지 않는다.
기존 테스트에서 값의 매핑을 검증하지 않는 부분이 발견되면 그 동작을 검증하는 테스트를 보완한다.

결과 문서에는 **실행한 검사 결과**와 **가독성을 검토한 근거·남은 한계**를 구분해 적는다.
린터 통과·메서드 길이·복잡도 점수만으로 가독성 검토를 완료 처리하지 않는다.
가독성 변경에 API·정렬·필터 정책 변경이 섞이면 범위를 분리하고 계획을 갱신한다.

## 판단에 참고한 자료

아래 자료는 검토 관점을 제공한다. 구체적인 팀 규칙과 이 사례의 타입 구분은 이 문서의 결정이다.

- [Google — What to look for in a code review](https://google.github.io/eng-practices/review/reviewer/looking-for.html): 전체 설계·개별 줄·함수·클래스의 복잡성, 이름과 주석을 함께 검토한다.
- [Google — Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html): 한 목적의 검토 가능한 변경으로 나누고 관련 테스트를 함께 다룬다.
- [John Ousterhout — Modular Design](https://web.stanford.edu/~ouster/cgi-bin/cs190-winter18/lecture.php%3Ftopic%3DmodularDesign): 작은 클래스의 수보다 모듈이 감추는 지식과 인터페이스의 단순성을 검토한다.
- [Dantas 외, 2023 — How do Developers Improve Code Readability?](https://arxiv.org/abs/2309.02594): 실제 PR의 가독성 개선과 당시 정적 분석 도구가 탐지하는 항목 사이의 차이를 조사했다. 연구 당시 수치를 현재 도구의 탐지율로 해석하지 않는다.
