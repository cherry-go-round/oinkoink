# S15P31A303-281 — [BE][USR] 온보딩 프로필 저장·프로필 조회 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-281
- 브랜치: `feat/S15P31A303-281-onboarding-profile` (origin/develop `67a9dbd`에서 분리)
- 완료 기준(티켓 원문):
  - [ ] 온보딩 단계별 저장·완료 API (사용자·세대원)
  - [ ] 없음 / 모름 / 건너뛰기 구분 저장, 소득·자산 입력일 저장
  - [ ] 입력 버전 공통 처리 (다른 쓰기 API가 재사용)
  - [ ] 프로필 조회 API (값 상태·출처·공고에서 답한 정보)
  - [ ] 테스트 작성·통과, 온보딩·11 조회가 실 API로 동작
- 기준 문서
  - 저장 구조: 「사용자 프로필 저장 구조 결정 (B1: RDB 칼럼)」 인계서(2026-11-04, 임지영·백엔드 논의). 시각 자료 https://claude.ai/artifact/5dpyzMvH77earHPHST3hLh. 이하 「인계서」
  - 항목: 노션 「컬럼 카탈로그 상세 정리본」 확정본(200개, 11/04)
  - 화면 흐름: 「온보딩 UX 흐름 및 분기 처리 최종안」(11/04, Figma `06 최종 Wireframes` 기준)
- 티켓 설명과 다른 점: 티켓 본문은 10/27 기준이다. 아래는 11/04 기준 문서를 따르고 완료 후 티켓 본문을 맞춘다.
  - 「없음 / 모름 / 건너뛰기」 3구분 → 응답 상태 4종(`ANSWERED`·`NOT_APPLICABLE`·`UNKNOWN`·`NOT_ANSWERED`)
  - 부모 소득·자산·수급 → 온보딩에서 빠짐(추가 정보, -309)
  - 「user·세대원 테이블」 → B1 표 4개

## 왜 필요한가

온보딩 8단계에서 받은 사용자 조건을 저장할 곳과 API가 아직 없다. 지금 DB에는 `member.profile_json`(JSON 한 칸)만 있고 Java 코드는 이 칸을 쓰지 않는다. 팀은 이 칸 대신 카탈로그 항목을 칼럼으로 저장하기로 했다(B1). 이유는 DB CHECK로 값 타입, 허용 코드, 값-상태 일치를 검사하기 위해서다. 이 티켓에서 B1 표를 만들고, 온보딩 저장·완료·조회 API를 만들고, 모든 프로필 쓰기 API가 함께 쓸 저장 서비스와 입력 버전 처리를 만든다. 판정 입력을 이 표로 바꾸는 일은 -402가 한다.

## 핵심 결정 (인계서 인용, 이 티켓에서 확정)

| 결정 | 내용 |
| --- | --- |
| 저장 방식 | B1. 항목 1개 = 값 칼럼 + `{칼럼}_state`. JSON·EAV를 쓰지 않는다 |
| 표 | `member_profile_basic`(온보딩 본인 29), `member_profile_extra`(추가 29 + 2-4 확정 7 = 36), `member_profile_checklist`(체크리스트 49): `member_id` PK 1:1. `member_household_person`: 자녀·세대원 1:N, `person_type` CHILD/MEMBER |
| 상태 도메인 | `housing.answer_state` (4종), `NOT NULL DEFAULT 'NOT_ANSWERED'` |
| 칼럼 이름 | 카탈로그 컬럼명과 같다. 예외는 `co_registered_counts` → 인원 4칸 + `co_registered_counts_state`, `children[]`·`household_members` → `member_household_person` 행 |
| 금액 입력일 | 금액 칼럼 4개에 `{칼럼}_as_of date` |
| 출처 | 표마다 `notice_answered_keys text[]`. 온보딩 저장은 넣지 않는다 |
| 후속 상태 | 저장 서비스가 노출 조건으로 다시 계산해 덮어쓴다(인계서 4.5). DB CHECK로는 표현하지 않는다 |
| `profile_json` | 쓰지 않는다. 이 티켓에서 지우지 않는다(제거는 -402와 순서를 맞춰 별도 마이그레이션) |
| ADR | 이 결정을 `backend/docs/adr/0009-member-profile-column-storage.md`(Accepted)로 남긴다 |

## API (신규, `docs/api/notice-analysis-api.md`에 U 절로 추가)

