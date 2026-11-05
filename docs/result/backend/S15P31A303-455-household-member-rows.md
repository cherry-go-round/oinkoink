# S15P31A303-455 — 세대원 카드·자녀 추가 API(A24~A27)와 세대원 행 관리

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-455
- 브랜치: `feat/S15P31A303-455-household-member-rows` (develop `2eddf49`에서 시작)
- 계획서: [S15P31A303-455-household-member-rows.md](../../plan/backend/S15P31A303-455-household-member-rows.md) (11/05 「추천안대로 확정」, D1~D7 모두 A)
- 한 줄 요약: 온보딩 관계별 인원을 저장할 때마다 서버가 인원만큼 세대원 행(출처 ONBOARDING)을 맞춘다. 이미 인원을 답한 회원은 마이그레이션이 채운다. 세대원 카드 추가·수정·삭제(A24~A26)와 자녀 한 명 추가(A27) API를 만들었고, 온보딩 자녀 목록을 다시 저장해도 남는 자녀의 행이 유지된다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `db/migration/V202611051542__add_household_person_origin.sql`(새로) | `member_household_person`에 `origin`(ONBOARDING·MANUAL, MEMBER만)·`ordinal`(ONBOARDING만) 칼럼, CHECK 4개, 부분 유일 인덱스 `uq_mhp__onboarding_slot`, 주석. 기존 MEMBER 행은 MANUAL, 인원을 답한 회원의 ONBOARDING 행 채우기 |
| `member/domain/profile/OnboardingMemberSlots`(새로) | 관계별 인원 → 더할 칸·지울 행(행 맞추기 규칙) |
| `member/domain/profile/ChildListChange`(새로) | 자녀 목록 다시 저장 때 생년월일로 짝짓기(D3) |
| `member/domain/profile/HouseholdMember`(새로) | 세대원 한 사람, 카드 번호·이름, `relationLocked`·`deletable`·`isComplete`, 카드 칸 입력 규칙(`Fields`) |
| `member/domain/profile/InvalidHouseholdMemberException`(새로) | 받을 수 없는 카드·자녀 입력(400 `VALIDATION_FAILED`) |
| `member/domain/profile/OnboardingProfile` | 1-4-2 최대 인원 검사(D4) |
| `member/infrastructure/persistence/HouseholdMemberRepository`(새로) | 세대원 행 읽기·더하기·고치기·지우기(JdbcClient, D1) |
| `member/infrastructure/persistence/MemberProfileRepository` | `replaceChildren`(지우고 다시 넣기) → `updateChildren`(행 유지)·`saveChild` |
| `member/application/HouseholdMemberService`(새로) | 행 맞추기 공개 처리(`matchOnboardingMembers`, -244도 부름), 카드 조회(-309 재사용), A24~A27 |
| `member/application/OnboardingService` | 답이 바뀐 저장에서 행 맞추기, 자녀는 행 유지 갱신 |
| `member/application/dto/*`, 예외 2개(새로) | `HouseholdMemberRequest`·`ChildAddRequest`·`HouseholdMembersResponse`·`ChildrenResponse`, `HouseholdMemberNotFoundException`(404)·`HouseholdMemberNotDeletableException`(409) |
| `member/presentation/HouseholdApi`·`HouseholdController`·`HouseholdExceptionHandler`(새로) | `POST/PUT/DELETE /api/me/household-members[/{memberId}]`, `POST /api/me/children` |
| 문서 | ADR 0012(새로)·ADR 목록·ADR 0009 관련 링크, `domain/README.md`, `db/migration/README.md`, `docs/api/notice-analysis-api.md`(카드 예시 id, 「A24~A27 BE 구현(-455)」 절) |

## 3. 코드

### 행 맞추기 (`OnboardingMemberSlots`)

인원 답의 상태로 나눈다. ANSWERED면 관계마다 1~n 순서 중 없는 칸을 더하고 n보다 뒤 순서의 행을 지운다(줄이면 뒤 번호부터, 뺀 관계는 0이라 모두). NOT_APPLICABLE(1-4 아니요·그 외 사람만)이면 온보딩 행을 모두 지운다. UNKNOWN·NOT_ANSWERED(인원 모름, 관계를 다시 골라 인원을 다시 물음)면 그대로 둔다. 저장소를 모르는 계산이라 표 한 줄씩 단위 테스트했다.

