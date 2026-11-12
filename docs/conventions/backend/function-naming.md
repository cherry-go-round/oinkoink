# 메서드 네이밍 컨벤션 — Java / Spring

## 1. 기본 형태

- 메서드는 `camelCase`로 작성하고, 기본적으로 **동사 + 대상**을 사용한다: `getProject`, `updateProject`.
- 단건 대상은 단수, 목록·여러 대상은 복수로 표현한다: `findProject` / `findProjects`.
- 같은 개념에는 같은 용어를 사용한다. 서로 다른 개념을 같은 이름으로 표현하지 않는다.
- 짧고 구체적인 이름을 사용한다. `getData`, `processInfo`, `executeAction`처럼 대상·동작이 불분명한 이름을 피한다.
- 약어를 통째로 대문자로 쓰지 않는다: `getProjectId`, `getImageUrl`, `getHttpConnection`.
- 문맥상 대상이 분명하면 반복하지 않는다: `project.getId()`, `project.isArchived()`.
- Spring Data와 외부 라이브러리가 정한 메서드 이름·계약은 유지한다.
- Repository 이름·반환 계약은 Spring Data 공식 규칙을 우선한다. Service의 이름도 가능한 한 같은 어휘를 사용하되 업무 의도를 표현한다.

## 2. 작업별 동사

조회·저장·삭제는 Spring Data의 어휘를 우선하고, 생성·변경·도메인 행동은 Google·Azure 지침의 의미를 참고한다. Service와 Repository의 적용 범위가 다른 항목은 별도로 명시한다.

| 동사 | 의미 | 예시 |
| --- | --- | --- |
| `create` | 새 대상 생성 | `createProject` |
| `save` | 엔티티 저장; Repository의 기본 저장 메서드 | `projectRepository.save(project)` |
| `update` | 기존 대상의 일부 변경 | `updateProject` |
| `replace` | 기존 대상의 전체 교체 | `replaceProjectSettings` |
| `set` | 속성·키의 값 지정 | `setTitle` |
| `get` | Service의 단건 필수 조회 | `getProject` |
| `find` | 단건·목록 조회 | `findProject`, `findProjects`, `findByOwnerId` |
| `exists` | 대상 존재 여부 확인 | `existsProjectById`, `existsBySlug` |
| `count` | 대상 개수 조회 | `countProjects`, `countByOwnerId` |
| `add` | 컬렉션에 요소 추가 | `addMember` |
| `append` | 순서가 있는 컬렉션의 끝에 추가 | `appendLogEntry` |
| `remove` | 도메인 컬렉션의 요소·참조 제거 | `removeMember` |
| `delete` | 대상 자체 삭제 | `deleteProject` |

### 생성과 추가

`create`는 **새 대상을 만드는 작업**, `add`는 **컬렉션에 넣는 작업**이다. 영속화 여부로 둘을 구분하지 않는다.

```java
projectService.createProject(request);        // 프로젝트 생성
project.addMember(member);                    // 멤버 컬렉션에 추가
project.removeMember(member);                 // 소속 제거
memberService.deleteMember(memberId);         // 멤버 자체 삭제
```

Azure Java 지침의 `add`는 끝 또는 지정 위치에 추가하는 동작을 포함한다. 위치가 계약에 중요하면 인자로 명시한다. 끝에 추가하는 동작을 별도로 구분할 필요가 있으면 Azure 일반 지침의 `append`를 사용한다.

### 생성과 갱신

서비스 작업에서 `create`는 같은 식별 대상이 이미 있으면 실패하는 생성 계약, `update` / `replace`는 기존 대상이 있어야 하는 변경 계약이다. Service에서는 생성·변경·업무 의도를 표현하고, Repository에서는 Spring Data의 `save` 이름을 유지한다.

`set`은 JavaBean의 속성 지정에도 사용한다. `setTitle`이라는 이름만으로 DB 저장을 보장하지 않는다. 저장·중복·부재 처리 방식은 실제 계약에 맞게 명시한다.

### 제거와 삭제

도메인 객체의 `removeMember`는 컬렉션의 요소·참조 제거를 표현하고, `deleteMember`는 대상 자체의 삭제를 표현한다. 연관관계 제거가 연관 엔티티의 삭제까지 수행한다면 해당 동작을 Javadoc에 명시한다.

