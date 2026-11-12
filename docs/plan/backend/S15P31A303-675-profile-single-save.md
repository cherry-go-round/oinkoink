# S15P31A303-675 — 프로필 쓰기를 Profile 객체와 저장 진입점 하나로 정리

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-675
- 브랜치: `refactor/S15P31A303-675-profile-single-save` (`origin/develop` d469cc17에서 분리, 선행 -674 머지 확인)
- 크기: 큼 (설계 결정, member·judgment 두 모듈)
- 완료 기준:
  - [ ] 도메인 객체 `Profile`이 본인 답·자녀·세대원을 갖고 변경 규칙을 계산한다. `OnboardingProfile`, `OnboardingMemberSlots`, `ChildListChange`의 계산을 엮는다. 저장소를 모르는 순수 계산이다
  - [ ] 프로필 저장소의 `save` 하나가 이전·새 상태를 비교해 바뀐 행만 쓴다. 시점별 값 기록도 여기서 한다. 입력 버전은 `save`를 감싼 `ProfileSaveService`가 올린다(변경: 티켓은 `save`가 올린다고 적었으나 결정 1로 바꿨다)
  - [ ] 프로필 테이블에 쓰는 공개 메서드가 `save` 하나다
  - [ ] `OnboardingService`, `ProfileAnswerWriter`, `HouseholdMemberService`, judgment의 `AdditionalQuestionService`가 이 진입점만 쓴다. 프로필을 바꾸는 서비스에서 `increaseInputVersion`과 `factHistoryWriter.record`를 직접 부르지 않는다
  - [ ] 입력 버전은 회원 소속으로 둔다. `ProfileSaveService`가 `MemberInputVersionService`로 올리고 housingapplication 경로는 건드리지 않는다(변경: 결정 1)
  - [ ] 세대원·자녀의 `personId`가 바뀌지 않고, 내용이 같은 저장에서 `member.profile_updated_at`이 바뀌지 않는다
  - [ ] `FactHistory`가 보는 "칸의 마지막 이력 행"을 `save` 안에서 읽는 방식을 유지할지 정한다 → 아래 결정 3
  - [ ] DB 스키마, API 응답, OpenAPI 문서 변화 없음
  - [ ] 전체 테스트 통과

## 왜 필요한가

프로필을 바꾸는 서비스가 저장소 메서드를 골라 부르며 순서와 규칙을 직접 챙긴다. 현재 쓰기 경로와 각 경로가 챙기는 일은 아래와 같다.

| 경로 | 쓰는 메서드 | 시점별 값 | 입력 버전 |
| --- | --- | --- | --- |
| 온보딩 단계 저장 (`OnboardingService.updateStepAnswers`) | `saveSection`, `matchOnboardingMembers`, `updateChildren` | 직접 호출 | 호출자가 올림 |
| 내 정보 영역 수정 (`saveProfileStep`) | 위 + `ProfileAnswerWriter.updateSelfAnswers` | 두 곳에서 호출 | 호출자가 올림 |
| 추가 질문 답 A23 (`ProfileAnswerWriter.saveQuestionAnswers`) | `updateAnswers`, `updatePersonAnswers` | 본인 칸만 호출 | 직접 올림 |
| 세대원 추가·수정·삭제, 자녀 추가 (`HouseholdMemberService`) | `saveManualMember`, `updateHouseholdMember`, `deleteHouseholdPersons`, `saveChild`, `saveSection` | 호출 없음 | 메서드 4개가 각각 올림 |

새 쓰기 경로가 시점별 값이나 입력 버전을 빠뜨려도 컴파일과 테스트에서 드러나지 않는다. 쓰기를 "읽기 → `Profile`이 계산 → `save`"로 고정해 빠뜨릴 수 없게 한다. 동작은 바꾸지 않는다(예외 한 가지는 결정 4).

## 설계 결정

