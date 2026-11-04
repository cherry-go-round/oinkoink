# S15P31A303-281 — [BE][USR] 온보딩 프로필 저장·프로필 조회 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-281
- 브랜치: `feat/S15P31A303-281-onboarding-profile`
- 계획서: [S15P31A303-281-onboarding-profile.md](../../plan/backend/S15P31A303-281-onboarding-profile.md)
- 한 줄 요약: 팀이 정한 저장 방식 B1(ADR 0009)으로 회원 프로필 표 4개를 만들었다. 카탈로그 200개 중 저장 대상 122개(본인 항목 114개 + 자녀·세대원 8종)를 모두 칼럼·행으로 만들었다. 그 위에 온보딩 단계 저장(U1)·완료(U2)·내 프로필 조회(U3) API와 입력 버전 공통 처리를 구현했다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `backend/src/main/resources/db/migration/V202611041638__create_member_profile_tables.sql` | 도메인 `housing.answer_state`. 표 4개: `member_profile_basic` 29, `member_profile_extra` 36(2-4 확정 7개 포함), `member_profile_checklist` 49, `member_household_person`. CHECK·FK CASCADE·`updated_at` 트리거·`profile_updated_at` 갱신 트리거·GRANT·COMMENT |
| `domain/member/domain/profile/` (새 패키지) | `AnswerState`, `ProfileSection`, `ProfileValueType`, `ProfileField`, `ProfileCatalog`(항목 정의), `ProfileAnswer`, `ChildProfile`, `OnboardingProfile`(검사·후속 상태 규칙), 예외 2개 |
| `domain/member/application/` | `OnboardingService`(U1·U2), `ProfileQueryService`(U3), `MemberInputVersionService`(입력 버전 공통 처리), `ProfileAnswerInputs`(JSON → 값), `OnboardingIncompleteException`. DTO `OnboardingStepRequest`, `ProfileResponse` |
| `domain/member/infrastructure/persistence/` | `MemberProfileRepository`(프로필 표 JDBC), `MemberInputVersionRepository` |
| `domain/member/presentation/` | `ProfileApi`(Swagger 계약), `ProfileController`, `ProfileExceptionHandler` |
| 테스트 | `OnboardingProfileTest`(단위 15), `OnboardingIntegrationTest`(API 4), `MemberProfileMigrationTest`(DB 6), `DbRolePermissionTest`(새 표 권한) |
| 문서 | ADR 0009, `docs/api/notice-analysis-api.md` U1~U3, 도메인·마이그레이션 README, `Member` Javadoc |

카탈로그 200개 중 공고 전용 10개는 기존 `notice_specific_response`를 쓰고(-309), 결격·계산·안내 68개는 저장하지 않는다. 2-4 후보 7개는 확정되어 `member_profile_extra`에 넣었다(사용자 결정). 검산: 온보딩 32 + 추가 90 = 122, 122 + 공고 전용 10 + 미저장 68 = 200.

## 3. 코드

- **마이그레이션은 생성 스크립트로 만들었다.** 칼럼·제약·COMMENT가 1,300줄이라 손으로 쓰면 이름이 어긋나기 쉽다. 그래서 인계서 4.3 목록을 코드로 옮긴 1회용 스크립트(scratchpad, 커밋하지 않음)로 SQL을 만들었다. 결과 SQL은 기존 마이그레이션 규칙을 따른다(`nn_`·`ck_` 제약 이름, 모든 표·칼럼·제약 `COMMENT ON`, `lock_timeout`).
- **제약 이름 줄임**: `ck_member_profile_checklist__is_unlicensed_building_tenant_compensated_state`처럼 63자를 넘는 이름이 생긴다. PostgreSQL이 이런 이름을 잘라 충돌할 수 있어 칼럼별 제약은 `ck_mpb__`·`ck_mpe__`·`ck_mpc__`·`ck_mhp__`로 줄였다. 표 COMMENT에 줄임을 적었다.
- **값-상태 일치는 DB가 막는다.**
  - 값 하나: `(state = 'ANSWERED') = (값 IS NOT NULL)`
  - 목록: `(state IN ('ANSWERED','NOT_APPLICABLE')) = (값 IS NOT NULL)` + NOT_APPLICABLE이면 빈 배열
  - 인원 4칸: ANSWERED이면 모두 있고 아니면 모두 없음
  - 금액: 입력일과 함께 있음