Repository의 파생 쿼리에서는 **`delete…By`와 `remove…By`가 모두 삭제 작업**이다. 새 삭제 쿼리는 의미를 명확히 하는 `delete…By`를 우선 사용하고, 기존 `remove…By`는 Spring Data의 삭제 계약을 유지한다.

`CrudRepository.deleteById`는 대상이 없으면 해당 부재를 무시한다. 모든 삭제 실패를 성공으로 바꾸라는 뜻은 아니다. Service에서 대상 존재가 업무상 필수라면 이를 별도 조회·업무 규칙으로 명시한다.

## 3. 조회 메서드와 반환 계약

조회 이름은 `find`를 기본으로 사용하고, 목록도 `findProjects`처럼 표현한다. Repository에서는 `findById`, `findAll`, `findByOwnerId` 등 Spring Data의 형태를 따른다.

부재 처리는 반환 타입과 null 허용 계약으로 정한다. **Spring Data에서 `get…By`와 `find…By`는 조회 접두사이며, 접두사만으로 예외·부재 반환이 결정되지 않는다.** 아래의 `get`을 필수 조회로 구분하는 규칙은 Service에 적용하는 선택이다.

| 형태 | 정상적으로 대상이 없을 때 | 예시 반환 타입 |
| --- | --- | --- |
| `getProject` | 부재 예외 | `Project` |
| `findProject` | `Optional.empty()` | `Optional<Project>` |
| `findProjects` | 빈 목록·빈 페이지 | `List<Project>`, `Page<Project>`, `Slice<Project>` |
| `existsProjectById` | `false` | `boolean` |
| `countProjects` | `0` | `long` |

```java
// 서비스 계약 예시
public interface ProjectService {
    Project getProject(Long projectId);
    Optional<Project> findProject(Long projectId);
    Page<Project> findProjects(ProjectSearchCondition condition, Pageable pageable);
    boolean existsProjectById(Long projectId);
    long countProjects(ProjectSearchCondition condition);
}
```

예시는 도메인 타입과 `Optional`, `Page`, `Pageable`의 import를 생략했다. 목록에는 Spring Data의 `List`·`Page`·`Slice` 등 필요한 반환 타입을 사용한다.

- DB·네트워크·권한 오류를 `Optional.empty()`, 빈 목록, `false`로 바꾸지 않는다.
- 선택 조회와 필수 조회를 모두 제공해야 한다는 뜻은 아니다. 필요한 계약만 제공한다.
- Repository의 단건 선택 조회는 `Optional<T>`를 우선 사용한다. `T` 직접 반환은 null 허용 설정에 따라 부재 시 `null` 또는 예외가 될 수 있으므로 계약을 명시한다.
- 프레임워크·외부 클라이언트의 조회 메서드에는 그 메서드의 원래 계약을 적용한다.

## 4. Spring 계층별 이름

Repository에는 Spring Data의 규칙을 적용한다. Controller·Service·도메인 객체의 이름은 해당 어휘를 활용한 애플리케이션 적용 규칙이다.

| 위치 | 이름 기준 | 예시 |
| --- | --- | --- |
| Controller | 외부에 제공하는 작업 | `getProject`, `findProjects`, `createProject` |
| Service | 조회·변경·업무 의도 | `findProject`, `existsProjectById`, `approveInvitation` |
| Spring Data Repository | 프레임워크의 CRUD·쿼리 문법 | `findById`, `findByOwnerId`, `existsBySlug`, `save` |
| 도메인 객체 | 자신의 속성·행동 | `getTitle`, `isArchived`, `addMember`, `archive` |

### Repository

- 기본 메서드는 `findById`, `findAll`, `existsById`, `save`, `deleteById` 등의 이름을 유지한다.
- 새 파생 쿼리는 `find…By`, `exists…By`, `count…By`, `delete…By`를 우선 사용하고 실제 속성명을 따른다. Spring Data가 지원하는 `read…By`, `get…By`, `query…By`, `search…By` 등 기존 형태도 유지한다.
- Repository의 `findById`는 `Optional`을 반환한다. `findByOwnerId`처럼 여러 결과를 반환하는 조회는 `List`·`Page` 등 실제 반환 타입으로 구분한다.
- 긴 조건을 나열하여 이름이 읽기 어려워지면 명시적 쿼리나 별도 쿼리 구현을 사용한다. 파생 쿼리의 이름만 임의로 줄이지 않는다.
- Spring Data JPA의 `save`는 엔티티 상태에 따라 `persist` 또는 `merge`를 사용한다. Service에서는 필요한 생성·변경 의도를 별도로 표현한다.

