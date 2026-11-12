# S15P31A303-675 — 프로필 쓰기를 Profile 객체와 저장 진입점 하나로 정리

## 1. 머리말

- 티켓: [S15P31A303-675](https://ssafy.atlassian.net/browse/S15P31A303-675)
- 브랜치: `refactor/S15P31A303-675-profile-single-save`
- 계획서: [작업 계획](../../plan/backend/S15P31A303-675-profile-single-save.md)
- 한 줄 요약: 프로필 쓰기를 "읽기 → 루트 `Profile`이 계산 → `ProfileSaveService`로 저장"으로 고정했다. 프로필 표를 읽고 쓰는 SQL은 `ProfileRepository`가 갖고, 입력 버전은 `ProfileSaveService`가 올리고, 화면·판정용 읽기는 조회 계약 `ProfileQueryRepository`로 옮겼다. 기존 DAO 셋은 없앴다.

## 2. 구조

```text
쓰기  OnboardingService ─┐
      ProfileAnswerWriter ├─→ ProfileRepository.findByMemberId   프로필 읽기
      HouseholdMemberService ┘ → Profile                          계산
                               → ProfileSaveService.save
                                    ├─→ ProfileRepository.save       프로필 표·사람 행·시점별 값
                                    └─→ MemberInputVersionService    값이 바뀌었으면 입력 버전 +1

조회  ProfileQueryService, MemberProfileQueryService,
      ProfileChangePreviewService, HouseholdMemberService(조회)
                               → ProfileQueryRepository (interface)
                                    └─ JdbcProfileQueryRepository
```

경로는 `backend/src/main/java/com/oinkoink/domain/member/profile/` 기준이다.

| 위치 | 파일 | 변화 |
| --- | --- | --- |
| `domain/` | `Profile` | 신규. 프로필 애그리거트 루트. 본인 답, 출처 키, 자녀·세대원을 갖고 변경 규칙을 계산한다 |
| `domain/` | `ProfilePerson` | 신규. `Profile`이 갖는 자녀·세대원 한 사람. 새로 더한 사람은 id가 없다 |
| `domain/` | `HouseholdMemberNotFoundException`, `HouseholdMemberNotDeletableException` | `application/exception`에서 옮김. 루트가 던진다 |
| `application/` | `ProfileSaveService` | 신규. 프로필을 저장하고 값이 바뀌었으면 입력 버전을 올린다 |
| `application/` | `ProfileQueryRepository` | 신규. 조회 계약(ADR 0015). 결과 타입 `StoredSection`·`StoredChild`·`ProfileStatus`·`ProfileHeader`를 안에 둔다 |
| `application/` | `OnboardingService`, `ProfileAnswerWriter`, `HouseholdMemberService` | 읽기 → `Profile` 메서드 → `ProfileSaveService.save`로 바꿈 |
| `application/` | `ProfileQueryService`, `MemberProfileQueryService`, `ProfileChangePreviewService` | DAO 대신 `ProfileQueryRepository`를 주입받음. 조회 내용은 그대로다 |
| `application/` | `ProfileFactHistoryWriter` | 삭제. 일이 `ProfileRepository.save`로 옮겨 갔다 |
| `infrastructure/` | `ProfileRepository` | 신규. `findByMemberId`와 `save`만 공개한다. 프로필 애그리거트를 읽고 쓰는 SQL을 갖는다 |
| `infrastructure/` | `JdbcProfileQueryRepository` | 신규. 조회 계약의 구현. 읽기만 한다 |
| `infrastructure/` | `ProfileRowMapper` | 신규. 행을 답으로 바꾸는 칼럼 대응. SQL은 실행하지 않는다 |
| `infrastructure/` | `OnboardingCompletionDao` | 신규. 회원 표의 온보딩 완료 시각 쓰기(`saveOnboardingCompleted`)를 옮겨 둠 |
| `infrastructure/` | `MemberProfileDao`, `HouseholdMemberDao`, `MemberFactHistoryDao` | 삭제. 위 넷으로 나뉘었다 |

- judgment의 `AdditionalQuestionService`는 고치지 않았다. 전부터 `ProfileAnswerWriter.saveQuestionAnswers`만 불렀고 그 시그니처와 반환값이 그대로다.
- 문서: [ADR 0028](../../../backend/docs/adr/0028-profile-root-single-save.md)과 ADR 목록, [애그리거트 구조](../../../backend/docs/애그리거트구조.mmd)(프로필 루트 표기), [도메인 구조](../../../backend/src/main/java/com/oinkoink/domain/README.md)(member 행).
- DB 마이그레이션, Controller, 요청·응답 DTO는 바꾸지 않았다.

## 3. 코드

### 루트 `Profile`

- 불변 값이다. 변경 메서드는 새 `Profile`을 돌려주고, 서비스는 저장 전 객체와 새 객체를 함께 저장에 넘긴다.
- 변경 메서드와 옮겨 온 곳:

  | 메서드 | 전에 있던 곳 |
  | --- | --- |
  | `applyOnboardingStep` | `OnboardingService.updateStepAnswers` + `HouseholdMemberService.matchOnboardingMembers` |
  | `applySelfAnswers` | `ProfileAnswerWriter.updateSelfAnswers` |
  | `answerQuestion` | `ProfileAnswerWriter.saveScope` |
  | `addHouseholdMember`, `updateHouseholdMember`, `removeHouseholdMember`, `addChild` | `HouseholdMemberService`의 쓰기 메서드 4개 |

- 단계 안의 검사·후속 질문은 `OnboardingProfile`, 세대원 맞추기는 `OnboardingMemberSlots`, 자녀 맞추기는 `ChildListChange`, 뒤 칸 상태는 `FollowUpStates`가 전과 같이 계산한다. `Profile`은 이들을 부르고 결과를 자기 상태에 반영한다. 이 넷의 코드는 고치지 않았다.
- 세대원·자녀 맞추기 계산은 행 id를 손잡이로 받는다. 새로 더한 사람은 id가 없어서 `Profile` 안에서는 목록 위치를 손잡이로 넘긴다. 저장된 사람의 id는 `ProfilePerson`에 그대로 남는다.
- 인원 답이 바뀌었을 때만 세대원을 맞추는 조건은 전과 같게 두었다.

### `ProfileRepository`

- `findByMemberId`: 본인 표 3개와 사람 행 전부를 읽어 `Profile`을 만든다(SELECT 4번).
- `save(memberId, before, after, today)`:
  1. 본인 표: 표마다 바뀐 칸과 더하고 뺄 출처 키만 UPDATE한다. 차이가 없는 표는 건드리지 않는다.
  2. 시점별 값: `FactHistory.findChanges`로 이력 대상 칸의 변화를 찾고, 있을 때만 마지막 이력 행을 읽어 `FactHistory.decide`가 정한 행을 쓴다.
  3. 사람 행: 저장 전에 있던 사람은 관계·바뀐 칸·출처 키만 UPDATE 한 번으로 고치고, 없어진 사람은 지우고, id 없는 사람은 종류에 맞게 INSERT한다. 지우기를 만들기보다 먼저 한다.
  4. 답이나 사람 행의 값이 바뀌었는지를 돌려준다. 입력 버전은 올리지 않는다.
- SQL은 모두 이 클래스의 private 메서드다. DAO에서 옮겨 온 문장이며 SET 절과 조건은 같다. INSERT에서 쓰이지 않던 `returning person_id`만 뺐다.
- `save`에 `@Transactional(propagation = MANDATORY)`를 달아 호출자의 트랜잭션 밖에서는 실패하게 했다.

### `ProfileSaveService`

- `ProfileRepository.save`를 부르고, 값이 바뀌었으면 `MemberInputVersionService.increaseInputVersion`을 한 번 부른다.
- 입력 버전이 회원 애그리거트의 값이라 프로필 저장소가 아니라 애플리케이션 계층에 두었다. 신청 기록 쪽(`HousingApplicationRecordService`)과 같은 자리다.

### 조회 계약과 칼럼 대응

- `ProfileQueryRepository`의 메서드 일곱 개는 DAO 셋에 있던 읽기 메서드를 이름과 SQL 그대로 옮긴 것이다: `findSection`, `findChildren`, `findHouseholdMembers`, `findHouseholdPersons`, `findStatus`, `findProfileHeader`, `findChangedHistory`. 결과 타입 넷도 `MemberProfileDao`의 중첩 record를 그대로 옮겼다.
- 쓰이지 않게 된 읽기 `findOnboardingSlots`, `findHouseholdMember`는 지웠다. `Profile`이 사람 행 전부를 갖고 있어서다.
- `ProfileRowMapper`는 `MemberProfileDao`와 `MemberFactHistoryDao`의 변환 코드(본인 표 칸, 사람 행 칸 목록 `PERSON_COLUMNS`, 시점별 값 JSON)를 옮긴 것이다. `ProfileRepository`와 `JdbcProfileQueryRepository`가 같은 대응을 쓰게 하려고 한곳에 두었다.
- `OnboardingCompletionDao`의 SQL은 `MemberProfileDao.saveOnboardingCompleted`와 같다. `member` 표의 완료 시각이고 답·입력 버전과 무관해 `save` 밖에 두었다(ADR 0028).

### 계획과 달라진 점

- **저장 구조를 구현 뒤에 두 번 바꿨다.** 사용자 검토를 거쳐 정했고, 계획서 결정 1과 ADR 0028에 버린 안과 함께 적었다.
  1. 처음: SQL은 DAO에 두고 `ProfileRepository.save`가 DAO의 패키지 전용 쓰기 메서드를 부르며 입력 버전까지 올렸다.
  2. 다음: 쓰기 SQL을 `ProfileRepository`로 옮기고 입력 버전을 `ProfileSaveService`로 옮겼다. 읽기는 DAO에 남겼다.
  3. 지금: DAO 셋을 없애고 읽기를 조회 계약으로 옮겼다.
- 계획서의 "조회 서비스는 바꾸지 않는다"는 범위에서 뺐다. 조회 서비스 셋의 주입 대상이 바뀌었다. 조회 내용과 응답은 그대로다.
- 티켓 완료 기준 2·5는 "`save`가 입력 버전을 올린다"고 적혀 있다. 지금은 `ProfileSaveService`가 올린다. 기준 3의 `MemberProfileRepository`·`HouseholdMemberRepository`는 이름이 바뀌어 온 DAO였고 이번에 없어졌다. Jira 설명은 고치지 않았다.
- `HouseholdPerson`의 id를 null 허용으로 바꾸지 않고 `ProfilePerson`을 따로 두었다. judgment가 `HouseholdPerson`을 `long` id로 널리 읽고 있어서다.
- 세대원 예외 두 개를 `domain`으로 옮겼다. 계획에 없던 이동이다.

### 동작이 달라진 곳

- 이미 답한 추가 질문에 같은 답을 다시 보내면 아무 행도 쓰지 않는다. 전에는 출처 키를 같은 값으로 다시 써서 `member.profile_updated_at`이 바뀌었다. 응답과 입력 버전은 전과 같다.
- 세대원 추가(A24)에서 관계와 칸이 둘 다 잘못된 요청은 전과 같이 400이지만, 메시지가 관계가 아니라 칸 쪽 메시지다.
- 내 정보 수정에서 온보딩 칸과 추가 질문 칸이 함께 바뀌면 시점별 값을 한 번에 계산한다. 전에는 두 번에 나눠 계산했다. 같은 날짜로 쓰므로 남는 행은 같다고 판단했고, 이 조합만 따로 확인하는 테스트는 없다.

### 가독성 검토

- 서비스의 쓰기 메서드는 읽기 → 계산 → 저장 세 줄로 읽힌다. 무엇이 저장되는지는 `ProfileRepository.save`와 `ProfileSaveService.save`의 Javadoc 두 곳에 있다.
- 프로필 영역의 DB 접근이 역할별 이름으로 나뉘었다: 애그리거트는 `ProfileRepository`, 조회는 `ProfileQueryRepository`, 회원 표의 완료 시각은 `OnboardingCompletionDao`. 전에는 읽기와 쓰기가 섞인 `*Dao` 셋이었다.
- `application`이 `infrastructure`에서 가져오는 타입은 `ProfileRepository`와 `OnboardingCompletionDao` 둘뿐이다. 조회 결과 타입은 조회 계약과 함께 `application`에 있다.
- `ProfileAnswerWriter`는 267줄에서 70줄 남짓으로 줄었고, 옮겨 간 계산은 `Profile.answerQuestion` 한 메서드에 모였다.
- `ProfilePerson`의 출처 칸은 `HouseholdMember.@Nullable Origin`이 아니라 import한 `@Nullable Origin`으로 선언했다. 앞의 모양은 전체 컴파일은 통과하지만 증분 컴파일에서 NullAway가 null 허용을 읽지 못해 오류를 냈다(이 작업 중 확인).
- 남은 한계:
  - `Profile`은 450줄가량이다. 추가 질문 계산(`answerQuestion`과 그 보조 메서드)이 절반가량이며, 더 커지면 따로 떼는 것을 검토할 만하다.
  - `ProfileRepository`는 390줄가량이고 대부분 SQL이다.
  - 사람 행을 가리키는 타입이 넷이다(`ProfilePerson`, `HouseholdPerson`, `HouseholdMember`, `ChildProfile`). `ProfilePerson`의 칸은 이름 → 답의 맵이라 생년월일·같은 등본 칸을 문자열 이름으로 꺼낸다.
  - 사람 행을 읽는 SELECT가 `ProfileRepository`와 `JdbcProfileQueryRepository`에 하나씩 있다. 칼럼 대응은 `ProfileRowMapper`가 같게 유지하지만 SQL 문장은 둘이다.
  - `ProfileQueryRepository`는 메서드가 일곱 개로, 본인 표·사람 행·회원 행·시점별 값을 한 계약에 담는다. DAO 셋의 읽기를 그대로 모은 것이라 더 나누지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew build` (마지막 구조에서 실행, rebase 뒤 다시 실행) | 두 번 모두 성공. checkstyle(main·test), NullAway 컴파일, 테스트 1,672개(클래스 181개) 실패·건너뜀 0. 패키지 배치·의존 규칙 테스트 포함 |
| member/profile·judgment에서 `increaseInputVersion` 검색 | `ProfileSaveService.save` 한 곳뿐 |
| 프로필 표·사람 행에 쓰는 SQL 검색 | `ProfileRepository` 안에만 있음 |
| `ProfileRepository.save`를 부르는 곳 검색(main) | `ProfileSaveService` 한 곳뿐 |
| `MemberProfileDao`, `HouseholdMemberDao`, `MemberFactHistoryDao` 검색(Java) | 없음 |
| 작업 전후 `./gradlew bootTestRun`으로 `/v3/api-docs`를 받아 키를 정렬해 비교 (마지막 구조에서 다시 실행) | 경로 73개, 작업 84개, 스키마 238개로 같고 정렬한 JSON 전체가 일치한다. 작업 전은 `origin/develop` d469cc17이다 |
| `git diff --stat origin/develop -- backend/src/main/resources` | 변경 없음 |

- 새 테스트: `ProfileTest` 8개(DB 없음), `ProfileRepositoryIntegrationTest` 4개(행 id 유지, 같은 내용 저장에서 `profile_updated_at`·입력 버전 유지, 같은 답 재전송). 뒤의 것은 서비스처럼 `ProfileSaveService`로 저장해 입력 버전까지 본다.
- 고친 기존 테스트: `ProfileFactHistoryIntegrationTest`(`OnboardingService` 생성자 인자), `MemberProfileMigrationTest`(지워진 `saveSection` 대신 `ProfileRepository.save`로 쓰고 `ProfileQueryRepository`로 읽어 왕복). 단언은 바꾸지 않았다.
- 조회 계약만 따로 확인하는 새 테스트는 쓰지 않았다. SQL을 그대로 옮겼고, 기존 `MemberProfileQueryServiceTest`, `OnboardingIntegrationTest`, `HouseholdIntegrationTest`, 판정 쪽 통합 테스트가 이 조회를 거친다.
- 중간에 실패한 실행: 조회 계약으로 바꾼 직후의 `./gradlew build`가 checkstyle에서 실패했다(import 순서 5곳, 줄 길이 1곳). 고친 뒤 위 결과다.
- 생략·실행 불가 항목과 이유: 없음
- 최신 기준 브랜치 반영 여부: 코드·구조 문서 커밋 뒤 `git rebase origin/develop`(6b7bf80b)으로 반영했다. 충돌은 없었다. 반영으로 `backend/`에서 달라진 것은 `application.yml`의 판정 엔진 버전 기본값 한 줄(0.8.2 → 0.8.3, -678)이어서 `./gradlew build`를 다시 돌렸다. `api-docs` 비교는 rebase 전에 한 것이다.

## 5. 남은 것·위험

- 미충족 완료 기준: 기준 2·5의 문구("`save`가 입력 버전을 올린다")와 다르게 `ProfileSaveService`가 올린다. 사용자 확인으로 바꾼 것이며 Jira 설명 수정이 남았다. 그 밖에는 없다. "프로필 테이블에 쓰는 공개 메서드가 `save` 하나"는 충족한다. `member` 표의 완료 시각은 `OnboardingCompletionDao`가 쓴다.
- 남은 작업·위험:
  - 서비스가 `ProfileSaveService`를 건너뛰고 `ProfileRepository.save`를 직접 부르면 입력 버전이 빠진다. 막는 검사는 없다.
  - 같은 회원의 프로필을 두 요청이 함께 고칠 때의 잠금은 전과 같이 없다.
  - 쓰기마다 프로필 전체를 읽는다(SELECT 4번). 세대원 수정·삭제·자녀 추가는 1번에서, 세대원 추가는 0번에서 늘었다.
- 전달 상태: 커밋 셋(코드, ADR·구조 문서, 계획서·결과 문서)으로 나눴다. 이 문서를 쓰는 시점에는 push·MR 전이며 머지는 사람이 한다.