1. **저장소 구조**(2026-11-12 사용자 확인으로 두 번 변경): `ProfileRepository`(신규, `member/profile/infrastructure`)가 `findByMemberId`와 `save`를 공개하고, 프로필 표·사람 행·시점별 값 표를 읽고 쓰는 SQL을 직접 갖는다. 기존 DAO 셋은 없애고, 화면·판정용 읽기는 조회 계약 `ProfileQueryRepository`(application interface)와 `JdbcProfileQueryRepository`(구현)로 옮긴다(ADR 0015). 행을 답으로 바꾸는 칼럼 대응은 둘이 `ProfileRowMapper`로 함께 쓴다. 입력 버전은 회원 애그리거트의 값이라 `save`가 올리지 않고, 애플리케이션 서비스 `ProfileSaveService`(신규)가 `save`를 부른 뒤 올린다. 프로필을 바꾸는 서비스는 저장할 때 `ProfileSaveService`만 쓴다. 버린 안: (가) SQL은 DAO에 두고 쓰기 메서드를 패키지 전용으로, 입력 버전은 `save`가 올림 (나) 쓰기 SQL만 `ProfileRepository`로 옮기고 읽기는 DAO에 둠. 근거는 ADR 0028에 적는다.
2. **읽는 범위**: `find`는 늘 본인 표 3개와 사람 행 전부를 읽는다(SELECT 4번, 모두 `member_id` 조건). 경로별 부분 읽기는 만들지 않는다. 쓰기 전 SELECT 수는 온보딩 단계 3→4, 내 정보 수정 최대 6→4, A23 4→4, 세대원 추가 0→4, 세대원 수정·삭제·자녀 추가 1→4다. 회원 한 명의 행은 수십 개 이하라 받아들인다.
3. **마지막 이력 행**: 지금처럼 `save` 안에서 읽는다. 이력 표는 프로필의 현재 상태가 아니고, 이력 대상 칸이 바뀐 저장에서만 읽으면 되기 때문이다. `Profile`에 싣으면 모든 쓰기에 SELECT가 하나 는다. 규칙 계산은 지금처럼 순수 함수 `FactHistory`가 한다.
4. **출처 키만 다시 넣는 저장**: A23에서 이미 답한 칸에 같은 답을 다시 보내면 지금은 출처 키(`notice_answered_keys`)를 같은 값으로 다시 UPDATE해 DB 트리거가 `profile_updated_at`을 바꾼다. `save`는 차이가 없으면 쓰지 않으므로 이 경우 `profile_updated_at`이 유지된다. 완료 기준 6과 같은 방향이며 응답·입력 버전은 그대로다. (구현 중 추가: 세대원 추가 A24에서 관계와 칸이 둘 다 잘못된 요청은 그대로 400이지만 메시지가 칸 쪽으로 바뀐다. 칸을 먼저 만들고 루트가 관계를 검사하기 때문이다. 동작 변화는 이 둘이다.)
5. **입력 버전 규칙**: 답·사람 행의 값이 바뀐 저장에서만 한 번 올린다. 출처 키만 바뀐 저장은 올리지 않는다(지금과 같다).
6. **새 사람 행의 id**: `Profile` 안에서 새 자녀·세대원은 id가 없고 `save`가 INSERT한다. 서비스는 지금처럼 저장 후 다시 읽어 응답을 만든다.
7. **MR**: 하나로 낸다. 중간 상태에서는 완료 기준 3·4가 깨져 있고, 같은 통합 테스트가 전 경로를 함께 검증하기 때문이다. 커밋은 도메인 → 저장소 → 서비스 전환 → 정리·문서로 나눈다.
8. **ADR**: 0028로 "프로필 쓰기는 루트 `Profile`과 저장 진입점 하나를 거친다"를 남긴다. 위 결정과 버린 대안을 적는다.

## 할 일 — 파일 단위

경로는 `backend/src/main/java/com/oinkoink/domain/` 기준이다.

도메인 (`member/profile/domain/`)

- `Profile.java` (신규): 본인 답(세 표를 합친 칸 → 답), 본인 표 출처 키, 사람 행 목록을 갖는 불변 루트. 변경 메서드는 새 `Profile`을 돌려준다.
  - `applyOnboardingStep(step, input, children, today)`: `OnboardingProfile.applyStep` → 관계별 인원에 세대원 행 맞추기(`OnboardingMemberSlots`) → 자녀 목록 맞추기(`ChildListChange`)
  - `applySelfAnswers(answers, today)`: 지금의 `ProfileAnswerWriter.updateSelfAnswers` 계산(입력일, `FollowUpStates.recompute`, 출처 키 빼기)
  - `applyQuestionAnswers(question, together, writes, today)`: 지금의 `ProfileAnswerWriter.saveScope` 계산
  - `addHouseholdMember`, `updateHouseholdMember`, `removeHouseholdMember`, `addChild`(4-1을 「예」로 바꾸는 규칙 포함)
  - 조회: 온보딩 이어하기 단계, 세대원 한 명 찾기