```java
// Project에 slug와 ownerId 속성이 있고 slug가 단건 식별 조건인 경우
public interface ProjectRepository extends JpaRepository<Project, Long> {
    Optional<Project> findBySlug(String slug);
    Page<Project> findByOwnerId(Long ownerId, Pageable pageable);
    boolean existsBySlug(String slug);
    long countByOwnerId(Long ownerId);
}
```

### 접근자와 도메인 행동

- JavaBean 접근자는 `getTitle`, `setTitle`, boolean 속성은 `isArchived` 같은 형태를 사용한다.
- 업무 행동은 `approve`, `archive`, `changeTitle`처럼 실제 의미를 표현한다. 모든 행동을 setter로 표현하지 않는다.
- record 접근자 등 Java·라이브러리가 정한 형태는 그대로 유지한다.
- 계층마다 `Api`, `Service`, `Repository`를 메서드 접미사로 반복하지 않는다: `getProjectService`보다 `projectService.getProject`.

## 5. 도메인 동작과 조회 조건

표준 작업으로 충분하면 해당 동사를 사용한다. 승인·게시·취소처럼 별도 업무 의미가 있으면 구체적인 동사를 사용한다.

```java
updateProject(projectId, request); // 일반 필드 변경
archiveProject(projectId);        // 보관 처리
publishArticle(articleId);        // 게시
approveInvitation(invitationId);  // 승인
cancelOrder(orderId);             // 주문 취소
```

Java/Spring 메서드에는 `By`, `To`, `From` 등 대상을 명확히 하는 표현을 허용한다: `findProjectBySlug`, `addMemberToProject`. 특히 Repository의 `By`는 쿼리 문법이므로 AIP-136의 custom RPC 전치사 제한을 적용하지 않는다.

동일한 서비스 목록 조회에서 조건만 달라진다면 조건 객체로 표현한다: `findProjects(condition, pageable)`. 반대로 서로 다른 업무 동작을 범용 `process`나 boolean 옵션에 숨기지 않는다.

## 6. 비동기 메서드

기본적으로 메서드에 `Async`를 붙이지 않고 반환 타입·클래스 문맥으로 비동기를 표현한다. Azure Java 지침은 별도의 `AsyncClient`에서 같은 메서드명을 사용하는 구조다. AIP-136의 `Async` 금지는 RPC 이름에 대한 규칙이다.

Spring의 `@Async` 조회에는 `Future<T>` / `CompletableFuture<T>`를 사용할 수 있고, 지원하는 reactive Repository에서는 `Mono<T>` / `Flux<T>`를 사용한다. 실행 설정과 저장소 지원에 맞게 선택하며, 반환 타입 선언만으로 비동기 실행이 되는 것은 아니다.

```java
// 비동기 서비스 인터페이스의 계약 예시
public interface ReportExportService {
    CompletableFuture<ExportResult> exportReport(Long reportId);
}
```

동일 클래스에 동기·비동기 버전을 함께 공개해야 하면 `exportReportAsync`처럼 구분할 수 있다. 이는 Spring 적용을 위한 예외다. 이름에 `Async`를 붙이는 것만으로 비동기 실행이 되지는 않는다.

작업 접수와 실제 완료가 다른 경우에는 반환 타입과 Javadoc으로 완료 시점을 명시한다.

## 7. 타입 이름과 화면 이름