| 메서드·경로 | 역할 |
| --- | --- |
| `PUT /api/members/me/onboarding/steps/{step}` | 1~8단계 중 한 단계의 답을 통째로 저장. 중간에 나가도 저장된 단계까지 남는다. 4단계는 자녀 목록 전체를 함께 받아 교체한다 |
| `POST /api/members/me/onboarding/complete` | 9 「확인했어요」. 필수 항목이 모두 채워졌는지 확인한 뒤 `profile_completed_at`을 기록한다. 이미 완료했으면 그대로 성공 |
| `GET /api/members/me/profile` | 카테고리(기본·학업취업·혼인·자녀·주택·소득자산·복지·청약)별 항목의 값·상태·출처, 「공고에서 답한 정보」 묶음, 온보딩 완료 여부, `profileUpdatedAt`. 온보딩 재진입 위치(첫 `NOT_ANSWERED` 단계)도 함께 준다 |

- 요청 항목 모양(예): `{"key": "residence_move_in_date", "state": "UNKNOWN"}`, `{"key": "applicant_monthly_income", "state": "ANSWERED", "value": 2800000}`. 키 이름은 카탈로그 그대로 쓴다.
- 응답 형식과 오류 코드는 ADR 0002·0003(공통 응답·문자열 오류 식별자)을 따른다.
  - 단계 번호 오류: `ONBOARDING_STEP_NOT_FOUND`
  - 카탈로그에 없는 키, 그 단계 키가 아님, 허용 코드 밖: `PROFILE_ANSWER_INVALID`
  - 넘어가기 ✕ 항목에 UNKNOWN: `PROFILE_ANSWER_NOT_SKIPPABLE`
  - 완료 시 필수 미답: `ONBOARDING_INCOMPLETE`
  - 이름은 구현 때 기존 규칙에 맞춘다.

## 할 일 — 파일 단위

### DB

- `backend/src/main/resources/db/migration/V<yyyyMMddHHmm>__create_member_profile_tables.sql`
  - 도메인 `housing.answer_state`
  - `member_profile_basic`·`member_profile_extra`·`member_profile_checklist`·`member_household_person`: 칼럼은 인계서 4.3 전부, 제약은 인계서 4.1·4.8 규칙
  - 값-상태 일치·배열 허용 코드·금액 0 이상·`person_type`·자녀 전용 칸 CHECK
  - FK `ON DELETE CASCADE NOT DEFERRABLE`, `tr_<표>_touch` 트리거, 모든 표·칼럼·제약에 `COMMENT ON`
  - `GRANT SELECT, INSERT, UPDATE, DELETE ... TO backend`
  - `member.profile_updated_at` 갱신: 새 프로필 표 4개에 AFTER INSERT/UPDATE/DELETE 트리거를 달아 `member.profile_updated_at = clock_timestamp()`로 바꾼다. 기존 `touch_profile_updated_at`은 그대로 둔다(`profile_completed_at` 변경 때 계속 갱신)
  - `member_profile_extra`·`member_profile_checklist`의 2절 칼럼 타입은 인계서 「제안 타입」으로 만든다(열린 질문 1)
- `backend/src/test/java/com/oinkoink/support/DbRolePermissionTest.java`: 새 표 4개를 회원 테이블 분류에 추가

### member 모듈 (`backend/src/main/java/com/oinkoink/domain/member/`)

- `domain/profile/`(새 패키지, `@NullMarked`)
  - `AnswerState`
  - 값 객체 `Answered*`(Date·Bool·Long·Int·Text·Codes, `@Embeddable`)
  - 엔티티 `MemberProfileBasic`·`MemberProfileExtra`·`MemberProfileChecklist`, `HouseholdPerson`(SINGLE_TABLE) + `Child`·`HouseholdMember`
  - `text[]`는 Hibernate 6의 기본 배열 매핑(`List<String>` + `@JdbcTypeCode(SqlTypes.ARRAY)`)을 쓴다. 의존성을 추가하지 않는다
- `domain/profile/ProfileCatalog`: 온보딩 32개 키의 단계·타입·허용 코드·넘어가기 여부·노출 조건을 코드로 정의
  - 추가 정보·체크리스트 키는 이름·타입만 둔다(검증 규칙은 -309)
  - -413 카탈로그 데이터 파일이 생기면 그 파일로 바꿀 수 있게 이 클래스 한 곳에 모은다
- `domain/profile/FollowUpStateRule`: 인계서 4.5 후속 상태 다시 계산
  - 1-4 → 1-4-1 → 1-4-2
  - 2-2 → 2-2-1
  - 3-1 → 3-1-1·3-1-2 → 3-1-3, 예비부부 → `marriage_date` NOT_APPLICABLE
  - 5-2(1-4 또는 3-1)
  - 6-3 → 6-3-1
  - 8-1 → 8-1-1
  - 자녀가 태아면 `is_resident_together` NOT_APPLICABLE
  - 7-1·7-2 배타 선택
- `application/profile/ProfileAnswerWriter`(공통 저장 서비스)
  - 검증 → 후속 상태 계산 → 표 저장 → 출처 키 정리 → 실제 값이 바뀐 경우에만 `input_version` +1(요청당 한 번)
  - 다른 쓰기 API(-244·-245·-309·신청 기록 등)가 부를 공개 메서드로 둔다
