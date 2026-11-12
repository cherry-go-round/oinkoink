# ADR 0015: DB 읽기 전용 조회는 JdbcClient 기반 QueryRepository로 두고 interface로 제공한다

- 상태: Accepted
- 날짜: 2026-11-06
- 관련 티켓: S15P31A303-436
- 대체 관계: 없음

## 배경

화면용 조회는 `JdbcClient`로 SQL을 직접 실행한다. 조회 객체의 이름은 `*Query`, `*Reader`로 섞여 있었고, 일부만 application에 interface가 있었다.

- JPA Entity는 4개이고 연관관계 매핑이 없다.
- 공고 관련 테이블은 Python 적재 작업이 쓰고 backend 계정은 읽기만 한다. 이 테이블에는 Entity가 없다.
- 조회 대부분은 여러 테이블을 조인하거나 집계해 결과 DTO를 바로 만든다.

조회에 JPA를 쓸지, 조회 객체를 무엇으로 부를지, interface를 둘지를 정해야 했다.

## 결정

- DB를 읽기만 하는 조회는 `JdbcClient`를 유지한다.
- 조회 객체의 이름은 `*QueryRepository`다.
- application 루트에 interface를 두고 `infrastructure`가 구현한다. 다른 모듈이 쓰는지와 상관없이 모든 조회 객체에 적용한다.
- 저장용 Repository(JPA Repository, 쓰기를 하는 `JdbcClient` Repository)는 대상이 아니다.
- `*QueryService`는 한 업무의 조회 서비스와 변경 서비스를 나눌 때 조회 쪽에만 붙인다.

## 검토한 대안과 이유

| 안 | 내용 | 고르지 않은 이유 |
| --- | --- | --- |
| JPA `@Query`로 전환한다 | 조회를 Spring Data JPA Repository로 옮긴다 | 공고 테이블에 Entity가 없어 조회만을 위해 Entity와 연관관계를 새로 매핑해야 한다. 조인·집계 결과를 DTO로 받는 조회는 SQL이 더 직접적이다 |
| QueryDSL을 도입한다 | 타입 안전한 조회 코드를 쓴다 | Entity 매핑이 전제라 위와 같은 비용이 든다. 의존성과 빌드 설정이 늘어난다 |
| 다른 모듈이 쓸 때만 interface를 둔다 | 모듈 안에서만 쓰는 조회는 구체 클래스를 주입한다 | 조회 객체마다 판단해야 하고, 쓰는 모듈이 늘면 형태를 바꿔야 한다. 한 가지 형태로 통일한다 |

의존 규칙은 application이 `infrastructure`를 참조하는 것을 막지 않는다. 따라서 interface는 규칙을 지키려는 장치가 아니라 조회 객체의 형태를 하나로 맞추는 선택이다.

이름은 화면용 조회를 `OrderQueryRepository`, `OrderQueryService`로 나누는 예를 따랐다. `backend/AGENTS.md`는 DDD 적용이 CQRS 도입을 뜻하지 않는다고 적고 있다. 이 결정도 저장소나 모델을 읽기·쓰기로 나누는 것이 아니라 이름과 위치를 맞추는 것이다.

## 결과

- 조회 객체의 이름과 위치가 모든 모듈에서 같아진다. 서비스 테스트는 조회 계약의 가짜 구현을 쓸 수 있다.
- 조회 계약은 작성 시점 기준 약 12개다(`housingapplication` 6, `notice` 5, `judgment` 1). 구현이 하나뿐인 interface가 생긴다. `backend/AGENTS.md`의 "계층을 채우기 위한 인터페이스를 만들지 않는다"에 조회 계약을 예외로 적는다.
- 조회 계약은 수가 적어 전용 패키지를 두지 않고 application 루트에 둔다.
- SQL은 컴파일 시점에 검사되지 않는다. 조회별 통합 테스트로 확인한다.
- 위치와 구현 관계는 [패키지 배치 테스트](../../src/test/java/com/oinkoink/architecture/PackagePlacementRulesTest.java)가 검사한다.

## 재검토 조건

- backend가 공고 테이블을 쓰게 되어 Entity를 매핑할 때
- 조회 계약이 늘어 application 루트에서 서비스와 구분하기 어려워질 때
- 저장용 Repository에도 interface가 필요해질 때

## 참고 자료

- 김영한, 「실전! 스프링 부트와 JPA 활용2」: 화면용 조회를 `*QueryRepository`, `*QueryService`로 나누는 이름
- [ADR 0001](0001-python-judgment-client.md): 구현이 하나인 외부 연동에 interface를 두지 않은 결정. 이 ADR은 조회 객체에만 적용한다
