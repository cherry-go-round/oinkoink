# S15P31A303-402 — 판정 요청 입력을 개발용 프로필 파일에서 회원 저장 데이터로 전환

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-402
- 브랜치: `feat/S15P31A303-402-judgment-member-profile` (origin/develop `8218b2b`에서 분리)
- 계획서: [S15P31A303-402-judgment-member-profile.md](../../plan/backend/S15P31A303-402-judgment-member-profile.md) (11/05 지영 확정, D1~D6 모두 A)
- 한 줄 요약: A1·A2·목록 다건 판정이 개발용 파일(`DevProfileStore`, `minsu.json`) 대신 회원 저장 프로필(B1 표)로 판정 요청을 만든다. 온보딩을 마친 회원은 판정을 받고, 마치지 않은 회원은 판정 API 없이 `NOT_EVALUATED`다. 엔진의 옛 이름 요청 변환을 지우고 엔진 버전을 0.5.1로 올렸고, 쓰지 않는 `member.profile_json`을 지웠다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `member/application/MemberProfileQuery.java` (새 파일) | 다른 모듈이 부르는 공개 조회. 온보딩을 마친 회원의 표 3개 칸(값·상태), 자녀·세대원 행, 입력 버전, 이력 인지를 돌려준다(D1) |
| `member/domain/profile/HouseholdPerson.java` (새 파일) | 자녀·세대원 한 사람(행 id·종류·관계·칸별 값·상태) |
| `member/infrastructure/persistence/MemberProfileRepository.java` | `findHouseholdPersons`(CHILD·MEMBER 행 전부, 6칸), `findProfileHeader`(완료 시각·입력 버전·이력 인지) |
| `judgment/infrastructure/profile/MemberProfileSnapshotReader.java` (새 파일) | 저장 프로필 → 판정 요청 사람 스냅샷. 상태별 나누기, 지역 코드 → 이름, 행 → `members` |
| `judgment/infrastructure/profile/DevProfileStore.java`, `resources/dev/profiles/minsu.json` | 지움 |
| `judgment/infrastructure/client/ProfileSnapshot.java`·`JudgmentRequestFactory.java` | 해당 없음 칸, 공고별 선택값 만들기(`createNoticeContext`, D4) |
| `judgment/infrastructure/client/dto/Person.java`·`Member.java`·`Condition.java` | -414 계약 칸: `not_applicable_fields`, `unknown_fields` |
| `judgment/application/NoticeAssessmentService.java`·`NoticeJudgmentService.java`·`AssessmentRecordReuse.java` | 새 리더 사용, `kakao_subject` 진입점 삭제(회원 id 하나로, D5), 다건에도 내 신청 구분(A6) |
| `judgment/infrastructure/persistence/JudgmentTargetReader.java` | `findMember(String)`·`TokenMember` 삭제, `findMyTrackIds`(다건) 추가 |
| `judgment/application/ConditionAssembler.java` | `findRelations`가 엔진이 만드는 배우자 `SPOUSE`를 관계 SPOUSE로 본다 |
| `resources/application.yml` | `engine-version` 기본값 0.5.1 |
| `resources/db/migration/V202611051353__drop_member_profile_json.sql` (새 파일) | 회원 행 트리거 함수를 `profile_json` 없이 바꾸고, CHECK 4개와 칼럼을 지운다(D6) |
| `ai/src/oinkoink_ai/judgment/legacy_fields.py`·`engine.py` | 요청 쪽 옛 이름 변환(-414 D2) 삭제, `ENGINE_VERSION` 0.5.1 |
| 테스트 | 새 `MemberProfileSnapshotReaderTest`(실제 DB 3건), `profile-fixture.sql`(민수 B1 행), 서비스·조립·요청·마이그레이션 테스트 수정·추가, ai `test_legacy_fields.py` 요청 절 삭제 |
| 문서 | judgment README(「회원 프로필 → 판정 요청」 절), 도메인 README, `docs/api/notice-analysis-api.md` U2 완료 절, ai `api/README.md`, `ai/eval/README.md` 판정 개방 기록(11/05 청년매입·일반매입 닫기) |

