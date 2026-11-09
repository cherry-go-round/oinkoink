# ADR 0017: 앞 순서 모듈이 뒤 모듈의 정보를 쓸 때는 Port로 받고, 뒤 모듈의 기능은 그 모듈로 옮긴다

- 상태: Accepted
- 날짜: 2026-11-09
- 관련 티켓: S15P31A303-443(S15P31A303-435를 합침)
- 대체 관계: 없음. [ADR 0001](0001-python-judgment-client.md)(Python 판정 Client를 직접 쓴다)은 그대로 둔다

## 배경

S15P31A303-426에서 모듈 순서(`member`·`notice` → `judgment` → `housingapplication` → `preparation`)를 테스트로 강제했다. 이 순서를 어기는 참조는 `notice`에만 있었고 79줄을 동결해 두었다. 그 결과 `notice`와 `judgment`, `notice`와 `housingapplication`이 서로 참조하는 순환이 남아 있었다.

결정할 때 코드에서 확인한 내용이다(ec60586c 기준).

| 확인한 것 | 결과 |
| --- | --- |
| 순서를 거스르는 main 파일 | `notice`의 7개뿐. 나머지 모듈 사이 참조는 모두 순서를 따른다 |
| 반대 방향 참조 | `judgment` → `notice` 13개 파일, `housingapplication` → `notice` 7개, `preparation` → `notice` 4개. 순서를 뒤집을 수 없다 |
| 판정 계약 DTO가 `notice`까지 오는 곳 | 동결 79줄 중 15줄. `NoticeListService`·`NoticePageAssembler`가 Python 계약의 `TrackSummary`·`NoticeResult`·`ScopeUnit`을 직접 읽었다 |
| 위반한 기능 | A11·A13 목록의 판정 61줄, A17 임대조건 해당 여부 12줄, A21 홈 공고 일정 3줄, B8 신청 기록용 공고 검색 3줄 |

순환 때문에 Python 판정 계약이 바뀌면 `notice`의 코드와 테스트도 바뀌었고, `notice`에서 이름을 바꿀 때마다 동결 목록을 다시 적어야 했다.

## 결정

기준은 "그 기능의 주인이 누구인가"다.

- 공고 기능에 회원별 값 한 칸이 얹힌 것이면, 공고 모듈이 interface를 두고 뒤 모듈이 구현한다(의존성 역전).
- 뒤 모듈의 기능이면 그 모듈로 옮긴다. 뒤 모듈은 원래 공고 모듈을 참조할 수 있으므로 interface가 필요 없다.

| 기능 | 방식 | 위치 |
| --- | --- | --- |
| A11·A13 목록의 판정 | 의존성 역전 | `notice.application.NoticeJudgmentPort`, 구현은 `judgment`의 `NoticeJudgmentService` |
| A17 임대조건 해당 여부 | 의존성 역전 | `notice.application.RentApplicabilityPort`, 구현은 `judgment`의 `RentApplicabilityService` |
| A21 공고 일정 | 의존성 역전 | 조회 계약 `ActiveApplicationNoticeQueryRepository`를 `notice.application`으로 옮김. 구현은 `housingapplication`에 남는다 |
| B8 신청 기록용 공고 검색 | 이동 | Controller·Api·Service·응답을 `housingapplication`으로 옮김. 검색 SQL은 `notice`의 조회 계약으로 남는다 |

이름은 아래처럼 정한다.

- 다른 모듈이 구현하는 계약은 `*Port`로 부른다. DB를 읽기만 하는 계약은 구현이 다른 모듈에 있어도 `*QueryRepository`다.
- interface는 쓰는 모듈의 필요로 이름 짓고 결과 타입을 계약 안에 둔다. 판정 결과는 공고 모듈의 타입으로 옮겨 담아 넘기므로 Python 계약 DTO가 공고 모듈에 오지 않는다.
- 구현은 뒤 모듈의 기존 서비스가 `implements`하고 이름을 바꾸지 않는다. `*Impl`이나 interface로 된 `*Service`는 쓰지 않는다.

## 검토한 대안과 이유