- `OnboardingService`는 BASIC 답이 바뀐 저장에서만 부른다. 인원은 BASIC 답이라 인원이 바뀌면 늘 「바뀜」이고, 입력 버전은 지금 흐름대로 한 번만 오른다.
- DB 칼럼 이름은 `ordinal`이지만 도메인에서는 「온보딩 행의 관계 안 순서」를 `slot`이라 불렀다. 카드의 `ordinal`(MANUAL 행까지 이어 센 화면 번호)과 뜻이 달라서다.

### 자녀 목록 (`ChildListChange`)

요청에 행 id가 없어 생년월일로 짝짓는다. 같은 생년월일은 등록 순서대로 짝짓고, 짝이 있으면 행을 남기고 같은 세대 칸만 고친다. 그래서 가운데 자녀를 지워도 다른 자녀의 `person_id`와 자녀별 답(입양 등)이 그대로다. 생년월일을 고치면 다른 자녀로 본다(D3 한계).

### 카드 API

- 카드 id는 `person_id` 문자열이다(D2). 판정 요청 `member_id`(-402)와 같다. 숫자가 아니거나 남의 행·자녀 행이면 404 `MEMBER_NOT_FOUND`로 같게 답한다(행이 있는지 알려 주지 않는다).
- A25는 두 칸을 통째 바꾼다. 온보딩 카드는 관계가 같아야 하고 같은 등본은 늘 예다(빼면 예로 둠).
- A27은 4-1이 「예」가 아니면 「예」로 바꾼다(D5). `saveSection`에 그 칸 하나만 넘겨 다른 칸은 건드리지 않는다.
- A26은 행만 지운다. 사람별 공고 전용 답은 저장 모양이 없어 지울 것이 없고, 지울 자리는 서비스 Javadoc에 적었다(D6).

### 가독성 검토

