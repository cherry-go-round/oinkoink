-- 추가 정보·체크리스트 코드 칼럼 허용 값 CHECK (S15P31A303-447) · PostgreSQL 18.x
-- 컬럼 카탈로그 1.0.2에서 선택지를 확정한 코드 칼럼 12개에만 건다(-281 파일 머리말 「값이 확정되면 새 파일로 더한다」).
-- 선택지를 아직 정하지 못한 칼럼(long_jeonse_minus_exception·national_merit_mpva_rank·non_housing_residence_type·vulnerable_housing_type)과
-- 2-4 검토 후보 parents_family_status는 걸지 않는다. 코드는 카탈로그 options와 같아야 한다(BE MemberProfileMigrationTest가 대조).
-- 「해당 없음」은 하나 고르는 칼럼은 코드 NONE, 목록 칼럼은 빈 배열(ANSWERED)이다. NULL은 기존 값-상태 CHECK가 다룬다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 코드를 더할 때는 새 파일로 제약을 바꾼다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

ALTER TABLE housing."member_profile_extra" ADD CONSTRAINT ck_mpe__disability_severity_codes CHECK ("disability_severity" IN ('SEVERE','NOT_SEVERE'));
ALTER TABLE housing."member_profile_extra" ADD CONSTRAINT ck_mpe__last_school_type_codes CHECK ("last_school_type" IN ('HIGH_SCHOOL','UNIVERSITY','JUNIOR_COLLEGE','TECHNICAL_SCHOOL','POLYTECHNIC','REMOTE_UNIVERSITY','CORPORATE_UNIVERSITY','GRADUATE_SCHOOL','CREDIT_BANK','FOREIGN_UNIVERSITY','FOREIGN_HIGH_SCHOOL','MIDDLE_SCHOOL'));
ALTER TABLE housing."member_profile_extra" ADD CONSTRAINT ck_mpe__parents_recipient_benefit_types_codes CHECK ("parents_recipient_benefit_types" <@ ARRAY['LIVELIHOOD','MEDICAL','HOUSING','EDUCATION']::text[]);
ALTER TABLE housing."member_profile_extra" ADD CONSTRAINT ck_mpe__parents_recipient_status_codes CHECK ("parents_recipient_status" <@ ARRAY['RECIPIENT','NEAR_POOR','SINGLE_PARENT']::text[]);
ALTER TABLE housing."member_profile_extra" ADD CONSTRAINT ck_mpe__rental_move_reason_codes CHECK ("rental_move_reason" IN ('CHILDBIRTH','ELDERLY_PARENT_SUPPORT','HOUSEHOLD_MEMBER_DEATH','OTHER_HOUSEHOLD_CHANGE','NONE'));
ALTER TABLE housing."member_profile_extra" ADD CONSTRAINT ck_mpe__spouse_disability_type_codes CHECK ("spouse_disability_type" IN ('INTELLECTUAL','MENTAL','SEVERE_BRAIN_LESION','OTHER'));
ALTER TABLE housing."member_profile_extra" ADD CONSTRAINT ck_mpe__subscription_account_type_codes CHECK ("subscription_account_type" IN ('COMPREHENSIVE_SAVINGS','SUBSCRIPTION_SAVINGS','SUBSCRIPTION_DEPOSIT','SUBSCRIPTION_INSTALLMENT'));
ALTER TABLE housing."member_profile_extra" ADD CONSTRAINT ck_mpe__university_school_type_codes CHECK ("university_school_type" IN ('UNIVERSITY','JUNIOR_COLLEGE','TECHNICAL_SCHOOL','POLYTECHNIC','REMOTE_UNIVERSITY','CORPORATE_UNIVERSITY','GRADUATE_SCHOOL','CREDIT_BANK'));
ALTER TABLE housing."member_profile_checklist" ADD CONSTRAINT ck_mpc__long_term_care_grade_codes CHECK ("long_term_care_grade" IN ('GRADE_1','GRADE_2','GRADE_3','GRADE_4','GRADE_5','COGNITIVE_SUPPORT','NONE'));
ALTER TABLE housing."member_profile_checklist" ADD CONSTRAINT ck_mpc__minor_head_exception_type_codes CHECK ("minor_head_exception_type" IN ('HAS_CHILD','SUPPORTS_SIBLINGS','FOREIGN_PARENT_SINGLE_PARENT','NONE'));
ALTER TABLE housing."member_profile_checklist" ADD CONSTRAINT ck_mpc__national_merit_category_codes CHECK ("national_merit_category" IN ('NATIONAL_MERIT','VETERANS_COMPENSATION','MAY_18_MERIT','SPECIAL_MISSION_MERIT','MILITARY_POLICE_EQUIVALENT','WAR_VETERAN','AGENT_ORANGE'));
ALTER TABLE housing."member_profile_checklist" ADD CONSTRAINT ck_mpc__national_merit_injury_grade_codes CHECK ("national_merit_injury_grade" IN ('GRADE_1','GRADE_2','GRADE_3','GRADE_4','GRADE_5','GRADE_6','GRADE_7','NONE'));

COMMENT ON CONSTRAINT ck_mpe__disability_severity_codes ON housing."member_profile_extra" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpe__last_school_type_codes ON housing."member_profile_extra" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpe__parents_recipient_benefit_types_codes ON housing."member_profile_extra" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpe__parents_recipient_status_codes ON housing."member_profile_extra" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpe__rental_move_reason_codes ON housing."member_profile_extra" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpe__spouse_disability_type_codes ON housing."member_profile_extra" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpe__subscription_account_type_codes ON housing."member_profile_extra" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpe__university_school_type_codes ON housing."member_profile_extra" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpc__long_term_care_grade_codes ON housing."member_profile_checklist" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpc__minor_head_exception_type_codes ON housing."member_profile_checklist" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpc__national_merit_category_codes ON housing."member_profile_checklist" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
COMMENT ON CONSTRAINT ck_mpc__national_merit_injury_grade_codes ON housing."member_profile_checklist" IS '카탈로그(S15P31A303-447)가 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';