- `application/profile/InputVersionIncrementer`
  - `member.input_version` +1을 한 곳에 모은다
  - 이번 티켓에서는 프로필 저장만 연결하고, 다른 쓰기 API 연결은 각 티켓에서 한다
- `application/profile/OnboardingService`: 단계 저장·완료 처리
- `application/profile/ProfileQueryService`: 조회 응답 조립, 출처 판단(`notice_answered_keys`)
- `application/dto/request|response/...`: 위 API의 요청·응답 DTO
- `infrastructure/persistence/`: 표별 Repository 4개
- `presentation/OnboardingApi`·`ProfileApi`(Swagger 계약) + Controller. 또는 기존 `MemberApi`·`MemberController`에 추가(구현 때 기존 크기를 보고 정함)
- `domain/entity/Member.java`
  - `input_version` 매핑과 완료 처리 메서드(`completeOnboarding`) 추가
  - 클래스 Javadoc의 「-281에서 매핑」 문구 정리

### 문서

- `backend/docs/adr/0009-member-profile-column-storage.md` + `backend/docs/adr/README.md` 목록
- `docs/api/notice-analysis-api.md`: U 절(위 3개 API), 변경 이력, 전체 Endpoint 목록
- `backend/src/main/java/com/oinkoink/domain/README.md`: member 모듈 프로필 클래스
- `backend/src/main/resources/db/migration/README.md`: 계정 권한 표의 회원 테이블 수와 새 표 설명
- `docs/result/backend/S15P31A303-281-onboarding-profile.md`: 결과 문서

### 구현 중 바꾼 것 (11/04)

- **JPA 엔티티 → JDBC 저장소**: 위 「값 객체 `Answered*`·절별 엔티티·`HouseholdPerson` 상속」 대신 `MemberProfileRepository`(JdbcClient)가 `ProfileCatalog` 키를 칼럼 이름으로 써서 읽고 쓴다. 114개 항목마다 엔티티 필드와 `@AttributeOverride`를 두 번 적으면 카탈로그와 같은 목록을 손으로 한 번 더 맞춰야 하기 때문이다. 표·칼럼·제약은 그대로이며 카탈로그 ↔ 칼럼 대응 테스트를 둔다. 근거는 ADR 0009에 적었다.
- **`Member` 엔티티**: `input_version`·`profile_completed_at` 쓰기도 JDBC(`MemberInputVersionRepository`·`MemberProfileRepository`)로 한다. JPA와 JDBC가 같은 행을 함께 고치지 않도록 엔티티에는 필드를 더하지 않고 Javadoc만 고쳤다.
- **서비스 이름**: `ProfileAnswerWriter`·`InputVersionIncrementer` 대신 `OnboardingService`(검사·후속 상태·저장 조율)와 `MemberInputVersionService`(다른 쓰기 API가 부르는 공개 서비스). 후속 상태 규칙은 `OnboardingProfile`에 있다.
- **제약 이름**: 63자 제한 때문에 칼럼별 제약은 `ck_mpb__`·`ck_mpe__`·`ck_mpc__`·`ck_mhp__`로 줄였다. `pk_`·`fk_`는 전체 표 이름 그대로다.
- **`profile_updated_at`**: 기존 `touch_profile_updated_at`을 `CREATE OR REPLACE`로 바꿔, 프로필 표 트리거가 회원 행을 갱신할 때(`pg_trigger_depth() > 1`)도 시각을 바꾸게 했다. 기존 함수를 그대로 두면 새 트리거의 갱신이 되돌려진다.
- **API 경로**: 회원 API 묶음(`/api/members/me/term-agreements`)과 같게 `/api/members/me/...`로 두었다.

## 검증 — 단계 → 확인 방법

- 마이그레이션 → `FlywayMigrationTest`, 새 `MemberProfileMigrationTest`(Testcontainers)
  - ANSWERED인데 값 NULL → 거부
  - 값이 있는데 UNKNOWN → 거부
  - 「해당 없음」 빈 배열 + NOT_APPLICABLE → 허용
  - 허용 밖 코드 → 거부
  - 금액 음수 → 거부
  - MEMBER 행에 `is_adopted` → 거부
  - 회원 삭제 시 4개 표 CASCADE
  - 새 표 변경 시 `profile_updated_at` 갱신
