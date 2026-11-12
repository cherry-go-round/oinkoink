# ADR 0028: 프로필 쓰기는 루트 Profile과 저장 진입점 하나를 거친다

- 상태: Accepted
- 날짜: 2026-11-12
- 관련 티켓: S15P31A303-675
- 대체 관계: 없음. [ADR 0027](0027-area-packages-in-modules.md)이 남긴 "프로필 영역에는 아직 루트 클래스가 없다"를 푼다. 저장 모양은 [ADR 0009](0009-member-profile-column-storage.md), 세대원 행은 [ADR 0012](0012-household-member-rows-from-onboarding-counts.md), 시점별 값은 [ADR 0020](0020-member-profile-fact-history.md)을 그대로 따른다

## 배경

프로필을 바꾸는 서비스가 저장 객체의 메서드를 골라 부르며 순서와 규칙을 직접 챙겼다. 코드에서 확인한 사실(S15P31A303-675 계획서):

- 온보딩 단계 저장은 본인 표 저장, 시점별 값 기록, 세대원 행 맞추기, 자녀 갱신을 차례로 부르고 호출자가 입력 버전을 올렸다.
- 같은 조합이 `OnboardingService`, `ProfileAnswerWriter`, `HouseholdMemberService`(메서드 4개)에 따로 있었다. 입력 버전을 올리는 곳이 여섯, 시점별 값을 남기는 곳이 둘이었다.
- 새 쓰기 경로가 시점별 값이나 입력 버전을 빠뜨려도 컴파일과 테스트에서 드러나지 않았다.
- 규칙 계산은 이미 저장소를 모르는 타입(`OnboardingProfile`, `OnboardingMemberSlots`, `ChildListChange`, `FollowUpStates`, `FactHistory`)에 있었다. 빠진 것은 이들을 엮는 루트와 하나뿐인 저장 길이다.
- 입력 버전은 회원 애그리거트의 값이다([애그리거트 구조](../애그리거트구조.mmd)). 신청 기록 쪽도 저장 객체가 아니라 `HousingApplicationRecordService`가 올린다.

## 결정

- 도메인 객체 `Profile`을 프로필 애그리거트의 루트로 둔다. 본인 답(프로필 표 3개), 자녀·세대원(`ProfilePerson`), 공고 화면에서 답한 칸의 출처 키를 갖는다. 불변 값이고 변경 메서드는 새 `Profile`을 돌려준다. 저장소를 모른다.
- 프로필을 바꾸는 규칙은 모두 `Profile`의 메서드다: 온보딩 단계 반영, 내 정보의 추가 질문 칸 반영, 추가 질문 답, 세대원 카드 추가·수정·삭제, 자녀 추가.
- `ProfileRepository`가 프로필 애그리거트를 읽고 저장한다. `findByMemberId`와 `save` 둘만 공개한다.
  - 프로필 표 3개, 자녀·세대원 행, 시점별 값 표에 쓰는 SQL은 이 클래스에만 있다. 애그리거트를 복원하는 읽기 SQL도 이 클래스가 갖는다.
  - `save(memberId, before, after, today)`는 두 객체를 견주어 바뀐 칸·출처 키·사람 행만 쓴다.
  - 이력 대상 칸이 바뀌었으면 시점별 값을 남긴다. 칸의 마지막 이력 행은 그때만 읽는다.
  - 답이나 사람 행의 값이 바뀌었는지를 돌려준다. 입력 버전은 올리지 않는다.