- `ProfilePerson.java` (신규): `Profile`이 갖는 자녀·세대원 한 사람. 출처·순서·출처 키를 담고, 새로 더한 사람은 id가 없다. (변경: 처음에는 `HouseholdPerson`의 id를 null 허용으로 바꾸려 했으나, judgment가 이 타입을 `long` id로 널리 읽어 따로 두었다.)
- `HouseholdMemberNotFoundException`, `HouseholdMemberNotDeletableException`: `application/exception`에서 `domain`으로 옮긴다. 루트가 던지는 예외이기 때문이다. (구현 중 추가)
- `OnboardingProfile`, `OnboardingMemberSlots`, `ChildListChange`, `FactHistory`: 계산은 그대로 두고 `Profile`이 부른다. 필요한 접근 범위만 맞춘다.

저장 (`member/profile/infrastructure/`)

- `ProfileRepository.java` (신규): `findByMemberId(memberId)`, `save(memberId, before, after, today)`. `save`는 본인 표는 바뀐 칸과 출처 키만, 사람 행은 추가·변경·삭제만 쓰고, `FactHistory`로 시점별 값을 남기고, 값이 바뀌었는지를 돌려준다. 쓰는 SQL은 이 클래스의 private 메서드다.
- `MemberProfileDao.java`, `HouseholdMemberDao.java`, `MemberFactHistoryDao.java`: 삭제. 쓰는 SQL과 애그리거트를 읽는 SQL은 `ProfileRepository`로, 화면·판정용 읽기는 `JdbcProfileQueryRepository`로, 칼럼 대응은 `ProfileRowMapper`로 옮긴다.
- `JdbcProfileQueryRepository.java` (신규): `ProfileQueryRepository`의 구현. 읽기만 한다.
- `ProfileRowMapper.java` (신규): 프로필 표의 행을 답으로 바꾸는 칼럼 대응과 사람 행의 칸 목록. SQL은 실행하지 않는다.
- `OnboardingCompletionDao.java` (신규): 회원 표의 온보딩 완료 시각을 쓰는 `saveOnboardingCompleted`를 옮겨 둔다.

서비스 (`member/profile/application/`)

- `OnboardingService.java`: `find` → `applyOnboardingStep`(+ 내 정보는 `applySelfAnswers`) → `save` 한 번. `inputVersionService`, `factHistoryWriter`, `householdMemberService`, `profileAnswerWriter` 의존을 뺀다.
- `ProfileAnswerWriter.java`: `saveQuestionAnswers`의 시그니처와 반환값은 그대로 두고 안을 `find` → `applyQuestionAnswers` → `save`로 바꾼다. `updateSelfAnswers`와 계산용 private 메서드는 `Profile`로 옮기고 지운다.
- `HouseholdMemberService.java`: 쓰기 4개를 `find` → `Profile` 메서드 → `save`로 바꾼다. `matchOnboardingMembers`는 지운다. 없는 세대원·삭제 불가 예외는 application 예외라 서비스가 던진다. 조회 메서드는 그대로 둔다.
- `ProfileFactHistoryWriter.java`: 삭제(일이 `ProfileRepository.save`로 옮겨 간다).
- `ProfileSaveService.java` (신규): `ProfileRepository.save`를 부르고 값이 바뀌었으면 입력 버전을 한 번 올린다. 아래 서비스 셋이 저장할 때 쓴다.
- `ProfileQueryRepository.java` (신규): 조회 계약. 본인 표, 자녀, 세대원 카드, 사람 행, 회원 행의 프로필 상태, 시점별 값을 읽는다. 결과 타입(`StoredSection` 등)은 계약 안에 둔다.
- `ProfileQueryService.java`, `MemberProfileQueryService.java`, `ProfileChangePreviewService.java`: DAO 대신 `ProfileQueryRepository`를 주입받는다. 조회 내용은 바꾸지 않는다. (변경: 처음에는 조회 서비스를 건드리지 않기로 했다.)
- `judgment/additionalquestion/application/AdditionalQuestionService.java`: 이미 `ProfileAnswerWriter.saveQuestionAnswers`만 부른다. 코드 변경은 없을 것으로 보고, 구현 때 확인한다.