## 3. 코드

### 프로필을 읽는 길 (D1)

judgment는 member의 저장소를 바로 부르지 않고 `MemberProfileQuery` 하나만 부른다. 표가 셋으로 나뉜 것, 인원 4칸을 MAP으로 묶는 것, 자녀·세대원이 한 표라는 것은 member 안에 남는다. 돌려주는 값은 member 도메인 값(`ProfileAnswer`·`HouseholdPerson`)이고 엔티티가 아니다. judgment가 notice를 `NoticeTrackQuery`로 읽는 방식과 같다. 의존 방향은 judgment → member라 `DependencyRulesTest`의 모듈 순서를 지킨다.

### 상태별 나누기와 지역 이름

`MemberProfileSnapshotReader.split`이 칸마다 상태를 보고 한 곳에만 넣는다. ANSWERED → facts, UNKNOWN → 모름, NOT_APPLICABLE → 해당 없음(목록 칸의 빈 목록도), NOT_ANSWERED·행 없음 → 키 없음이다. 지역은 이름이 `_sido`·`_sigungu`로 끝나는 칸의 5자리 코드만 `housing.region` 한 번 조회로 바꾼다. 같은 모양의 값이 다른 칸에 있어도 건드리지 않게 칸 이름으로 좁혔다. 표에 없는 코드는 그대로 보낸다(지어내지 않음).

`JudgmentRequestFactory.createPerson`은 해당 없음도 모름과 같은 규칙으로 합친다. 이 공고에서 답하면 해당 없음에서 빼고, 이 공고에서 모름이면 해당 없음에서도 뺀다. 지금은 공고 답이 늘 비어 있어(D4) 실제로는 프로필 값이 그대로 간다.

### 공고별 값 (D4)

`createNoticeContext(공고 버전, 내 신청 구분)`이 내 신청 구분(A6)만 넣고 나머지는 빈 값으로 만든다. 신청 상태·제출 단계·선택값·공고 전용 답은 쓰는 API가 아직 없다(개발 서버 `notice_specific_response`·`housing_application_record` 0행). 빈 값을 한 곳에서 만들어, 저장 API가 생기면 이 메서드와 부르는 곳만 바꾸면 된다. 다건 판정도 공고마다 A6 값을 싣도록 `findMyTrackIds`로 한 번에 읽는다(전에는 파일 값이었다).

### 진입점 정리 (D5)

다건 `findNoticeJudgmentSummaries`는 회원 id 하나만 받는다. 부르는 곳 없는 단건 `getNoticeJudgment`도 회원 id로 바꾸고 남겼다. 재사용 회귀 테스트 20개(`NoticeJudgmentRecordTest`)가 이 경로로 돈다. 이 경로의 화면 이름표(`AskFieldLabeler`, Jira 25번)는 A1·A2·A3 응답에 나가지 않아 고치지 않았다.

### `profile_json` 제거 (D6)

회원 행 BEFORE UPDATE 트리거 함수가 `NEW.profile_json`을 읽어서, 칼럼만 지우면 회원 행을 고칠 때마다 실패한다. 그래서 같은 파일에서 함수를 먼저 `profile_completed_at`만 보게 바꾸고(-281의 중첩 단계 규칙은 그대로), 그다음 CHECK 4개(`ck_member__profile_object`·`subjects_array`·`fact_items_array`·`facts_required_keys`)와 칼럼을 지운다. 계획서에는 「CHECK 5개」라고 적었지만 실제는 4개다(NOT NULL은 칼럼과 함께 사라진다).

### 가독성 검토