- 권한 → `DbRolePermissionTest`
- 카탈로그 ↔ DB 칼럼 일치 → 새 테스트: `ProfileCatalog`의 키(4.4 예외 제외)마다 같은 이름의 칼럼과 `_state` 칼럼이 실제 표에 있는지 `information_schema`로 확인
- 후속 상태 규칙 → `FollowUpStateRuleTest`(단위)
  - 3-1 아니요 → 후속 4개 NOT_APPLICABLE
  - 아니요 → 네 → 후속 NOT_ANSWERED
  - 네 → 네 → 기존 값 유지
  - 1-4 넘어가기 → 1-4-1·1-4-2 UNKNOWN
  - 1-4-1 「그 외 사람」만 → 1-4-2 NOT_APPLICABLE
  - 태아 → `is_resident_together` NOT_APPLICABLE
  - 7-1 해당 없음 + 다른 항목 → 거부
- 입력 버전 → 통합 테스트
  - 한 단계에서 여러 항목 저장 → +1 한 번
  - 같은 값 다시 저장 → 그대로
- API → 통합 테스트(MockMvc + Testcontainers)
  - 단계별 저장 → 조회에 반영
  - 넘어가기 ✕ 항목 UNKNOWN → 400
  - 필수 미답 상태에서 완료 → 오류
  - 완료 → `profile_completed_at` 기록
  - 민수 예시(인계서 6절 온보딩 부분)를 저장 → 조회 결과가 인계서 값과 같음
- 전체 → `./gradlew build`(checkstyle·NullAway·test, Docker Desktop 필요). Windows에서는 `.\gradlew.bat build`
- 실 API 동작 → `bootTestRun`에서 Swagger로 테스트 계정(`qx001`)을 써서 1~8단계 저장 → 완료 → 조회를 한 번 직접 확인. 결과 문서에 기록

## 하지 않을 것

- 판정 입력을 개발용 프로필 파일에서 새 표로 바꾸기, `NOT_EVALUATED` 판단 바꾸기(-402)
  - 지금 판정은 `DevProfile` 파일을 읽는다. 그래서 이 티켓 완료만으로 판정 결과가 바뀌지 않는다. 티켓 본문의 「완료하면 NOT_EVALUATED가 풀린다」는 -402와 함께 충족된다
- 추가 정보·체크리스트 질문의 저장 API와 노출 조건 검증, 공고별 답 `answers_json` 형식(-309). 표와 엔티티는 이 티켓에서 만든다
- 프로필 수정 API(-244), 항목 삭제·내보내기(-245), 계정 삭제(-248)
- 다른 쓰기 API(신청 기록·상태 변경·제출 기록·배점 항목)에 입력 버전 처리 연결: 각 티켓에서 `InputVersionIncrementer`를 부른다
- `profile_json` 칼럼·CHECK 제거
- 판정 계약 `not_applicable_fields` 추가(-414)
- FE 연동(-331·-323)

## 열린 질문

1. ~~2절 칼럼 타입~~ → **결정(11/04 사용자)**: 인계서 「제안 타입」을 믿고 저장 대상 122개(표 4개)를 이 티켓에서 모두 만든다. 코드 칼럼(`disability_severity`, `national_merit_category` 등)은 `varchar`로만 두고, 허용 값 CHECK는 값이 확정된 뒤 새 마이그레이션으로 추가한다. 카탈로그 200개 중 공고 전용 10개는 기존 `notice_specific_response`를 쓰고, 결격·계산·안내 68개는 저장하지 않는다(인계서 5절).
   - 추가 결정(11/04 사용자): 2-4 후보 7개도 확정이므로 `member_profile_extra`에 넣는다. 타입은 이름으로 정했다: `rent_to_income_ratio` numeric(9,4), `dependent_siblings`·`income_work_period` integer, `household_income_recognized_amount`·`household_real_estate_value` bigint, `parents_family_status` varchar, `is_private_rental_lessee` boolean. 저장 대상은 인계서 5절 검산과 같은 122개가 된다.
2. **1-3 전입일 넘어가기**: UX 최종안 본문은 「필수」, 넘어가기 링크 목록과 카탈로그는 「○」다. 카탈로그(○)를 따른다.
3. **완료 조건**: 넘어가기 ✕ 항목이 모두 `ANSWERED`(또는 노출 조건 때문에 `NOT_APPLICABLE`)이면 완료할 수 있다. 넘어가기 ○ 항목은 `UNKNOWN`이어도 된다(인계서 4.9). `NOT_ANSWERED`가 남은 ○ 항목도 완료를 막는다(최종 확인 화면까지 왔다면 모든 질문을 지나갔기 때문이다).
4. **API 경로·형식**: 위 3개 경로와 「단계 단위로 통째로 저장」 방식으로 FE(-331)와 맞춰도 될까요? FE 담당과 확인이 필요하면 명세 초안을 먼저 공유한다.
5. **ADR 작성**: 인계서는 「백엔드 회의에서 최종 확정 후 ADR」이라고 한다. 이미 확정됐으므로 이 MR에 ADR을 `Accepted`로 넣는다.