- 애플리케이션 서비스 `ProfileSaveService`가 `ProfileRepository.save`를 부르고, 값이 바뀌었으면 `MemberInputVersionService`로 입력 버전을 한 번 올린다. 프로필을 바꾸는 서비스는 저장할 때 이 서비스만 쓴다.
- 기존 `MemberProfileDao`, `HouseholdMemberDao`, `MemberFactHistoryDao`는 없앤다. 화면·판정용 읽기는 조회 계약 `ProfileQueryRepository`(application의 interface)와 구현 `JdbcProfileQueryRepository`로 옮긴다([ADR 0015](0015-query-repository-with-jdbc.md)). 조회 서비스(`ProfileQueryService`, `MemberProfileQueryService`, `ProfileChangePreviewService`)와 `HouseholdMemberService`의 조회가 이 계약으로 읽는다.
- 행을 답으로 바꾸는 칼럼 대응(본인 표의 카탈로그 칸, 사람 행의 칸 목록, 시점별 값의 JSON)은 `ProfileRowMapper` 한곳에 두고 `ProfileRepository`와 `JdbcProfileQueryRepository`가 함께 쓴다. SQL은 실행하지 않는다.
- `findByMemberId`는 늘 본인 표 3개와 사람 행 전부를 읽는다(SELECT 4번). 경로별 부분 읽기는 두지 않는다.
- 새로 더한 사람은 `Profile` 안에서 id가 없고 `save`가 행을 만든다. 서비스는 저장 후 다시 읽어 응답을 만든다.
- 온보딩 완료 시각(`member.profile_completed_at`)은 `member` 표의 칸이고 답·입력 버전과 무관해 `save` 밖에 둔다(`OnboardingCompletionDao.saveOnboardingCompleted`).
- housingapplication이 입력 버전을 올리는 경로는 바꾸지 않는다.
- DB 스키마와 공개 API는 바꾸지 않는다.

## 검토한 대안과 이유

- `ProfileRepository.save`가 입력 버전까지 올리기: 처음 구현이었다. 프로필 저장소가 회원 애그리거트의 값을 바꾸고, `infrastructure`가 `application`의 서비스를 부르게 된다. Repository는 애그리거트 하나를 저장하고 여러 애그리거트에 걸친 일은 애플리케이션 계층이 조율한다는 설명(아래 Microsoft, Vernon)과 신청 기록의 전례에 맞춰 애플리케이션 서비스로 옮겼다. 대신 서비스가 `ProfileSaveService`를 건너뛰면 입력 버전이 빠진다.
- `ProfileRepository.save`가 DAO의 쓰기 메서드를 부르기(쓰기 메서드는 패키지 전용): 처음 구현이었다. 기존 SQL을 덜 옮기지만 Repository 아래에 DAO 계층이 하나 더 생긴다. 이 저장소에서 `*Repository`와 `*Dao`는 위아래가 아니라 저장 대상에 따른 구분이고(ADR 0027), 프로필 표는 애그리거트의 표이므로 쓰는 SQL을 Repository에 두었다.
- 쓰기 SQL만 `ProfileRepository`로 옮기고 읽기는 DAO에 두기(`ProfileRepository`가 읽을 때 DAO를 부른다): 두 번째 구현이었다. Repository가 DAO를 부르는 단계가 읽기에 남고, 읽기만 하는 객체가 `*Dao`라는 이름으로 남아 ADR 0015·0027의 이름 규칙과 어긋난다.
- 화면·판정용 읽기까지 `ProfileRepository`의 공개 메서드로 두기: 저장소의 공개 메서드가 `findByMemberId`·`save` 둘에서 아홉으로 늘고, 조회 객체는 `*QueryRepository`로 둔다는 ADR 0015와 어긋난다.
- 칼럼 대응을 `ProfileRepository`와 조회 구현에 각각 두기: 본인 표 칸 100여 개와 사람 행 칸 목록의 대응이 두 곳에 생겨 한쪽만 고치는 실수가 가능하다.
- 칸의 마지막 이력 행을 `Profile`에 싣기: 이력 표는 프로필의 현재 상태가 아니고, 이력 대상 칸이 바뀌지 않는 저장에도 SELECT가 하나 는다.
- 경로마다 필요한 부분만 읽기: 읽기 메서드와 `Profile`의 모양이 경로 수만큼 늘고, 덜 읽은 객체로 다른 규칙을 부르는 실수를 막을 수 없다.
- `HouseholdPerson`의 id를 null 허용으로 바꿔 `Profile`의 사람으로 쓰기: judgment가 이 타입을 `long` id로 널리 읽고 있어 읽기 쪽 전부에 null 처리가 번진다. 저장 전 사람을 담는 `ProfilePerson`을 따로 둔다.
- `Profile`이 읽은 때의 상태를 기억해 `save(profile)`만 받기: 호출부는 짧아지지만 객체가 불변이 아니게 되고, 무엇과 견주는지가 호출부에서 보이지 않는다.

## 결과