타입 이름의 접미사는 역할과 위치를 함께 나타낸다. 이 절은 Spring Data·Google·Azure 지침에서 온 것이 아니라 이 저장소의 적용 규칙이다. 위치와 근거는 [백엔드 지침의 하위 패키지 표](../../../backend/AGENTS.md#계층-안의-하위-패키지)를 따른다. 아래 위치는 모두 영역(`domain/<모듈>/<영역>`) 아래의 경로다.

| 접미사 | 뜻 | 위치 |
| --- | --- | --- |
| `*Request` | HTTP 요청 DTO | `presentation/dto` |
| `*ServiceRequest` | 서비스 입력. 요청 DTO의 `toServiceRequest()`가 만든다 | `application/dto/request` |
| `*Response` | 사용 사례 결과 DTO. 그대로 응답 본문이 된다 | `application/dto/response` |
| `*QueryRepository` | DB를 읽기만 하는 조회 객체 | interface는 `application` 루트, 구현은 `infrastructure` |
| `*Repository` | 애그리거트를 저장하고 복원하는 Repository. Spring Data Repository도 여기에 든다 | `infrastructure` |
| `*Dao` | 애그리거트가 아닌 표의 행을 직접 SQL로 읽고 쓰는 객체 | `infrastructure` |
| `*Writer` | 쓰기를 드러낸 기존 이름. 계약을 interface로 두면 구현은 `Jdbc*Writer` | interface는 `application` 루트, 구현은 `infrastructure`. interface가 없으면 `infrastructure` |
| `*Port` | 다른 모듈이 구현하는 계약. DB를 읽기만 하는 계약은 `*QueryRepository`로 둔다 | interface는 쓰는 모듈의 `application` 루트, 구현은 다른 모듈의 기존 서비스 |
| `*QueryService` | 조회 서비스. 한 업무의 조회와 변경 서비스를 나눌 때 조회 쪽에만 붙인다 | `application` 루트 |
| `*Assembler` | 입력을 모두 매개변수로 받아 다른 모양(보통 응답 DTO)으로 바꾸는 static 변환. DB·다른 서비스를 부르지 않는다 | `application` 루트 |
| `*Api` | HTTP 계약과 OpenAPI 문서를 담은 interface | `presentation/api` |
| `*Examples` | OpenAPI 예시 문자열 상수 | `presentation/api` |

위 표의 application·presentation 위치는 업무 묶음 한 단계 아래에서도 동일하게 적용한다. 예를 들어 조회 계약은 `application/document`, 응답은 `application/document/dto/response`, HTTP 계약은 `presentation/document/api`에 둘 수 있다([ADR 0030](../../../backend/docs/adr/0030-aggregate-aware-subpackages.md)).

- `application`에서 `Request`로 끝나는 타입은 모두 `ServiceRequest`로 끝난다. HTTP 요청 DTO와 이름으로 구분한다.
- `presentation`에는 `Response`로 끝나는 타입을 두지 않는다.
- 조회 계약의 구현은 기존처럼 `Jdbc`를 앞에 붙인다: `NoticeQueryRepository`의 구현은 `JdbcNoticeQueryRepository`.
- 저장 객체는 무엇을 저장하는지로 접미사를 고른다. 루트가 있는 애그리거트면 `*Repository`(`SavedPlacesRepository`), 루트 없이 행을 쓰면 `*Dao`(`PushDeviceDao`)다. 새 `*Writer`는 쓰기 계약을 `application`에 interface로 둘 때만 만든다. 근거는 [ADR 0027](../../../backend/docs/adr/0027-area-packages-in-modules.md)이다.
- member 모듈 안의 도메인 타입에는 `Member` 접두사를 붙이지 않는다(`SavedPlace`, `SavedPlaceNotFoundException`). 다른 모듈에 내보내는 타입에만 붙인다(`MemberProfileQueryService`).
- 조회와 변경을 나누지 않은 서비스는 `*Service`로 둔다. 조회만 하는 서비스라도 짝이 되는 변경 서비스가 없으면 `*QueryService`로 바꾸지 않는다.
- `*Assembler`는 생성자를 막고 static 메서드만 두며 빈으로 등록하지 않는다. 같은 입력이면 같은 결과를 내므로 mock 없이 값으로 테스트한다. 조회 계약이나 다른 모듈의 서비스를 주입받아 흐름을 짜는 클래스는 `*Assembler`·`*Parts`가 아니라 `*Service`로 부른다(예: 기록에 연결된 공고를 읽는 `LinkedNoticeService`).
- `*QueryRepository` 타입의 필드와 생성자 매개변수는 `QueryRepository`로 끝낸다. 앞말은 타입 이름에서 클래스 안에서 자명한 말(모듈 이름 등)을 빼고 줄이되, 남은 말만으로 무엇을 읽는지 알 수 있게 한다. `query`·`reader`·`cards`처럼 무엇을 읽는지 드러나지 않거나 화면 이름인 말은 쓰지 않는다.

  | 타입 | 필드 | 줄인 이유 |
  | --- | --- | --- |
  | `ApplicationRecordQueryRepository` | `recordQueryRepository` | housingapplication 안에서 "기록"은 신청 기록이다 |
  | `NoticeTrackQueryRepository` | `trackQueryRepository` | 신청 구분은 공고에만 있다 |
  | `NoticeListQueryRepository` | `noticeListQueryRepository` | `list`만 남기면 무엇의 목록인지 사라진다 |
  | `NoticeQueryRepository` | `noticeQueryRepository` | 더 줄일 말이 없다 |
- `*Port`는 쓰는 모듈의 필요로 이름 짓고 결과 타입은 계약 안에 중첩 record로 둔다(예: `NoticeJudgmentPort.Judgment`). 구현하는 서비스는 자기 이름을 유지한다. `*Impl`과 interface로 된 `*Service`는 쓰지 않는다. 근거는 [ADR 0017](../../../backend/docs/adr/0017-notice-module-order-violations.md)이다.

`presentation` 밖(`application`·`domain`·`infrastructure`)의 타입과 메서드 이름에는 화면 이름(Home 등)을 쓰지 않는다. 어느 화면이 쓰는지가 아니라 하는 일로 이름을 짓는다. 예를 들어 홈 화면에 보여 줄 공고 건수를 세는 서비스라면 이름에 홈이 아니라 공고 건수를 쓴다. 화면이 바뀌거나 다른 화면이 같은 기능을 쓰면 이름이 틀리게 되기 때문이다. Controller와 `*Api`는 화면 단위로 나눌 수 있으므로 화면 이름을 써도 된다. 이 규칙은 테스트로 검사하지 않는다.

## 참고 및 적용 기준

**우선순위:** Spring Data의 실제 메서드·쿼리 문법·반환 계약을 우선한다. Google·Azure 지침은 충돌하지 않는 이름·동작 원칙에 사용한다. Service의 필수 조회 구분 등 애플리케이션 선택은 Spring Data의 강제 규칙과 구분한다.

- [Spring Data Repository 기본 계약](https://docs.spring.io/spring-data/jpa/reference/repositories/core-concepts.html): `save`, `findById`, `findAll`, `existsById`, `count` 등 기본 이름을 유지한다.
- [Spring Data 쿼리 키워드](https://docs.spring.io/spring-data/jpa/reference/repositories/query-keywords-reference.html), [쿼리 메서드 해석](https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html): 존재 확인은 `exists…By`, 목록도 `find…By`. `delete…By`와 `remove…By`는 삭제 문법이다. `By`와 조건 표현은 프레임워크 규칙을 따른다.
- [Spring Data 조회 반환 타입](https://docs.spring.io/spring-data/jpa/reference/repositories/query-return-types-reference.html), [부재·null 처리](https://docs.spring.io/spring-data/jpa/reference/repositories/null-handling.html): 부재는 반환 타입·null 허용 계약으로 판단한다. `Optional`, 빈 컬렉션, `Page`·`Slice` 등을 사용하고 `get` / `find` 접두사만으로 동작을 단정하지 않는다.
- [Spring Data JPA 저장 동작](https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html), [CrudRepository API](https://docs.spring.io/spring-data/commons/docs/current/api/org/springframework/data/repository/CrudRepository.html): `save`의 저장 계약과 `deleteById`의 대상 부재 처리를 따른다.
- [Spring 비동기 실행](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/scheduling/annotation/Async.html): 사용하는 실행 방식에 맞는 반환 타입과 설정을 따른다.
- [Google AIP-190](https://google.aip.dev/190): 명확한 이름, 일관된 용어, 동사 + 대상. API 정의의 `UpperCamelCase`를 Java 메서드에 적용하지 않는다.
- [Google AIP-136](https://google.aip.dev/136): 표준 작업 우선, 구체적인 업무 동작. RPC의 전치사·비동기 이름 규칙은 Java/Spring 문맥에 맞춰 적용한다.
- [Azure General API Design](https://azure.github.io/azure-sdk/general_design.html): 생성·변경 동사의 의미와 도메인의 컬렉션 조작 구분을 참고한다. Repository 삭제 문법·계약은 Spring Data를 따른다.
- [Azure Java Guidelines](https://azure.github.io/azure-sdk/java_introduction.html): Java 어휘·약어·JavaBean 접근자와 `add`의 의미를 참고한다. 존재 확인의 후행 `Exists`, 목록의 `list`, 단건 부재의 `null`은 이 문서의 기본 규칙으로 채택하지 않고 Spring Data의 어휘·계약을 우선한다.