- **`profile_updated_at`**: 새 표에 AFTER 트리거(`touch_member_profile_section`)를 달아 회원 행을 갱신한다. 기존 BEFORE 트리거 `touch_profile_updated_at`은 `profile_json`·`profile_completed_at`이 안 바뀌면 시각을 되돌리므로 `CREATE OR REPLACE`로 고쳤다. 중첩 트리거(`pg_trigger_depth() > 1`)일 때는 갱신하게 했다. 입력 버전만 바뀌면 그대로다(테스트로 확인).
- **JDBC로 읽고 쓴다(계획 변경).** `MemberProfileRepository`는 `ProfileCatalog`의 키를 칼럼 이름으로 써서 SELECT·UPDATE를 만든다. 칼럼 이름은 카탈로그 상수뿐이고 요청 값은 바인딩 파라미터로만 들어간다. JPA `@Embeddable` 방식(인계서 4.10)은 114개 항목마다 필드와 칼럼 이름 두 개를 적어야 해서 쓰지 않았다(ADR 0009 대안). `MemberProfileMigrationTest`가 카탈로그 ↔ 칼럼 대응을 양방향으로 확인한다.
- **후속 상태 규칙(`OnboardingProfile`)**: 노출 조건이 있는 후속 질문 12개를 화면 순서로 계산한다. 앞 질문의 상태에 따라 이렇게 바뀐다.
  - 숨김 → NOT_APPLICABLE
  - 넘어가기 → UNKNOWN
  - 미답 → NOT_ANSWERED
  - 보여 줌 → 이번 요청의 답을 쓰거나, 저장 전에도 보이던 질문이면 기존 값을 유지한다. 둘 다 아니면 NOT_ANSWERED(다시 물음)

  이 밖의 규칙은 아래와 같다.
  - 5-2는 1-4 또는 3-1이 「네」일 때만 묻는다(UX 최종안). 1-4를 넘어갔고 미혼이면 화면에 나오지 않으므로 UNKNOWN으로 둔다. 처음에는 이 경우에도 묻도록 했는데, UX 최종안과 대조해 보니 FE가 5-2를 보여 주지 않아 미답으로 남고 완료가 막힐 수 있어 고쳤다.
  - 1-4-1을 다시 보내고 1-4-2를 보내지 않으면 인원을 다시 묻는다.
  - 7-1 빈 목록은 NOT_APPLICABLE로 바꾼다. 목록 코드는 중복을 빼고 카탈로그 순서로 정렬해, 같은 답을 다시 보낼 때 「바뀌지 않음」으로 판단되게 했다.