- 새 쓰기 경로는 `Profile`에 메서드를 더하고 `ProfileSaveService.save`를 부르면 된다. 프로필 표에 쓰는 SQL이 `ProfileRepository`의 private 메서드라 서비스가 표를 직접 쓸 수 없고, 시점별 값을 빠뜨릴 수 없다.
- 입력 버전은 `ProfileSaveService`를 거쳐야 오른다. 서비스가 `ProfileRepository.save`를 직접 부르면 빠지며, 이를 막는 검사는 없다.
- 프로필 변경 규칙을 DB 없이 단위 테스트한다(`ProfileTest`).
- 쓰기 전 SELECT 수가 바뀐다. 세대원 수정·삭제·자녀 추가는 1번에서 4번, 세대원 추가는 0번에서 4번으로 늘고, 내 정보 수정은 최대 6번에서 4번으로 준다. 회원 한 명의 행은 수십 개 이하다.
- 이미 답한 추가 질문에 같은 답을 다시 보내면 아무 행도 쓰지 않는다. 전에는 출처 키를 같은 값으로 다시 써서 DB 트리거가 `member.profile_updated_at`을 바꿨다.
- 같은 사람 행을 가리키는 타입이 넷이 됐다(`ProfilePerson`, `HouseholdPerson`, `HouseholdMember`, `ChildProfile`). 뒤의 셋은 읽는 쪽의 모양이다.
- 프로필 영역의 저장 객체가 역할로 나뉜다: 애그리거트 저장·복원 `ProfileRepository`, 조회 `ProfileQueryRepository`, 회원 표의 완료 시각 `OnboardingCompletionDao`. 구현이 하나뿐인 interface가 하나 늘었다(ADR 0015가 받아들인 비용).
- 사람 행을 읽는 SQL이 `ProfileRepository`(출처·순서·출처 키 포함)와 `JdbcProfileQueryRepository`(칸만)에 하나씩 있다. 칼럼 대응은 `ProfileRowMapper`가 같게 유지한다.
- 같은 회원의 프로필을 두 요청이 함께 고치면 나중 저장이 자기가 읽은 상태와 견주어 쓴다. 잠금은 전에도 없었고 이 결정에서 더하지 않는다.

## 재검토 조건

- 같은 회원의 동시 저장으로 답이 덮이는 문제가 실제로 생길 때(회원 행 잠금이나 버전 비교를 `save`에 더한다).
- 사람 행이 크게 늘어 쓰기마다 전부 읽는 비용이 문제가 될 때.
- 조회 서비스도 `Profile`로 읽게 되어 조회 계약의 메서드가 쓰이지 않게 될 때(조회 계약을 줄이거나 없앤다).
- `ProfileSaveService`를 건너뛰어 입력 버전이 빠지는 일이 실제로 생길 때(아키텍처 테스트로 `ProfileRepository.save`의 호출자를 제한한다).

## 참고 자료

- [Eric Evans — Domain-Driven Design Reference](https://www.domainlanguage.com/ddd/reference/) "Aggregates", "Repositories"
- [Vaughn Vernon — Effective Aggregate Design](https://www.dddcommunity.org/library/vernon_2011/): 한 트랜잭션에서 애그리거트 하나를 바꾸는 것을 기본 원칙으로 둔다. 검색 결과의 발췌로 확인했다.
- [Microsoft Learn — Design the infrastructure persistence layer](https://learn.microsoft.com/en-us/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/infrastructure-persistence-layer-design): 애그리거트마다 Repository 하나를 두고 테이블마다 두지 않으며, DB를 갱신하는 통로는 Repository이고, 저장 시점은 애플리케이션 계층이 정한다. .NET의 프로젝트 구성이 아니라 이 원칙만 참고했다.

저장 전후 객체를 견주어 바뀐 것만 쓰는 방식, 입력 버전을 같은 트랜잭션에서 올리는 것, `ProfileSaveService`라는 단위는 위 자료에서 온 것이 아니라 이 저장소의 선택이다. Vernon의 원칙대로라면 회원 애그리거트의 변경은 따로 반영하지만, 입력 버전이 판정 기록 재사용 키라 저장과 어긋나면 안 되므로 같은 트랜잭션에 둔다.