- 행 맞추기·자녀 짝짓기·카드 번호를 서비스 안 조건문이 아니라 도메인 클래스 셋으로 나눠, 서비스는 「읽기 → 계산 → 저장」 순서만 남았다(`matchOnboardingMembers` 4줄).
- 카드 칸 두 개는 `ProfileAnswer`(상태·값)로 다뤄 DB 칼럼 쌍(`birth_date`·`birth_date_state`)과 같은 모양이다. 요청 DTO → `HouseholdMember.Fields.of`가 상태·값 검사를 한곳에서 한다.
- 한계: 저장소의 세대원 행 쓰기(`saveManualMember`·`updateHouseholdMember`)는 같은 6개 파라미터를 반복한다. 칸이 더 늘면(-456) 칸 묶음을 쓰는 공통 메서드로 줄인다. `MemberProfileRepository`(자녀)와 `HouseholdMemberRepository`(세대원)가 같은 표를 나눠 쓴다. 자녀 쓰기를 옮기는 일은 무관한 리팩터링이라 하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew test --tests "com.oinkoink.domain.member.*" --tests "com.oinkoink.domain.judgment.infrastructure.profile.*"` | 성공. 새 테스트 `OnboardingMemberSlotsTest` 7, `ChildListChangeTest` 5, `HouseholdMemberTest` 3, `HouseholdIntegrationTest` 8, `HouseholdOriginMigrationTest` 1 통과. 바꾼 `OnboardingProfileTest`(18)·`MemberProfileMigrationTest`(9)·`MemberProfileSnapshotReaderTest`(3)·`OnboardingIntegrationTest`(4) 통과 |
| `./gradlew build` | 첫 실행 실패 3건을 고친 뒤 성공(시험 977개, 실패 0). 고친 것: `OpenApiDocumentationTest` 경로 수 39 → 42(새 경로 3개와 요약 확인을 더함), `MemberProfileMigrationTest` 한 줄 길이(checkstyle), `OnboardingMemberSlotsTest.firstSaveCreatesOneRowPerPerson`가 `Map.of` 순서에 기대던 것(순서 무관 비교로) |

완료 기준별로 확인한 테스트:

- 인원만큼 행·같은 id로 `members[]`: `HouseholdIntegrationTest.onboardingCountsCreateAndMatchRows`, `HouseholdOriginMigrationTest`(기존 회원 채우기), `MemberProfileSnapshotReaderTest.childAndMemberRowsBecomeMembers`(온보딩 행 같은 등본 true, MANUAL 행 입력값)
- 늘리기·줄이기·관계 빼기·1-4 아니요·같은 값·MANUAL 유지·모름: `onboardingCountsCreateAndMatchRows`, `unknownCountsKeepRows`, `OnboardingMemberSlotsTest`
- A24~A27 정상·실패·권한: `manualMemberCardLifecycle`, `rejectsBadCardInput`, `otherMembersAndChildIdsAreNotFound`, `addChildSetsHasChildrenAndKeepsOthers`, `requiresAccessToken`
- 자녀 목록 다시 저장 뒤 `person_id`·자녀별 답 유지: `resavingChildrenKeepsRemainingChildRows`, `ChildListChangeTest`

- 생략·실행 불가 항목과 이유: 개발 서버 확인(마이그레이션 채우기 결과·실제 API 호출)은 배포 전이라 하지 않았다. 머지·배포 뒤 개발 DB 조회로 인원을 답한 회원 1명(부모 2)의 ONBOARDING 행 2개를 확인한다.
- 최신 기준 브랜치 반영 여부: 작업 중 origin/develop이 `6e2ade4`로 앞서 갔다(-392·-327 등). 이 파일보다 늦은 마이그레이션은 없다. `domain/README.md`·`docs/api/notice-analysis-api.md`가 함께 바뀌어 커밋 뒤 rebase 때 충돌을 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「명세 갱신, 리뷰(가은님 포함)와 develop Merge」 중 노션 원본 명세 갱신(지영)과 리뷰·머지. 저장소 명세 사본은 고쳤다.
- 남은 작업·위험:
  - 배포 순서: -460(엔진이 같은 등본 세대원의 주택을 온보딩 5-2 답으로 채움)과 같이 또는 -460이 먼저. 행이 생긴 뒤 엔진이 그대로면 세대원마다 주택을 묻는다. 머지 전에 -460 상태를 확인한다.
  - 배포 뒤 판정 요청 `members[]`가 바뀌어 인원을 답한 회원은 다음 A1에서 재판정된다(의도한 동작).
  - -309: 카드 목록은 `HouseholdMemberService.findHouseholdMembers`, `subjectId`·`questionId`는 `person_id` 문자열(`Q22-1:31`). 사람별 공고 전용 답 모양을 정할 때 A26 삭제에 넣는다.
  - -244(가은님): 인원·자녀를 고칠 때 `HouseholdMemberService.matchOnboardingMembers`와 `MemberProfileRepository.updateChildren`(+ `ChildListChange`)을 같은 트랜잭션에서 부른다. 화면이 자녀 행 id를 알면 id로 짝짓는 길을 더할 수 있다.
  - 알릴 것(초안):
    - 은진님(FE 추가 질문): 「A24~A27 BE가 들어갑니다. `memberId`·`subjectId`는 행 id 문자열(예 `"31"`)이고 해석하지 않고 그대로 쓰면 됩니다. 카드에는 늘 `memberId`가 있고 `memberId: null`·A24 순서 분기는 없습니다. 온보딩 카드는 같은 등본이 「예」 고정이라 생년월일만 보내면 됩니다. A24는 부모·조부모·배우자의 부모·조부모·손자녀만 받습니다. 칸을 비우면 「정보 입력 필요」로 남습니다. 경로는 `/api/me/household-members`, `/api/me/children`입니다.」
    - 가은님(-244·리뷰): 「온보딩 인원을 저장하면 서버가 세대원 행을 맞춥니다(ADR 0012). 내 정보에서 인원·자녀를 고칠 때 `matchOnboardingMembers`와 `updateChildren`을 같은 트랜잭션에서 불러 주세요. 인원을 줄이면 뒤 번호부터 그 사람 답과 함께 지워지니, 저장 전 확인 시트 안내가 필요할 수 있습니다. 1-4-2 최대 인원을 BE도 검사합니다.」
    - 재현님(-460): 「-455가 머지되면 온보딩 출처 세대원 행이 `is_resident_together = true`로 판정 요청에 실립니다. -460과 같이 또는 -460이 먼저 배포돼야 합니다.」
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 허락을 받는다. 머지는 사람이 한다.