- 공개 메서드의 처리 순서: `NoticeAssessmentService.prepare`는 공고 버전 → 회원 → 스냅샷(없으면 NOT_EVALUATED) → 판정 개방 → 내 신청 구분 → 요청 순서가 한 메서드에 보인다. 파일 시절의 `createRequest`(공고 답 덮어쓰기) 단계를 지워 한 단계 줄었다.
- 같은 타입의 위치 인자: `Person`·`Member`·`ProfileSnapshot`에 목록 하나씩 늘었다(모름 다음 해당 없음). 생성부는 `JudgmentRequestFactory`·리더 두 곳이고, 테스트 생성부는 인자를 줄마다 맞춰 고쳤다. 같은 `List<String>` 둘이 이웃이라 뒤바뀌어도 컴파일이 막지 못한다. 리더 단위 테스트가 두 목록을 따로 확인한다.
- 남은 한계: `NoticeContext`의 7개 위치 인자는 그대로다(외부 계약 DTO라 바꾸지 않음). 빈 값 규칙을 `createNoticeContext` 한 곳에 모아 생성부를 하나로 줄였다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `.venv/Scripts/python.exe -m pytest -q -p no:cacheprovider` | 1126 passed, 38 skipped (요청 변환 테스트 4개를 지워 1130 → 1126) |
| `backend/`에서 `./gradlew build` | BUILD SUCCESSFUL. 테스트 525개 통과(실패 0). checkstyle·NullAway 컴파일 통과. `DependencyRulesTest` 5개 통과, 동결 목록(`config/archunit/`) 변화 없음. 새 `MemberProfileSnapshotReaderTest` 3개, `MemberProfileMigrationTest` 8개(+1) 통과. 첫 실행은 테스트 2개(픽스처의 옛 키, 같은 공고 id 목)와 checkstyle 2건(줄 길이, import 순서)이 실패해 고친 뒤 다시 돌렸다 |
| 개발 DB에서 qx12 B1 행 SQL을 `BEGIN … ROLLBACK`으로 시험 | `INSERT 0 1`, 되돌린 뒤 0행. 제약 위반 없음(값은 남기지 않음) |
| 개발 DB `supply_type_mapping` 닫기(11/05 13:30:31) | `UPDATE 2`, 청년매입·일반매입 `false`, 든든주택·국민임대 `true` 그대로 |

- 생략·실행 불가 항목과 이유:
  - 개발 서버에서 A2를 실제로 불러 보는 확인(qx12 `JUDGED`, 온보딩 미완료 계정 `NOT_EVALUATED`)은 배포 뒤라 MR 전에는 할 수 없다.
  - 판정 API를 직접 불러 닫은 두 상품이 `NOT_SUPPORTED`인지는 보지 않았다. 백엔드가 요청마다 DB 값을 읽는 코드(`JudgmentTargetReader`)만 확인했다.
- 최신 기준 브랜치 반영 여부: origin/develop `8218b2b`에서 분리했다. 그 뒤 develop에 CI 커밋 1개(`722445f`, -459 `.gitlab-ci.yml`)만 더해졌고 이 브랜치 파일과 겹치지 않는다. 커밋 뒤 rebase한다.
- Jira: -402 본문 끝에 「(11/05 추가) 계획 확정과 구현에서 정한 것」(D1~D6, 25번·7번)을 붙였고, 옮긴 완료 기준 「공고 전용 답은 그 공고 버전 요청에만 실린다」에 「-309로 옮김」을 적었다. -309에는 그 기준과 연결 위치를 댓글로 남겼다(본문이 길어 다시 쓰지 않음).

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「공고 전용 답은 그 공고 버전 요청(상세·다건 모두)에만 실린다」: 답을 쓰는 API(-309)와 다건 요청 칸(-392)이 없어 확인할 수 없다. 계획서 D4대로 -309로 옮겼다(Jira -402 본문·-309 댓글).
  - 「개발용 파일에 기대던 개발 서버 데이터가 DB 기반으로 옮겨진다」: 테스트는 옮겼다. 개발 서버 qx12은 배포 직후 아래 SQL을 넣어야 끝난다(D3 A안).
  - 공통 「코드 리뷰 및 병합」: MR 전이다.