테스트 (`backend/src/test/java/com/oinkoink/domain/`)

- `member/profile/domain/ProfileTest.java` (신규): 변경 메서드별 계산, 같은 입력이면 같은 상태.
- `member/profile/infrastructure/ProfileRepositoryIntegrationTest.java` (신규): 바뀐 행만 쓰기, `personId` 유지, 같은 내용 저장에서 `profile_updated_at`·입력 버전 유지, 시점별 값 기록, 결정 4.
- `member/member/infrastructure/MemberProfileMigrationTest.java`: `saveSection` 직접 호출을 `ProfileRepository.save`로 바꾼다.
- 기존 `OnboardingIntegrationTest`, `HouseholdIntegrationTest`, `AdditionalQuestionServiceTest`, `ProfileFactHistoryIntegrationTest`, `OnboardingProfileTest`, `OnboardingMemberSlotsTest`, `ChildListChangeTest`는 고치지 않고 통과해야 한다. 컴파일을 위해 고쳐야 하면 결과 문서에 적는다.

문서

- `backend/docs/adr/0028-profile-root-single-save.md` (신규), `backend/docs/adr/README.md` 목록
- `backend/docs/애그리거트구조.mmd`: "루트 클래스는 아직 없음"을 `Profile`로 고친다
- `backend/src/main/java/com/oinkoink/domain/README.md`: member 행의 클래스 목록
- `docs/result/backend/S15P31A303-675-profile-single-save.md` (결과 문서)

## 검증 — 단계 → 확인 방법

- 도메인 → `./gradlew test --tests "*ProfileTest" --tests "*OnboardingProfileTest" --tests "*OnboardingMemberSlotsTest" --tests "*ChildListChangeTest" --tests "*FactHistoryTest"`
- 저장소·서비스 → `./gradlew test --tests "*ProfileRepositoryIntegrationTest" --tests "*OnboardingIntegrationTest" --tests "*HouseholdIntegrationTest" --tests "*AdditionalQuestionServiceTest" --tests "*ProfileFactHistoryIntegrationTest"`
- 쓰기 진입점 하나 → `increaseInputVersion` 호출이 member/profile·judgment에서 `ProfileSaveService` 한 곳, 프로필 표에 쓰는 SQL이 `ProfileRepository` 안에만, `ProfileRepository.save` 호출이 `ProfileSaveService` 한 곳인지 검색으로 확인
- OpenAPI → 작업 전후 `./gradlew bootTestRun`으로 `/v3/api-docs`를 받아 키를 정렬해 비교, 차이 없음
- DB 스키마 → `src/main/resources/db/migration` 변경 없음(`git diff --stat origin/develop`)
- 전체 → `./gradlew build` (checkstyle, NullAway 컴파일, 전체 테스트)
- 가독성 → `docs/conventions/backend/readability.md` 기준으로 선언·생성·사용 흐름을 검토해 결과 문서에 적는다

## 하지 않을 것

- DB 스키마·트리거, API URL·응답·OpenAPI 변경
- 저장 기술 변경(JdbcClient 유지), DAO를 한 클래스로 합치기
- housingapplication이 입력 버전을 올리는 경로 변경
- 동시 요청 잠금(같은 회원의 프로필을 두 요청이 함께 고치는 경우). 지금도 없고 이 티켓의 범위가 아니다
- 조회 서비스(`ProfileQueryService`, `MemberProfileQueryService`, `ProfileChangePreviewService`)가 `Profile`로 읽게 바꾸기. 조회 계약으로 읽는 것까지만 한다
- 테스트 파일 위치 정리(`member/member/application`에 있는 프로필 통합 테스트)

## 열린 질문

1. `saveOnboardingCompleted`(온보딩 완료 시각)는 `member` 표의 칸이고 답·입력 버전·이력과 무관하다. `save` 밖에 지금대로 두는 안을 제안한다. `Profile`에 완료 상태까지 넣기를 원하면 알려 달라.
2. 결정 1(DAO 유지 + 쓰기 메서드 패키지 전용)과 결정 7(MR 하나)에 다른 의견이 있는지.
3. 결정 4의 동작 변화(같은 답 재전송 시 `profile_updated_at` 유지)를 받아들일지.
4. 메모리에 "675는 스프린트(2026-11-16 종료) 뒤로 미룬다"는 2026-11-11 합의가 남아 있다. 지금 진행하는 것으로 이해했다.