| 안 | 내용 | 고르지 않은 이유 |
| --- | --- | --- |
| 네 기능 모두 뒤 모듈로 옮긴다 | 목록·임대조건·일정 조립을 `judgment`·`housingapplication`에 둔다 | 목록 서비스 471줄 대부분이 후보 조회·지역 필터·정렬·페이지다. 공고 기능 전체가 뒤 모듈로 간다 |
| B8도 의존성 역전으로 푼다 | 기록 수 계약을 공고 모듈로 옮긴다 | URL(`/api/me/housing-applications/notice-search`)·OpenAPI 태그·이름이 모두 신청 기록 기능이다. 옮기면 interface가 필요 없다 |
| 새 조합 패키지를 둔다 | 공고와 판정을 합치는 모듈 밖 패키지 | 모듈 순서 밖 위치와 배치 규칙을 새로 정해야 한다 |
| 도메인 이벤트 | 이벤트로 방향을 끊는다 | 목록을 만드는 도중에 판정 값을 받아야 하는 조회라 맞지 않는다 |
| FE가 목록과 판정을 따로 받아 합친다 | 공고 API에서 판정을 뺀다 | 공개 API가 바뀐다. 결과 필터는 판정 뒤에 총건수와 페이지를 정한다 |
| `*Service` interface + `*ServiceImpl` | Spring에서 흔한 이름 | 이 저장소의 `*Service`는 모두 interface 없는 구현이다. 판정 모듈에 같은 이름의 클래스가 이미 있어 이름이 겹친다 |
| `*Finder` | 하는 일로 짓는다(`FileUrlSigner`와 같은 방식) | 뜻은 맞다. 나중에 판정 모듈의 Python 경계에 포트를 둘 때 같은 말을 쓰려고 `*Port`를 골랐다 |

외부 자료(2026-11-09에 읽어 확인):

- [Acyclic dependencies principle](https://en.wikipedia.org/wiki/Acyclic_dependencies_principle): 패키지 의존 그래프에 순환이 없어야 하고, 끊는 흔한 방법으로 DIP 적용과 새 패키지 만들기를 든다.
- 조영호 「우아한 객체지향」(2019 우아한테크세미나) 정리 글([gist](https://gist.github.com/ksundong/0ac48bb80d49813235ec789cb6afea58)): 패키지 순환을 중간 객체·의존성 역전·로직 옮기기·도메인 이벤트·새 패키지로 끊고, 상황에 따라 고른다. 슬라이드 본문은 읽지 못했다.
- Cockburn의 [Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture/): 포트는 기술이 아니라 대화의 목적으로 이름 짓는다.
- Fowler의 [Role Interface](https://martinfowler.com/bliki/RoleInterface.html): interface는 쓰는 쪽이 무엇을 필요로 하는지에서 출발한다.
- `Impl` 접미사는 [Spring Data](https://docs.spring.io/spring-data/commons/reference/repositories/custom-implementations.html)에서 구현을 찾는 장치이고, [Adam Bien](https://www.adam-bien.com/roller/abien/entry/service_s_new_serviceimpl_why)은 하나뿐인 구현에 붙는 `ServiceImpl`을 군더더기로 본다. 이름에 관한 공식 표준은 없다.

## 결과

- 공고 모듈은 판정·신청 모듈을 참조하지 않는다. 동결 목록과 `-PrefreezeArchRules`를 지웠고, 순서 규칙은 위반이 생기면 바로 실패한다.
- 판정 모듈이 목록 판정을 공고 모듈의 타입으로 옮겨 담는다. 순위 계산처럼 Python 계약을 해석하는 일은 판정 모듈에 있다. 목록 전용이던 판정 쪽 결과 타입 `NoticeJudgmentSummary`는 지웠다.
- 같은 모양의 `MissingField`가 `judgment`(A3)와 `notice`(A17)에 하나씩 있다.
- 헥사고날 패키지 구조를 들인 것은 아니다. `*Port`는 다른 모듈이 구현하는 계약에만 쓴다.

## 재검토 조건

- 판정 모듈의 Python 경계에 포트를 둘지 다시 정할 때([ADR 0001](0001-python-judgment-client.md)의 재검토 조건). 그때 `*Port`의 범위를 넓힐지 함께 정한다.
- 앞 순서 모듈에 `*Port`가 늘어 같은 뒤 모듈의 정보를 여러 계약으로 받게 될 때.
- 모듈 순서를 바꾸거나 모듈을 나눌 때.