- 남은 작업·위험:
  - 계산 칼럼(D2): -416 전까지 수급자·차상위·한부모 등 계산 칼럼을 읽는 조건은 입력 필요다. 평가셋은 이 칸을 직접 넣어 판정하므로 실제 회원 결과보다 좋게 나온다. -416을 바로 다음에 한다.
  - qx12 결과가 지금(파일)과 달라진다. 부모 소득·자산·생존 칸은 넣을 데가 없고(-456), 거주지(서울 관악구)·세대주(예)는 파일에 없던 값을 정해 넣는다.
  - 엔진 0.5.1로 기존 판정 기록은 재사용되지 않고 한 번씩 다시 판정된다.
  - D6 마이그레이션은 DB 변경이라 머지 전 가은님(-281 담당) 승인이 필요하다.
  - 배포 순서: ai-api(요청 변환 삭제)가 backend보다 먼저 뜨는 몇 분 동안 옛 백엔드가 보내는 qx12의 옛 이름 요청은 미입력으로 판정된다. 개발 서버에서만 생기는 짧은 차이다.
- 전달 상태: 미커밋·미push·MR 없음.

### 배포 직후 개발 서버에 넣을 qx12 프로필 (D3 A안)

소유자 계정으로 실행한다(`docker exec -i oinkoink-postgres psql -U oinkoink -d oinkoink`). 되돌리기는 `delete from housing.member_profile_basic where member_id = 16;`이다.

```sql
insert into housing.member_profile_basic (
    member_id,
    birth_date, birth_date_state,
    residence_sido, residence_sido_state,
    residence_sigungu, residence_sigungu_state,
    residence_move_in_date_state,
    has_co_registered_members, has_co_registered_members_state,
    co_registered_relations, co_registered_relations_state,
    co_registered_counts_state,
    is_household_head, is_household_head_state,
    is_university_student, is_university_student_state,
    is_job_seeker, is_job_seeker_state,
    graduation_date_state,
    is_married_or_engaged, is_married_or_engaged_state,
    marriage_date_state, is_engaged_state, spouse_has_income_state, spouse_monthly_income_state,
    has_children, has_children_state,
    owns_house, owns_house_state,
    household_member_owns_house_state,
    applicant_monthly_income, applicant_monthly_income_state, applicant_monthly_income_as_of,
    applicant_total_assets, applicant_total_assets_state, applicant_total_assets_as_of,
    owns_car, owns_car_state,
    applicant_car_value_state,
    welfare_qualifications, welfare_qualifications_state,
    registered_disabled_relations, registered_disabled_relations_state,
    has_subscription_account, has_subscription_account_state,
    subscription_join_date_state,
    subscription_payment_count, subscription_payment_count_state,
    subscription_payment_amount_state)
values (
    16,
    date '1999-05-14', 'ANSWERED',
    '11000', 'ANSWERED',
    '11620', 'ANSWERED',
    'UNKNOWN',
    false, 'ANSWERED',
    '{}', 'NOT_APPLICABLE',
    'NOT_APPLICABLE',
    true, 'ANSWERED',
    false, 'ANSWERED',
    false, 'ANSWERED',
    'NOT_APPLICABLE',
    false, 'ANSWERED',
    'NOT_APPLICABLE', 'NOT_APPLICABLE', 'NOT_APPLICABLE', 'NOT_APPLICABLE',
    false, 'ANSWERED',
    false, 'ANSWERED',
    'NOT_APPLICABLE',
    2800000, 'ANSWERED', date '2026-11-05',
    50000000, 'ANSWERED', date '2026-11-05',
    false, 'ANSWERED',
    'NOT_APPLICABLE',
    '{}', 'NOT_APPLICABLE',
    '{}', 'ANSWERED',
    true, 'ANSWERED',
    'UNKNOWN',
    15, 'ANSWERED',
    'UNKNOWN');
```

옛 파일 값 → 카탈로그 키: `is_married` false → `is_married_or_engaged` false(혼인 후속 칸은 해당 없음), `owns_house_self` → `owns_house`, `study_work_status` EMPLOYED → `is_university_student`·`is_job_seeker` false, 수급·차상위·한부모 false → `welfare_qualifications` 해당 없음(빈 목록), `is_disabled` false → `registered_disabled_relations` 빈 목록(없음), `monthly_income`·`total_asset`·`car_value` 0 → `applicant_monthly_income`·`applicant_total_assets`·`owns_car` false, 청약 15회 → `has_subscription_account`·`subscription_payment_count`. 부모 두 명(같은 등본 아님)은 `has_co_registered_members` false다.
