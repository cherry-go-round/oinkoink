# ADR 0009: 회원 프로필을 카탈로그 항목별 칼럼으로 저장

- 상태: Accepted
- 날짜: 2026-11-04
- 관련 티켓: [S15P31A303-281](https://ssafy.atlassian.net/browse/S15P31A303-281)
- 대체 관계: 없음. 첫 스키마(-228)의 `member.profile_json` 설계를 대신한다

## 배경

판정에 쓰는 사용자 조건은 컬럼 카탈로그 확정본(11/04, 200개)으로 정해졌다. 모든 항목은 값과 응답 상태(`ANSWERED`·`NOT_APPLICABLE`·`UNKNOWN`·`NOT_ANSWERED`)를 함께 저장해야 한다. 첫 스키마는 `member.profile_json` 한 칸에 이 값을 담도록 만들어졌지만, Java 코드는 아직 이 칸을 쓰지 않아 저장 방식을 바꾸는 비용이 작다. 프로필 값으로 회원을 검색하는 기능은 없다. 판정은 회원 한 명의 프로필을 통째로 읽어 판정 API에 보낸다.

## 결정

회원 행(`member`)에는 계정·동의·입력 버전·온보딩 완료 시각만 남긴다. 프로필 본인 항목은 카탈로그 절마다 나눈 1:1 표 3개에 저장한다. 표는 `member_profile_basic`(온보딩 29), `member_profile_extra`(추가 정보 36, 2-4 확정 7개 포함), `member_profile_checklist`(대상 체크리스트 49)다. 항목 하나마다 값 칼럼과 `{칼럼}_state` 칼럼을 둔다. 자녀·세대원은 `member_household_person` 한 표에 사람마다 한 행(`person_type` CHILD/MEMBER)으로 둔다. 공고 전용 답은 기존 `notice_specific_response`에 둔다. 계산·결격·안내 항목은 저장하지 않는다.

- 칼럼 이름은 카탈로그 컬럼명과 같게 쓴다. 예외는 두 가지다.
  - `co_registered_counts`는 인원 4칸으로 나눈다.
  - `children[]`·`household_members`는 `member_household_person` 행으로 둔다.
- 상태는 도메인 `housing.answer_state`로 둔다. DB CHECK로 다음을 막는다.
  - 값과 상태가 맞지 않는 저장(값이 있으면 ANSWERED, 목록의 NOT_APPLICABLE은 빈 배열)
  - 허용하지 않는 코드
  - 음수 금액
  - 자녀 전용 칸을 세대원 행에 저장하는 것
- 노출 조건에 따른 후속 상태 다시 계산은 앱(`OnboardingProfile`)이 한다.
- 출처는 표마다 `notice_answered_keys` 배열 한 칸에 담는다.
- 금액 4개에는 입력일 칼럼(`_as_of`)을 둔다.
- 새 표가 바뀌면 트리거가 `member.profile_updated_at`을 갱신한다.
- 표를 읽고 쓰는 코드는 JPA 엔티티 대신 카탈로그 키를 칼럼 이름으로 쓰는 JDBC 저장소(`MemberProfileRepository`)로 둔다. 항목이 100개가 넘어 엔티티 필드·`@AttributeOverride`를 반복하면 카탈로그와 같은 목록을 한 번 더 손으로 맞춰야 하기 때문이다. 카탈로그 ↔ 칼럼 대응은 테스트가 확인한다.

## 검토한 대안과 이유

- **A. JSON 한 칸(`profile_json`)**: 항목 추가에 DDL이 필요 없다. 하지만 DB가 내용을 검사하지 않고, 질문 하나를 저장해도 문서 전체를 고쳐 쓴다.
- **B2. 항목 1개 = 행 1개(EAV)**: 값 칸 하나에 모든 타입이 들어가 타입·필수·코드 검사를 DB가 하지 못한다. 인덱스가 필요 없다면 JSON보다 나은 점이 없다고 판단했다.
- **한 표에 모든 칼럼**: 값과 상태 칼럼이 230개를 넘어 DB에서 보기 어렵다. 그래서 카탈로그 절과 같은 단위로 나눴다.
- **절별 JPA 상속(JOINED)·PostgreSQL INHERITS**: 프로필 절은 「종류」가 아니라 「부분」이라 상속이 맞지 않는다. INHERITS는 제약이 상속되지 않는다.
- **JPA `@Embeddable` 값 객체 매핑(인계서 4.10 제안)**: 타입 안전하다. 하지만 114개 항목마다 필드와 칼럼 이름 두 개를 적어야 하고, 저장·조회 코드가 결국 카탈로그 키로 돌아야 한다. 그래서 이번에는 JDBC로 두었다. 다른 모듈이 프로필 엔티티를 직접 써야 하면 다시 검토한다.

## 결과

- **이점**: DB가 값·상태 일치를 막아 저장 경로가 늘어도 잘못된 조합이 들어가지 않는다. SQL로 바로 읽기 쉽다.
- **비용**
  - 카탈로그 항목이 늘거나 타입이 바뀌면 마이그레이션이 필요하다. 머지된 파일은 고칠 수 없어 `ALTER` 파일이 쌓인다.
  - 추가 정보·체크리스트 칼럼 타입은 카탈로그에 없어 인계서의 제안 타입으로 만들었다(2-4 7개는 이름으로 정함). 코드 칼럼의 허용 값 CHECK는 아직 없다.
  - JDBC 저장소는 칼럼 이름을 문자열로 조립하므로, 카탈로그와 마이그레이션이 어긋나면 실행 중에 실패한다. 테스트가 이를 막는다.
  - `profile_json`과 그 CHECK는 남아 있다. 제거는 판정 입력 전환(-402)과 순서를 맞춰 새 마이그레이션으로 한다.

- 세대원(MEMBER) 행을 언제 만드는지는 [ADR 0012](0012-household-member-rows-from-onboarding-counts.md)이 정한다(-455).

## 재검토 조건

- 공고 전용이 아닌 회원 항목이 자주 늘어 마이그레이션이 운영 부담이 될 때
- 프로필 값으로 회원을 검색하거나 집계하는 기능이 생길 때
- 다른 모듈이 프로필을 엔티티로 다뤄야 할 때

## 참고 자료

- 「사용자 프로필 저장 구조 결정 (B1: RDB 칼럼)」 인계서(2026-11-04), 시각 자료 https://claude.ai/artifact/5dpyzMvH77earHPHST3hLh
- 노션 「컬럼 카탈로그 상세 정리본」 확정본 https://app.notion.com/p/40e78fbcb24780e8af88cd29cc4473f8
- [PostgreSQL JSON Types](https://www.postgresql.org/docs/current/datatype-json.html)