- **DECIMAL 자료형**: 2-4 `rent_to_income_ratio`용으로 추가했다. `BigDecimal.equals`는 자릿수까지 비교하므로 읽을 때와 받을 때 모두 `stripTrailingZeros()`로 맞춰, 같은 값이 「바뀜」으로 판단되지 않게 했다.
- **입력 버전**: `OnboardingService`는 저장 전후 `OnboardingProfile`을 비교해, 답이나 자녀 목록이 바뀐 경우에만 저장하고 `MemberInputVersionService.increaseInputVersion`을 한 번 부른다. 이 서비스는 `Propagation.MANDATORY`라서 호출자 트랜잭션 안에서만 돈다. 다른 쓰기 API(-244·-245·-309·-186 등)가 같은 서비스를 부르면 된다.
- **금액 입력일**: 값이 바뀔 때만 오늘(KST)로 바꾼다. 같은 금액을 다시 저장하면 처음 입력일이 남는다.
- **가독성**
  - 카탈로그 정의를 `ProfileCatalog` 한 곳에 모아 저장·조회·테스트가 같은 목록을 쓰게 했다.
  - 후속 규칙은 `FollowUp(키, 노출 판단)` 목록으로 선언해 화면 분기와 한 줄씩 대조할 수 있다.
  - 한계: `ProfileAnswer.value`는 `Object`라 자료형이 타입으로 드러나지 않는다. `ProfileValueType`과 Javadoc으로 대응을 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat test --tests DbRolePermissionTest --tests FlywayMigrationTest` | 성공(5·1개). 새 마이그레이션이 테스트 DB에 적용되고 새 표 4개의 권한이 맞다 |
| `.\gradlew.bat test --tests "*OnboardingProfileTest" --tests "*OnboardingIntegrationTest" --tests "*MemberProfileMigrationTest"` | 성공(15·4·5개, 2-4 추가 후 마이그레이션 테스트 6개) |
| `.\gradlew.bat build` (checkstyle·NullAway 컴파일·전체 테스트) | 첫 실행: `OpenApiDocumentationTest` 1개 실패(경로 수 32 → 35). 테스트의 기대값과 U1~U3 확인을 고친 뒤 재실행해 성공(486개). 2-4 7개와 DECIMAL 자료형·추가 정보 저장 왕복 테스트를 더한 뒤 다시 실행해 성공(487개). push 후 UX 최종안 대조로 5-2 규칙을 고치고 테스트 1개를 더해 다시 실행해 성공. 488개 테스트, 실패 0 |
| `.\gradlew.bat bootTestRun --args='--server.port=28080 ...'` + curl | 8080·18080은 다른 프로세스가 쓰고 있어 28080으로 띄웠다. `qx001` 로그인 → 1~8단계 저장 → U2 완료 → U3 조회. 완료 후 `onboardingCompleted: true`, `marriage_date` NOT_APPLICABLE, `welfare_qualifications` NOT_APPLICABLE + `[]`, 소득 `asOf` 2026-11-04 확인. 처음에 5단계를 1단계보다 먼저 저장했더니, 1-4를 「네」로 바꾸자 5-2가 NOT_ANSWERED로 돌아가 완료가 409였다. 5단계를 다시 저장하자 완료됐다(규칙대로 동작). curl 인자로 넘긴 한글은 Windows에서 깨져 400이 났고, UTF-8 파일로 보내니 정상이었다 |

- 생략·실행 불가 항목과 이유: FE 화면 연동은 이 티켓 범위가 아니라 하지 않았다(-331·-323).
- 최신 기준 브랜치 반영 여부: 커밋 후 `git fetch` → `git rebase origin/develop`(`e90df32`)을 충돌 없이 마쳤다. develop의 새 변경은 FE·AI 문서뿐이라 백엔드 입력이 같아, 다시 실행한 `./gradlew build`는 `UP-TO-DATE`로 성공했다(직전 성공 결과 487개 그대로).

## 5. 남은 것·위험

- 미충족 완료 기준
  - 「온보딩·11 조회가 실 API로 동작」: BE API는 동작한다(4절). FE 연동은 -331·-323 범위다.
  - 티켓 본문의 「완료하면 NOT_EVALUATED가 풀린다」: 판정은 아직 개발용 프로필 파일을 읽는다. 그래서 -402(판정 입력 전환)에서 충족된다.
- 남은 작업·위험
  - 추가 정보·체크리스트 칼럼 타입은 인계서의 제안 타입이고, 2-4 7개는 이름으로 정한 타입이다(사용자 결정). `rent_to_income_ratio`는 비율(0.3 = 30%)로 `numeric(9,4)`이다. 코드 칼럼은 허용 값 CHECK가 없다. 기간 칼럼(`construction_*_period`)은 단위가 확정되지 않았다. 확정되면 새 마이그레이션으로 고친다.
  - `member.profile_json`과 그 CHECK 4개는 남아 있다(-402와 순서를 맞춰 제거).
  - 자녀 목록은 4단계 저장 때 통째로 바꾼다(CHILD 행 삭제 후 재삽입). 그래서 자녀 목록이 바뀌면 -309에서 받을 자녀 추가 칸(입양 등)이 사라진다. -309에서 행 단위 갱신이 필요하면 바꾼다.
  - 다른 쓰기 API의 입력 버전 연결은 각 티켓에서 한다.
  - 판정 계약 `not_applicable_fields`(-414), 프로필 → 판정 `person` 변환(-402)은 범위 밖이다.
  - 티켓 본문(10/27 기준)을 11/04 기준(상태 4종, 부모 정보는 추가 질문, B1 표)으로 맞추는 일이 남았다.
- 전달 상태: 사용자 승인 후 커밋함(기능 1개, 문서 1개, 전달 상태 수정 1개, 5-2 규칙 수정 1개). 사용자 승인 후 push했고 `develop` 대상 MR을 연다. 머지는 사람이 하며, DB 마이그레이션이 있어 머지 전에 DB 담당 승인이 필요하다.
