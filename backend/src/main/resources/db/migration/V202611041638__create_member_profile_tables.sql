-- 회원 프로필 저장 표 (S15P31A303-281) · PostgreSQL 18.x
-- 저장 방식 B1(ADR 0009): 컬럼 카탈로그(11/04 확정본) 항목마다 값 칼럼 + {칼럼}_state 칼럼을 둔다.
-- member.profile_json은 더 쓰지 않는다. 칼럼 제거는 판정 입력 전환(-402)과 순서를 맞춰 새 파일로 한다.
-- 칼럼 이름은 카탈로그 컬럼명과 같다. 예외: co_registered_counts → 인원 4칸, children[]·household_members → member_household_person 행.
-- 추가 정보·체크리스트 칼럼 타입은 카탈로그에 없어 인계서의 제안 타입을 따른다(2-4 7개는 이름으로 정함). 코드 칼럼의 허용 값 CHECK는 값이 확정되면 새 파일로 더한다.
-- V202610301100__create_db_roles.sql 표의 "회원 테이블"에 더하는 backend 전용 테이블이다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 바꿀 것은 새 파일로 추가한다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

CREATE DOMAIN housing.answer_state AS varchar(16)
    CONSTRAINT ck_answer_state__values CHECK (VALUE IN ('ANSWERED','NOT_APPLICABLE','UNKNOWN','NOT_ANSWERED'));

COMMENT ON DOMAIN housing.answer_state IS '프로필 항목의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음. UNKNOWN·NOT_ANSWERED는 조건 충족으로 보지 않는다.';


CREATE TABLE housing."member_profile_basic" (
    "member_id" bigint CONSTRAINT nn_mpb__member_id NOT NULL,
    "birth_date" date,
    "birth_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__birth_date_state NOT NULL,
    "residence_sido" varchar(128),
    "residence_sido_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__residence_sido_state NOT NULL,
    "residence_sigungu" varchar(128),
    "residence_sigungu_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__residence_sigungu_state NOT NULL,
    "residence_move_in_date" date,
    "residence_move_in_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__residence_move_in_date_state NOT NULL,
    "has_co_registered_members" boolean,
    "has_co_registered_members_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__has_co_registered_members_state NOT NULL,
    "co_registered_relations" text[],
    "co_registered_relations_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__co_registered_relations_state NOT NULL,
    "parent_count" integer,
    "grandparent_count" integer,
    "spouse_parent_or_grandparent_count" integer,
    "grandchild_count" integer,
    "co_registered_counts_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__co_registered_counts_state NOT NULL,
    "is_household_head" boolean,
    "is_household_head_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__is_household_head_state NOT NULL,
    "is_university_student" boolean,
    "is_university_student_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__is_university_student_state NOT NULL,
    "is_job_seeker" boolean,
    "is_job_seeker_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__is_job_seeker_state NOT NULL,
    "graduation_date" date,
    "graduation_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__graduation_date_state NOT NULL,
    "is_married_or_engaged" boolean,
    "is_married_or_engaged_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__is_married_or_engaged_state NOT NULL,
    "marriage_date" date,
    "marriage_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__marriage_date_state NOT NULL,
    "is_engaged" boolean,
    "is_engaged_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__is_engaged_state NOT NULL,
    "spouse_has_income" boolean,
    "spouse_has_income_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__spouse_has_income_state NOT NULL,
    "spouse_monthly_income" bigint,
    "spouse_monthly_income_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__spouse_monthly_income_state NOT NULL,
    "spouse_monthly_income_as_of" date,
    "has_children" boolean,
    "has_children_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__has_children_state NOT NULL,
    "owns_house" boolean,
    "owns_house_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__owns_house_state NOT NULL,
    "household_member_owns_house" boolean,
    "household_member_owns_house_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__household_member_owns_house_state NOT NULL,
    "applicant_monthly_income" bigint,
    "applicant_monthly_income_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__applicant_monthly_income_state NOT NULL,
    "applicant_monthly_income_as_of" date,
    "applicant_total_assets" bigint,
    "applicant_total_assets_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__applicant_total_assets_state NOT NULL,
    "applicant_total_assets_as_of" date,
    "owns_car" boolean,
    "owns_car_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__owns_car_state NOT NULL,
    "applicant_car_value" bigint,
    "applicant_car_value_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__applicant_car_value_state NOT NULL,
    "applicant_car_value_as_of" date,
    "welfare_qualifications" text[],
    "welfare_qualifications_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__welfare_qualifications_state NOT NULL,
    "registered_disabled_relations" text[],
    "registered_disabled_relations_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__registered_disabled_relations_state NOT NULL,
    "has_subscription_account" boolean,
    "has_subscription_account_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__has_subscription_account_state NOT NULL,
    "subscription_join_date" date,
    "subscription_join_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__subscription_join_date_state NOT NULL,
    "subscription_payment_count" integer,
    "subscription_payment_count_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__subscription_payment_count_state NOT NULL,
    "subscription_payment_amount" bigint,
    "subscription_payment_amount_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpb__subscription_payment_amount_state NOT NULL,
    "notice_answered_keys" text[] DEFAULT '{}' CONSTRAINT nn_mpb__notice_answered_keys NOT NULL,
    "updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_mpb__updated_at NOT NULL,
    CONSTRAINT pk_member_profile_basic PRIMARY KEY ("member_id"),
    CONSTRAINT fk_member_profile_basic__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE,
    CONSTRAINT ck_mpb__birth_date_state CHECK (("birth_date_state" = 'ANSWERED') = ("birth_date" IS NOT NULL)),
    CONSTRAINT ck_mpb__residence_sido_state CHECK (("residence_sido_state" = 'ANSWERED') = ("residence_sido" IS NOT NULL)),
    CONSTRAINT ck_mpb__residence_sigungu_state CHECK (("residence_sigungu_state" = 'ANSWERED') = ("residence_sigungu" IS NOT NULL)),
    CONSTRAINT ck_mpb__residence_move_in_date_state CHECK (("residence_move_in_date_state" = 'ANSWERED') = ("residence_move_in_date" IS NOT NULL)),
    CONSTRAINT ck_mpb__has_co_registered_members_state CHECK (("has_co_registered_members_state" = 'ANSWERED') = ("has_co_registered_members" IS NOT NULL)),
    CONSTRAINT ck_mpb__co_registered_relations_state CHECK (("co_registered_relations_state" IN ('ANSWERED','NOT_APPLICABLE')) = ("co_registered_relations" IS NOT NULL)),
    CONSTRAINT ck_mpb__co_registered_relations_na_empty CHECK ("co_registered_relations_state" <> 'NOT_APPLICABLE' OR cardinality("co_registered_relations") = 0),
    CONSTRAINT ck_mpb__co_registered_relations_codes CHECK ("co_registered_relations" <@ ARRAY['SPOUSE','CHILD','PARENT','GRANDPARENT','SPOUSE_PARENT_OR_GRANDPARENT','GRANDCHILD','OTHER']::text[]),
    CONSTRAINT ck_mpb__parent_count_range CHECK ("parent_count" >= 0),
    CONSTRAINT ck_mpb__grandparent_count_range CHECK ("grandparent_count" >= 0),
    CONSTRAINT ck_mpb__spouse_parent_or_grandparent_count_range CHECK ("spouse_parent_or_grandparent_count" >= 0),
    CONSTRAINT ck_mpb__grandchild_count_range CHECK ("grandchild_count" >= 0),
    CONSTRAINT ck_mpb__co_registered_counts_state CHECK (CASE WHEN "co_registered_counts_state" = 'ANSWERED' THEN "parent_count" IS NOT NULL AND "grandparent_count" IS NOT NULL AND "spouse_parent_or_grandparent_count" IS NOT NULL AND "grandchild_count" IS NOT NULL ELSE NOT ("parent_count" IS NOT NULL OR "grandparent_count" IS NOT NULL OR "spouse_parent_or_grandparent_count" IS NOT NULL OR "grandchild_count" IS NOT NULL) END),
    CONSTRAINT ck_mpb__is_household_head_state CHECK (("is_household_head_state" = 'ANSWERED') = ("is_household_head" IS NOT NULL)),
    CONSTRAINT ck_mpb__is_university_student_state CHECK (("is_university_student_state" = 'ANSWERED') = ("is_university_student" IS NOT NULL)),
    CONSTRAINT ck_mpb__is_job_seeker_state CHECK (("is_job_seeker_state" = 'ANSWERED') = ("is_job_seeker" IS NOT NULL)),
    CONSTRAINT ck_mpb__graduation_date_state CHECK (("graduation_date_state" = 'ANSWERED') = ("graduation_date" IS NOT NULL)),
    CONSTRAINT ck_mpb__is_married_or_engaged_state CHECK (("is_married_or_engaged_state" = 'ANSWERED') = ("is_married_or_engaged" IS NOT NULL)),
    CONSTRAINT ck_mpb__marriage_date_state CHECK (("marriage_date_state" = 'ANSWERED') = ("marriage_date" IS NOT NULL)),
    CONSTRAINT ck_mpb__is_engaged_state CHECK (("is_engaged_state" = 'ANSWERED') = ("is_engaged" IS NOT NULL)),
    CONSTRAINT ck_mpb__spouse_has_income_state CHECK (("spouse_has_income_state" = 'ANSWERED') = ("spouse_has_income" IS NOT NULL)),
    CONSTRAINT ck_mpb__spouse_monthly_income_state CHECK (("spouse_monthly_income_state" = 'ANSWERED') = ("spouse_monthly_income" IS NOT NULL)),
    CONSTRAINT ck_mpb__spouse_monthly_income_range CHECK ("spouse_monthly_income" >= 0),
    CONSTRAINT ck_mpb__spouse_monthly_income_as_of CHECK (("spouse_monthly_income" IS NOT NULL) = ("spouse_monthly_income_as_of" IS NOT NULL)),
    CONSTRAINT ck_mpb__has_children_state CHECK (("has_children_state" = 'ANSWERED') = ("has_children" IS NOT NULL)),
    CONSTRAINT ck_mpb__owns_house_state CHECK (("owns_house_state" = 'ANSWERED') = ("owns_house" IS NOT NULL)),
    CONSTRAINT ck_mpb__household_member_owns_house_state CHECK (("household_member_owns_house_state" = 'ANSWERED') = ("household_member_owns_house" IS NOT NULL)),
    CONSTRAINT ck_mpb__applicant_monthly_income_state CHECK (("applicant_monthly_income_state" = 'ANSWERED') = ("applicant_monthly_income" IS NOT NULL)),
    CONSTRAINT ck_mpb__applicant_monthly_income_range CHECK ("applicant_monthly_income" >= 0),
    CONSTRAINT ck_mpb__applicant_monthly_income_as_of CHECK (("applicant_monthly_income" IS NOT NULL) = ("applicant_monthly_income_as_of" IS NOT NULL)),
    CONSTRAINT ck_mpb__applicant_total_assets_state CHECK (("applicant_total_assets_state" = 'ANSWERED') = ("applicant_total_assets" IS NOT NULL)),
    CONSTRAINT ck_mpb__applicant_total_assets_range CHECK ("applicant_total_assets" >= 0),
    CONSTRAINT ck_mpb__applicant_total_assets_as_of CHECK (("applicant_total_assets" IS NOT NULL) = ("applicant_total_assets_as_of" IS NOT NULL)),
    CONSTRAINT ck_mpb__owns_car_state CHECK (("owns_car_state" = 'ANSWERED') = ("owns_car" IS NOT NULL)),
    CONSTRAINT ck_mpb__applicant_car_value_state CHECK (("applicant_car_value_state" = 'ANSWERED') = ("applicant_car_value" IS NOT NULL)),
    CONSTRAINT ck_mpb__applicant_car_value_range CHECK ("applicant_car_value" >= 0),
    CONSTRAINT ck_mpb__applicant_car_value_as_of CHECK (("applicant_car_value" IS NOT NULL) = ("applicant_car_value_as_of" IS NOT NULL)),
    CONSTRAINT ck_mpb__welfare_qualifications_state CHECK (("welfare_qualifications_state" IN ('ANSWERED','NOT_APPLICABLE')) = ("welfare_qualifications" IS NOT NULL)),
    CONSTRAINT ck_mpb__welfare_qualifications_na_empty CHECK ("welfare_qualifications_state" <> 'NOT_APPLICABLE' OR cardinality("welfare_qualifications") = 0),
    CONSTRAINT ck_mpb__welfare_qualifications_codes CHECK ("welfare_qualifications" <@ ARRAY['LIVELIHOOD','MEDICAL','HOUSING','EDUCATION','NEAR_POOR','SINGLE_PARENT','OTHER']::text[]),
    CONSTRAINT ck_mpb__registered_disabled_relations_state CHECK (("registered_disabled_relations_state" IN ('ANSWERED','NOT_APPLICABLE')) = ("registered_disabled_relations" IS NOT NULL)),
    CONSTRAINT ck_mpb__registered_disabled_relations_na_empty CHECK ("registered_disabled_relations_state" <> 'NOT_APPLICABLE' OR cardinality("registered_disabled_relations") = 0),
    CONSTRAINT ck_mpb__registered_disabled_relations_codes CHECK ("registered_disabled_relations" <@ ARRAY['SELF','SPOUSE','CHILD','PARENT','GRANDPARENT','SPOUSE_PARENT_OR_GRANDPARENT','GRANDCHILD']::text[]),
    CONSTRAINT ck_mpb__has_subscription_account_state CHECK (("has_subscription_account_state" = 'ANSWERED') = ("has_subscription_account" IS NOT NULL)),
    CONSTRAINT ck_mpb__subscription_join_date_state CHECK (("subscription_join_date_state" = 'ANSWERED') = ("subscription_join_date" IS NOT NULL)),
    CONSTRAINT ck_mpb__subscription_payment_count_state CHECK (("subscription_payment_count_state" = 'ANSWERED') = ("subscription_payment_count" IS NOT NULL)),
    CONSTRAINT ck_mpb__subscription_payment_count_range CHECK ("subscription_payment_count" >= 0),
    CONSTRAINT ck_mpb__subscription_payment_amount_state CHECK (("subscription_payment_amount_state" = 'ANSWERED') = ("subscription_payment_amount" IS NOT NULL)),
    CONSTRAINT ck_mpb__subscription_payment_amount_range CHECK ("subscription_payment_amount" >= 0)
);

COMMENT ON TABLE housing."member_profile_basic" IS '회원 기본 프로필 — 온보딩 8단계에서 받는 본인 항목(컬럼 카탈로그 1절)을 항목마다 값 칼럼과 _state 칼럼으로 저장한다. 회원 1명당 한 행이며 온보딩 첫 단계를 저장할 때 생긴다. 제약 이름의 mpb는 이 표의 줄임이다(이름 63자 제한).';

COMMENT ON COLUMN housing."member_profile_basic"."member_id" IS '프로필 주인 회원의 내부 BIGINT 키. 기본키이자 housing.member 참조이며 회원 1명당 1행이다.';

COMMENT ON CONSTRAINT pk_member_profile_basic ON housing."member_profile_basic" IS '회원 1명당 한 행만 둔다(member와 1:1).';

COMMENT ON CONSTRAINT fk_member_profile_basic__member ON housing."member_profile_basic" IS '프로필 주인 회원. 회원이 삭제되면(-248) 함께 삭제한다.';

COMMENT ON COLUMN housing."member_profile_basic"."birth_date" IS '1-1 생년월일';

COMMENT ON COLUMN housing."member_profile_basic"."birth_date_state" IS '1-1 생년월일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__birth_date_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."residence_sido" IS '1-2 주민등록상 거주지 시·도 이름';

COMMENT ON COLUMN housing."member_profile_basic"."residence_sido_state" IS '1-2 주민등록상 거주지 시·도 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__residence_sido_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."residence_sigungu" IS '1-2 주민등록상 거주지 시·군·구 이름';

COMMENT ON COLUMN housing."member_profile_basic"."residence_sigungu_state" IS '1-2 주민등록상 거주지 시·군·구 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__residence_sigungu_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."residence_move_in_date" IS '1-3 현재 주소 전입일(시·군 연속거주 시작일 residence_start_date와 다름)';

COMMENT ON COLUMN housing."member_profile_basic"."residence_move_in_date_state" IS '1-3 현재 주소 전입일(시·군 연속거주 시작일 residence_start_date와 다름)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__residence_move_in_date_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."has_co_registered_members" IS '1-4 주민등록등본에 본인 말고 함께 등록된 사람이 있는지';

COMMENT ON COLUMN housing."member_profile_basic"."has_co_registered_members_state" IS '1-4 주민등록등본에 본인 말고 함께 등록된 사람이 있는지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__has_co_registered_members_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."co_registered_relations" IS '1-4-1 함께 등록된 관계(복수 선택)';

COMMENT ON COLUMN housing."member_profile_basic"."co_registered_relations_state" IS '1-4-1 함께 등록된 관계(복수 선택)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__co_registered_relations_state ON housing."member_profile_basic" IS '목록 항목은 ANSWERED·NOT_APPLICABLE일 때만 배열이 있다(없음·해당 없음은 빈 배열).';

COMMENT ON CONSTRAINT ck_mpb__co_registered_relations_na_empty ON housing."member_profile_basic" IS 'NOT_APPLICABLE이면 빈 배열만 저장한다.';

COMMENT ON CONSTRAINT ck_mpb__co_registered_relations_codes ON housing."member_profile_basic" IS '카탈로그 확정본이 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';

COMMENT ON COLUMN housing."member_profile_basic"."parent_count" IS '1-4-2 관계별 인원: 등본에 함께 등록된 부모 인원. 고르지 않은 관계는 0(카탈로그 co_registered_counts)';

COMMENT ON CONSTRAINT ck_mpb__parent_count_range ON housing."member_profile_basic" IS '인원에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."grandparent_count" IS '1-4-2 관계별 인원: 등본에 함께 등록된 조부모 인원. 고르지 않은 관계는 0(카탈로그 co_registered_counts)';

COMMENT ON CONSTRAINT ck_mpb__grandparent_count_range ON housing."member_profile_basic" IS '인원에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."spouse_parent_or_grandparent_count" IS '1-4-2 관계별 인원: 등본에 함께 등록된 배우자의 부모·조부모 인원. 고르지 않은 관계는 0(카탈로그 co_registered_counts)';

COMMENT ON CONSTRAINT ck_mpb__spouse_parent_or_grandparent_count_range ON housing."member_profile_basic" IS '인원에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."grandchild_count" IS '1-4-2 관계별 인원: 등본에 함께 등록된 손자녀 인원. 고르지 않은 관계는 0(카탈로그 co_registered_counts)';

COMMENT ON CONSTRAINT ck_mpb__grandchild_count_range ON housing."member_profile_basic" IS '인원에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."co_registered_counts_state" IS '1-4-2 관계별 인원(인원 4칸 공통)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__co_registered_counts_state ON housing."member_profile_basic" IS 'ANSWERED이면 인원 4칸이 모두 있고, 다른 상태이면 4칸이 모두 비어 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."is_household_head" IS '1-5 등본에서 본인이 세대주인지';

COMMENT ON COLUMN housing."member_profile_basic"."is_household_head_state" IS '1-5 등본에서 본인이 세대주인지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__is_household_head_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."is_university_student" IS '2-1 현재 대학생인지(재학·입학 예정·복학 예정)';

COMMENT ON COLUMN housing."member_profile_basic"."is_university_student_state" IS '2-1 현재 대학생인지(재학·입학 예정·복학 예정)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__is_university_student_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."is_job_seeker" IS '2-2 현재 취업을 준비하는지';

COMMENT ON COLUMN housing."member_profile_basic"."is_job_seeker_state" IS '2-2 현재 취업을 준비하는지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__is_job_seeker_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."graduation_date" IS '2-2-1 최종 학교 졸업·중퇴일';

COMMENT ON COLUMN housing."member_profile_basic"."graduation_date_state" IS '2-2-1 최종 학교 졸업·중퇴일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__graduation_date_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."is_married_or_engaged" IS '3-1 결혼했거나 결혼 예정인지(예비부부 포함)';

COMMENT ON COLUMN housing."member_profile_basic"."is_married_or_engaged_state" IS '3-1 결혼했거나 결혼 예정인지(예비부부 포함)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__is_married_or_engaged_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."marriage_date" IS '3-1-1 혼인신고일. 예비부부면 NOT_APPLICABLE';

COMMENT ON COLUMN housing."member_profile_basic"."marriage_date_state" IS '3-1-1 혼인신고일. 예비부부면 NOT_APPLICABLE의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__marriage_date_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."is_engaged" IS '3-1-1 아직 혼인신고 전인 예비부부인지';

COMMENT ON COLUMN housing."member_profile_basic"."is_engaged_state" IS '3-1-1 아직 혼인신고 전인 예비부부인지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__is_engaged_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."spouse_has_income" IS '3-1-2 배우자(예비배우자 포함)에게 현재 소득이 있는지';

COMMENT ON COLUMN housing."member_profile_basic"."spouse_has_income_state" IS '3-1-2 배우자(예비배우자 포함)에게 현재 소득이 있는지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__spouse_has_income_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."spouse_monthly_income" IS '3-1-3 배우자 세전 월평균 소득(원)';

COMMENT ON COLUMN housing."member_profile_basic"."spouse_monthly_income_state" IS '3-1-3 배우자 세전 월평균 소득(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__spouse_monthly_income_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpb__spouse_monthly_income_range ON housing."member_profile_basic" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."spouse_monthly_income_as_of" IS '3-1-3 배우자 세전 월평균 소득(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON CONSTRAINT ck_mpb__spouse_monthly_income_as_of ON housing."member_profile_basic" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."has_children" IS '4-1 자녀(태아 포함)가 있는지. 자녀 목록은 member_household_person CHILD 행';

COMMENT ON COLUMN housing."member_profile_basic"."has_children_state" IS '4-1 자녀(태아 포함)가 있는지. 자녀 목록은 member_household_person CHILD 행의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__has_children_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."owns_house" IS '5-1 본인 명의 주택(분양권·입주권·공동명의 포함)을 보유하는지';

COMMENT ON COLUMN housing."member_profile_basic"."owns_house_state" IS '5-1 본인 명의 주택(분양권·입주권·공동명의 포함)을 보유하는지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__owns_house_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."household_member_owns_house" IS '5-2 본인 외 세대구성원이 주택을 보유하는지';

COMMENT ON COLUMN housing."member_profile_basic"."household_member_owns_house_state" IS '5-2 본인 외 세대구성원이 주택을 보유하는지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__household_member_owns_house_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."applicant_monthly_income" IS '6-1 본인 세전 월평균 소득(원). 소득 없음은 0';

COMMENT ON COLUMN housing."member_profile_basic"."applicant_monthly_income_state" IS '6-1 본인 세전 월평균 소득(원). 소득 없음은 0의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__applicant_monthly_income_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpb__applicant_monthly_income_range ON housing."member_profile_basic" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."applicant_monthly_income_as_of" IS '6-1 본인 세전 월평균 소득(원). 소득 없음은 0을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON CONSTRAINT ck_mpb__applicant_monthly_income_as_of ON housing."member_profile_basic" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."applicant_total_assets" IS '6-2 본인 명의 총자산(원)';

COMMENT ON COLUMN housing."member_profile_basic"."applicant_total_assets_state" IS '6-2 본인 명의 총자산(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__applicant_total_assets_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpb__applicant_total_assets_range ON housing."member_profile_basic" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."applicant_total_assets_as_of" IS '6-2 본인 명의 총자산(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON CONSTRAINT ck_mpb__applicant_total_assets_as_of ON housing."member_profile_basic" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."owns_car" IS '6-3 본인 명의(공동명의 포함) 자동차가 있는지';

COMMENT ON COLUMN housing."member_profile_basic"."owns_car_state" IS '6-3 본인 명의(공동명의 포함) 자동차가 있는지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__owns_car_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."applicant_car_value" IS '6-3-1 자동차가액(원). 여러 대면 가장 높은 차량가액';

COMMENT ON COLUMN housing."member_profile_basic"."applicant_car_value_state" IS '6-3-1 자동차가액(원). 여러 대면 가장 높은 차량가액의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__applicant_car_value_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpb__applicant_car_value_range ON housing."member_profile_basic" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."applicant_car_value_as_of" IS '6-3-1 자동차가액(원). 여러 대면 가장 높은 차량가액을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON CONSTRAINT ck_mpb__applicant_car_value_as_of ON housing."member_profile_basic" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."welfare_qualifications" IS '7-1 복지 자격(복수 선택). 해당 없음은 빈 배열 + NOT_APPLICABLE';

COMMENT ON COLUMN housing."member_profile_basic"."welfare_qualifications_state" IS '7-1 복지 자격(복수 선택). 해당 없음은 빈 배열 + NOT_APPLICABLE의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__welfare_qualifications_state ON housing."member_profile_basic" IS '목록 항목은 ANSWERED·NOT_APPLICABLE일 때만 배열이 있다(없음·해당 없음은 빈 배열).';

COMMENT ON CONSTRAINT ck_mpb__welfare_qualifications_na_empty ON housing."member_profile_basic" IS 'NOT_APPLICABLE이면 빈 배열만 저장한다.';

COMMENT ON CONSTRAINT ck_mpb__welfare_qualifications_codes ON housing."member_profile_basic" IS '카탈로그 확정본이 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';

COMMENT ON COLUMN housing."member_profile_basic"."registered_disabled_relations" IS '7-2 등록 장애인인 세대구성원(복수 선택). 없음은 빈 배열 + ANSWERED';

COMMENT ON COLUMN housing."member_profile_basic"."registered_disabled_relations_state" IS '7-2 등록 장애인인 세대구성원(복수 선택). 없음은 빈 배열 + ANSWERED의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__registered_disabled_relations_state ON housing."member_profile_basic" IS '목록 항목은 ANSWERED·NOT_APPLICABLE일 때만 배열이 있다(없음·해당 없음은 빈 배열).';

COMMENT ON CONSTRAINT ck_mpb__registered_disabled_relations_na_empty ON housing."member_profile_basic" IS 'NOT_APPLICABLE이면 빈 배열만 저장한다.';

COMMENT ON CONSTRAINT ck_mpb__registered_disabled_relations_codes ON housing."member_profile_basic" IS '카탈로그 확정본이 정한 코드만 저장한다. 코드를 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';

COMMENT ON COLUMN housing."member_profile_basic"."has_subscription_account" IS '8-1 청약통장(주택청약종합저축·청약저축)을 보유하는지';

COMMENT ON COLUMN housing."member_profile_basic"."has_subscription_account_state" IS '8-1 청약통장(주택청약종합저축·청약저축)을 보유하는지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__has_subscription_account_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."subscription_join_date" IS '8-1-1 청약통장 가입일';

COMMENT ON COLUMN housing."member_profile_basic"."subscription_join_date_state" IS '8-1-1 청약통장 가입일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__subscription_join_date_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_basic"."subscription_payment_count" IS '8-1-1 청약통장 인정 납입 횟수(회)';

COMMENT ON COLUMN housing."member_profile_basic"."subscription_payment_count_state" IS '8-1-1 청약통장 인정 납입 횟수(회)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__subscription_payment_count_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpb__subscription_payment_count_range ON housing."member_profile_basic" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."subscription_payment_amount" IS '8-1-1 청약통장 인정 납입금액(원)';

COMMENT ON COLUMN housing."member_profile_basic"."subscription_payment_amount_state" IS '8-1-1 청약통장 인정 납입금액(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpb__subscription_payment_amount_state ON housing."member_profile_basic" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpb__subscription_payment_amount_range ON housing."member_profile_basic" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_basic"."notice_answered_keys" IS '공고 화면에서 답한 항목의 카탈로그 키 목록(출처). 없으면 온보딩·내 정보에서 답한 값이다. 값을 지우면 키도 뺀다.';

COMMENT ON COLUMN housing."member_profile_basic"."updated_at" IS '이 행의 마지막 수정 시각. UPDATE 때 DB 트리거가 갱신한다.';

CREATE TABLE housing."member_profile_extra" (
    "member_id" bigint CONSTRAINT nn_mpe__member_id NOT NULL,
    "residence_start_date" date,
    "residence_start_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__residence_start_date_state NOT NULL,
    "sido_residence_start_date" date,
    "sido_residence_start_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__sido_residence_start_date_state NOT NULL,
    "spouse_owns_house" boolean,
    "spouse_owns_house_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__spouse_owns_house_state NOT NULL,
    "last_house_disposal_date" date,
    "last_house_disposal_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__last_house_disposal_date_state NOT NULL,
    "senior_parent_support_start_date" date,
    "senior_parent_support_start_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__senior_parent_support_start_date_state NOT NULL,
    "disability_severity" varchar(128),
    "disability_severity_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__disability_severity_state NOT NULL,
    "spouse_disability_type" varchar(128),
    "spouse_disability_type_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__spouse_disability_type_state NOT NULL,
    "university_location_sido" varchar(128),
    "university_location_sido_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__university_location_sido_state NOT NULL,
    "university_location_sigungu" varchar(128),
    "university_location_sigungu_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__university_location_sigungu_state NOT NULL,
    "parents_recipient_status" text[],
    "parents_recipient_status_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__parents_recipient_status_state NOT NULL,
    "parents_recipient_benefit_types" text[],
    "parents_recipient_benefit_types_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__parents_recipient_benefit_types_state NOT NULL,
    "parents_residence_sido" varchar(128),
    "parents_residence_sido_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__parents_residence_sido_state NOT NULL,
    "parents_residence_sigungu" varchar(128),
    "parents_residence_sigungu_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__parents_residence_sigungu_state NOT NULL,
    "spouse_subscription_payment_count" integer,
    "spouse_subscription_payment_count_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__spouse_subscription_payment_count_state NOT NULL,
    "spouse_residence_sigungu" varchar(128),
    "spouse_residence_sigungu_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__spouse_residence_sigungu_state NOT NULL,
    "spouse_workplace_sigungu" varchar(128),
    "spouse_workplace_sigungu_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__spouse_workplace_sigungu_state NOT NULL,
    "spouse_residence_start_date" date,
    "spouse_residence_start_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__spouse_residence_start_date_state NOT NULL,
    "workplace_sido" varchar(128),
    "workplace_sido_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__workplace_sido_state NOT NULL,
    "workplace_sigungu" varchar(128),
    "workplace_sigungu_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__workplace_sigungu_state NOT NULL,
    "subscription_account_type" varchar(128),
    "subscription_account_type_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__subscription_account_type_state NOT NULL,
    "existing_same_type_contract_sigungu" varchar(128),
    "existing_same_type_contract_sigungu_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__existing_same_type_contract_sigungu_state NOT NULL,
    "last_national_rental_contract_date" date,
    "last_national_rental_contract_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__last_national_rental_contract_date_state NOT NULL,
    "last_long_jeonse_contract_date" date,
    "last_long_jeonse_contract_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__last_long_jeonse_contract_date_state NOT NULL,
    "last_gh_integrated_rental_contract_date" date,
    "last_gh_integrated_rental_contract_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__last_gh_integrated_rental_contract_date_state NOT NULL,
    "rental_move_reason" varchar(128),
    "rental_move_reason_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__rental_move_reason_state NOT NULL,
    "long_jeonse_minus_exception" varchar(128),
    "long_jeonse_minus_exception_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__long_jeonse_minus_exception_state NOT NULL,
    "university_school_type" varchar(128),
    "university_school_type_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__university_school_type_state NOT NULL,
    "last_school_type" varchar(128),
    "last_school_type_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__last_school_type_state NOT NULL,
    "subscription_account_used_for_winning" boolean,
    "subscription_account_used_for_winning_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__subscription_account_used_for_winning_state NOT NULL,
    "rent_to_income_ratio" numeric(9,4),
    "rent_to_income_ratio_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__rent_to_income_ratio_state NOT NULL,
    "dependent_siblings" integer,
    "dependent_siblings_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__dependent_siblings_state NOT NULL,
    "household_income_recognized_amount" bigint,
    "household_income_recognized_amount_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__household_income_recognized_amount_state NOT NULL,
    "income_work_period" integer,
    "income_work_period_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__income_work_period_state NOT NULL,
    "parents_family_status" varchar(128),
    "parents_family_status_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__parents_family_status_state NOT NULL,
    "is_private_rental_lessee" boolean,
    "is_private_rental_lessee_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__is_private_rental_lessee_state NOT NULL,
    "household_real_estate_value" bigint,
    "household_real_estate_value_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__household_real_estate_value_state NOT NULL,
    "notice_answered_keys" text[] DEFAULT '{}' CONSTRAINT nn_mpe__notice_answered_keys NOT NULL,
    "updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_mpe__updated_at NOT NULL,
    CONSTRAINT pk_member_profile_extra PRIMARY KEY ("member_id"),
    CONSTRAINT fk_member_profile_extra__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE,
    CONSTRAINT ck_mpe__residence_start_date_state CHECK (("residence_start_date_state" = 'ANSWERED') = ("residence_start_date" IS NOT NULL)),
    CONSTRAINT ck_mpe__sido_residence_start_date_state CHECK (("sido_residence_start_date_state" = 'ANSWERED') = ("sido_residence_start_date" IS NOT NULL)),
    CONSTRAINT ck_mpe__spouse_owns_house_state CHECK (("spouse_owns_house_state" = 'ANSWERED') = ("spouse_owns_house" IS NOT NULL)),
    CONSTRAINT ck_mpe__last_house_disposal_date_state CHECK (("last_house_disposal_date_state" = 'ANSWERED') = ("last_house_disposal_date" IS NOT NULL)),
    CONSTRAINT ck_mpe__senior_parent_support_start_date_state CHECK (("senior_parent_support_start_date_state" = 'ANSWERED') = ("senior_parent_support_start_date" IS NOT NULL)),
    CONSTRAINT ck_mpe__disability_severity_state CHECK (("disability_severity_state" = 'ANSWERED') = ("disability_severity" IS NOT NULL)),
    CONSTRAINT ck_mpe__spouse_disability_type_state CHECK (("spouse_disability_type_state" = 'ANSWERED') = ("spouse_disability_type" IS NOT NULL)),
    CONSTRAINT ck_mpe__university_location_sido_state CHECK (("university_location_sido_state" = 'ANSWERED') = ("university_location_sido" IS NOT NULL)),
    CONSTRAINT ck_mpe__university_location_sigungu_state CHECK (("university_location_sigungu_state" = 'ANSWERED') = ("university_location_sigungu" IS NOT NULL)),
    CONSTRAINT ck_mpe__parents_recipient_status_state CHECK (("parents_recipient_status_state" IN ('ANSWERED','NOT_APPLICABLE')) = ("parents_recipient_status" IS NOT NULL)),
    CONSTRAINT ck_mpe__parents_recipient_status_na_empty CHECK ("parents_recipient_status_state" <> 'NOT_APPLICABLE' OR cardinality("parents_recipient_status") = 0),
    CONSTRAINT ck_mpe__parents_recipient_benefit_types_state CHECK (("parents_recipient_benefit_types_state" IN ('ANSWERED','NOT_APPLICABLE')) = ("parents_recipient_benefit_types" IS NOT NULL)),
    CONSTRAINT ck_mpe__parents_recipient_benefit_types_na_empty CHECK ("parents_recipient_benefit_types_state" <> 'NOT_APPLICABLE' OR cardinality("parents_recipient_benefit_types") = 0),
    CONSTRAINT ck_mpe__parents_residence_sido_state CHECK (("parents_residence_sido_state" = 'ANSWERED') = ("parents_residence_sido" IS NOT NULL)),
    CONSTRAINT ck_mpe__parents_residence_sigungu_state CHECK (("parents_residence_sigungu_state" = 'ANSWERED') = ("parents_residence_sigungu" IS NOT NULL)),
    CONSTRAINT ck_mpe__spouse_subscription_payment_count_state CHECK (("spouse_subscription_payment_count_state" = 'ANSWERED') = ("spouse_subscription_payment_count" IS NOT NULL)),
    CONSTRAINT ck_mpe__spouse_subscription_payment_count_range CHECK ("spouse_subscription_payment_count" >= 0),
    CONSTRAINT ck_mpe__spouse_residence_sigungu_state CHECK (("spouse_residence_sigungu_state" = 'ANSWERED') = ("spouse_residence_sigungu" IS NOT NULL)),
    CONSTRAINT ck_mpe__spouse_workplace_sigungu_state CHECK (("spouse_workplace_sigungu_state" = 'ANSWERED') = ("spouse_workplace_sigungu" IS NOT NULL)),
    CONSTRAINT ck_mpe__spouse_residence_start_date_state CHECK (("spouse_residence_start_date_state" = 'ANSWERED') = ("spouse_residence_start_date" IS NOT NULL)),
    CONSTRAINT ck_mpe__workplace_sido_state CHECK (("workplace_sido_state" = 'ANSWERED') = ("workplace_sido" IS NOT NULL)),
    CONSTRAINT ck_mpe__workplace_sigungu_state CHECK (("workplace_sigungu_state" = 'ANSWERED') = ("workplace_sigungu" IS NOT NULL)),
    CONSTRAINT ck_mpe__subscription_account_type_state CHECK (("subscription_account_type_state" = 'ANSWERED') = ("subscription_account_type" IS NOT NULL)),
    CONSTRAINT ck_mpe__existing_same_type_contract_sigungu_state CHECK (("existing_same_type_contract_sigungu_state" = 'ANSWERED') = ("existing_same_type_contract_sigungu" IS NOT NULL)),
    CONSTRAINT ck_mpe__last_national_rental_contract_date_state CHECK (("last_national_rental_contract_date_state" = 'ANSWERED') = ("last_national_rental_contract_date" IS NOT NULL)),
    CONSTRAINT ck_mpe__last_long_jeonse_contract_date_state CHECK (("last_long_jeonse_contract_date_state" = 'ANSWERED') = ("last_long_jeonse_contract_date" IS NOT NULL)),
    CONSTRAINT ck_mpe__last_gh_integrated_rental_contract_date_state CHECK (("last_gh_integrated_rental_contract_date_state" = 'ANSWERED') = ("last_gh_integrated_rental_contract_date" IS NOT NULL)),
    CONSTRAINT ck_mpe__rental_move_reason_state CHECK (("rental_move_reason_state" = 'ANSWERED') = ("rental_move_reason" IS NOT NULL)),
    CONSTRAINT ck_mpe__long_jeonse_minus_exception_state CHECK (("long_jeonse_minus_exception_state" = 'ANSWERED') = ("long_jeonse_minus_exception" IS NOT NULL)),
    CONSTRAINT ck_mpe__university_school_type_state CHECK (("university_school_type_state" = 'ANSWERED') = ("university_school_type" IS NOT NULL)),
    CONSTRAINT ck_mpe__last_school_type_state CHECK (("last_school_type_state" = 'ANSWERED') = ("last_school_type" IS NOT NULL)),
    CONSTRAINT ck_mpe__subscription_account_used_for_winning_state CHECK (("subscription_account_used_for_winning_state" = 'ANSWERED') = ("subscription_account_used_for_winning" IS NOT NULL)),
    CONSTRAINT ck_mpe__rent_to_income_ratio_state CHECK (("rent_to_income_ratio_state" = 'ANSWERED') = ("rent_to_income_ratio" IS NOT NULL)),
    CONSTRAINT ck_mpe__rent_to_income_ratio_range CHECK ("rent_to_income_ratio" >= 0),
    CONSTRAINT ck_mpe__dependent_siblings_state CHECK (("dependent_siblings_state" = 'ANSWERED') = ("dependent_siblings" IS NOT NULL)),
    CONSTRAINT ck_mpe__dependent_siblings_range CHECK ("dependent_siblings" >= 0),
    CONSTRAINT ck_mpe__household_income_recognized_amount_state CHECK (("household_income_recognized_amount_state" = 'ANSWERED') = ("household_income_recognized_amount" IS NOT NULL)),
    CONSTRAINT ck_mpe__household_income_recognized_amount_range CHECK ("household_income_recognized_amount" >= 0),
    CONSTRAINT ck_mpe__income_work_period_state CHECK (("income_work_period_state" = 'ANSWERED') = ("income_work_period" IS NOT NULL)),
    CONSTRAINT ck_mpe__income_work_period_range CHECK ("income_work_period" >= 0),
    CONSTRAINT ck_mpe__parents_family_status_state CHECK (("parents_family_status_state" = 'ANSWERED') = ("parents_family_status" IS NOT NULL)),
    CONSTRAINT ck_mpe__is_private_rental_lessee_state CHECK (("is_private_rental_lessee_state" = 'ANSWERED') = ("is_private_rental_lessee" IS NOT NULL)),
    CONSTRAINT ck_mpe__household_real_estate_value_state CHECK (("household_real_estate_value_state" = 'ANSWERED') = ("household_real_estate_value" IS NOT NULL)),
    CONSTRAINT ck_mpe__household_real_estate_value_range CHECK ("household_real_estate_value" >= 0)
);

COMMENT ON TABLE housing."member_profile_extra" IS '회원 추가 프로필 — 공고 판정에 필요할 때 받는 본인 추가 정보(카탈로그 2-1·2-3 본인 항목, 2-4 확정 항목)를 저장한다. 처음 물을 때 행이 생기며 행이 없으면 모든 항목을 NOT_ANSWERED로 읽는다. 제약 이름의 mpe는 이 표의 줄임이다.';

COMMENT ON COLUMN housing."member_profile_extra"."member_id" IS '프로필 주인 회원의 내부 BIGINT 키. 기본키이자 housing.member 참조이며 회원 1명당 1행이다.';

COMMENT ON CONSTRAINT pk_member_profile_extra ON housing."member_profile_extra" IS '회원 1명당 한 행만 둔다(member와 1:1).';

COMMENT ON CONSTRAINT fk_member_profile_extra__member ON housing."member_profile_extra" IS '프로필 주인 회원. 회원이 삭제되면(-248) 함께 삭제한다.';

COMMENT ON COLUMN housing."member_profile_extra"."residence_start_date" IS '현 시·군 연속거주 시작일(현재 주소 전입일과 별개)';

COMMENT ON COLUMN housing."member_profile_extra"."residence_start_date_state" IS '현 시·군 연속거주 시작일(현재 주소 전입일과 별개)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__residence_start_date_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."sido_residence_start_date" IS '시·도 연속거주 시작일';

COMMENT ON COLUMN housing."member_profile_extra"."sido_residence_start_date_state" IS '시·도 연속거주 시작일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__sido_residence_start_date_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_owns_house" IS '배우자 주택 소유 여부';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_owns_house_state" IS '배우자 주택 소유 여부의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__spouse_owns_house_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."last_house_disposal_date" IS '본인·배우자 주택 처분일';

COMMENT ON COLUMN housing."member_profile_extra"."last_house_disposal_date_state" IS '본인·배우자 주택 처분일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__last_house_disposal_date_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."senior_parent_support_start_date" IS '직계존속 부양 시작일';

COMMENT ON COLUMN housing."member_profile_extra"."senior_parent_support_start_date_state" IS '직계존속 부양 시작일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__senior_parent_support_start_date_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."disability_severity" IS '장애 정도 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_extra"."disability_severity_state" IS '장애 정도 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__disability_severity_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_disability_type" IS '배우자 장애 유형 코드(허용 값 확정 전). 장애 여부는 온보딩 registered_disabled_relations';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_disability_type_state" IS '배우자 장애 유형 코드(허용 값 확정 전). 장애 여부는 온보딩 registered_disabled_relations의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__spouse_disability_type_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."university_location_sido" IS '대학 소재 시·도 이름';

COMMENT ON COLUMN housing."member_profile_extra"."university_location_sido_state" IS '대학 소재 시·도 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__university_location_sido_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."university_location_sigungu" IS '대학 소재 시·군·구 이름';

COMMENT ON COLUMN housing."member_profile_extra"."university_location_sigungu_state" IS '대학 소재 시·군·구 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__university_location_sigungu_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."parents_recipient_status" IS '부모 수급·차상위·한부모 자격 코드 목록(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_extra"."parents_recipient_status_state" IS '부모 수급·차상위·한부모 자격 코드 목록(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__parents_recipient_status_state ON housing."member_profile_extra" IS '목록 항목은 ANSWERED·NOT_APPLICABLE일 때만 배열이 있다(없음·해당 없음은 빈 배열).';

COMMENT ON CONSTRAINT ck_mpe__parents_recipient_status_na_empty ON housing."member_profile_extra" IS 'NOT_APPLICABLE이면 빈 배열만 저장한다.';

COMMENT ON COLUMN housing."member_profile_extra"."parents_recipient_benefit_types" IS '부모 수급 급여 종류 코드 목록(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_extra"."parents_recipient_benefit_types_state" IS '부모 수급 급여 종류 코드 목록(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__parents_recipient_benefit_types_state ON housing."member_profile_extra" IS '목록 항목은 ANSWERED·NOT_APPLICABLE일 때만 배열이 있다(없음·해당 없음은 빈 배열).';

COMMENT ON CONSTRAINT ck_mpe__parents_recipient_benefit_types_na_empty ON housing."member_profile_extra" IS 'NOT_APPLICABLE이면 빈 배열만 저장한다.';

COMMENT ON COLUMN housing."member_profile_extra"."parents_residence_sido" IS '부모 거주 시·도 이름';

COMMENT ON COLUMN housing."member_profile_extra"."parents_residence_sido_state" IS '부모 거주 시·도 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__parents_residence_sido_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."parents_residence_sigungu" IS '부모 거주 시·군·구 이름';

COMMENT ON COLUMN housing."member_profile_extra"."parents_residence_sigungu_state" IS '부모 거주 시·군·구 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__parents_residence_sigungu_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_subscription_payment_count" IS '배우자 청약통장 납입 인정 회차';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_subscription_payment_count_state" IS '배우자 청약통장 납입 인정 회차의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__spouse_subscription_payment_count_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__spouse_subscription_payment_count_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_residence_sigungu" IS '배우자 거주 시·군·구 이름';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_residence_sigungu_state" IS '배우자 거주 시·군·구 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__spouse_residence_sigungu_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_workplace_sigungu" IS '배우자 근무지 시·군·구 이름';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_workplace_sigungu_state" IS '배우자 근무지 시·군·구 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__spouse_workplace_sigungu_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_residence_start_date" IS '배우자 연속거주 시작일';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_residence_start_date_state" IS '배우자 연속거주 시작일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__spouse_residence_start_date_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."workplace_sido" IS '본인 근무지 시·도 이름';

COMMENT ON COLUMN housing."member_profile_extra"."workplace_sido_state" IS '본인 근무지 시·도 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__workplace_sido_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."workplace_sigungu" IS '본인 근무지 시·군·구 이름';

COMMENT ON COLUMN housing."member_profile_extra"."workplace_sigungu_state" IS '본인 근무지 시·군·구 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__workplace_sigungu_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."subscription_account_type" IS '청약통장 종류 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_extra"."subscription_account_type_state" IS '청약통장 종류 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__subscription_account_type_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."existing_same_type_contract_sigungu" IS '기존 동일 유형 공공임대 계약 지역 시·군·구 이름';

COMMENT ON COLUMN housing."member_profile_extra"."existing_same_type_contract_sigungu_state" IS '기존 동일 유형 공공임대 계약 지역 시·군·구 이름의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__existing_same_type_contract_sigungu_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."last_national_rental_contract_date" IS '최근 국민임대 계약일';

COMMENT ON COLUMN housing."member_profile_extra"."last_national_rental_contract_date_state" IS '최근 국민임대 계약일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__last_national_rental_contract_date_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."last_long_jeonse_contract_date" IS '최근 GH 장기전세 계약일';

COMMENT ON COLUMN housing."member_profile_extra"."last_long_jeonse_contract_date_state" IS '최근 GH 장기전세 계약일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__last_long_jeonse_contract_date_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."last_gh_integrated_rental_contract_date" IS '최근 GH 통합공공임대 계약일';

COMMENT ON COLUMN housing."member_profile_extra"."last_gh_integrated_rental_contract_date_state" IS '최근 GH 통합공공임대 계약일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__last_gh_integrated_rental_contract_date_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."rental_move_reason" IS '(2-3) 감점 배제 사유 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_extra"."rental_move_reason_state" IS '(2-3) 감점 배제 사유 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__rental_move_reason_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."long_jeonse_minus_exception" IS '(2-3) 재당첨 감점 예외 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_extra"."long_jeonse_minus_exception_state" IS '(2-3) 재당첨 감점 예외 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__long_jeonse_minus_exception_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."university_school_type" IS '(2-3) 대학 유형 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_extra"."university_school_type_state" IS '(2-3) 대학 유형 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__university_school_type_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."last_school_type" IS '(2-3) 최종 졸업·중퇴 학교 유형 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_extra"."last_school_type_state" IS '(2-3) 최종 졸업·중퇴 학교 유형 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__last_school_type_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."subscription_account_used_for_winning" IS '(2-3) 청약통장을 사용한 당첨 이력이 있는지';

COMMENT ON COLUMN housing."member_profile_extra"."subscription_account_used_for_winning_state" IS '(2-3) 청약통장을 사용한 당첨 이력이 있는지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__subscription_account_used_for_winning_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."rent_to_income_ratio" IS '(2-4) 소득 대비 임차료 비율(0.3 = 30%)';

COMMENT ON COLUMN housing."member_profile_extra"."rent_to_income_ratio_state" IS '(2-4) 소득 대비 임차료 비율(0.3 = 30%)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__rent_to_income_ratio_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__rent_to_income_ratio_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_extra"."dependent_siblings" IS '(2-4) 같은 등본에서 부양하는 형제·자매 인원';

COMMENT ON COLUMN housing."member_profile_extra"."dependent_siblings_state" IS '(2-4) 같은 등본에서 부양하는 형제·자매 인원의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__dependent_siblings_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__dependent_siblings_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_extra"."household_income_recognized_amount" IS '(2-4) 세대 소득인정액(원)';

COMMENT ON COLUMN housing."member_profile_extra"."household_income_recognized_amount_state" IS '(2-4) 세대 소득인정액(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__household_income_recognized_amount_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__household_income_recognized_amount_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_extra"."income_work_period" IS '(2-4) 소득 있는 업무 종사기간(개월)';

COMMENT ON COLUMN housing."member_profile_extra"."income_work_period_state" IS '(2-4) 소득 있는 업무 종사기간(개월)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__income_work_period_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__income_work_period_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_extra"."parents_family_status" IS '(2-4) 부모 생존·혼인 관계 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_extra"."parents_family_status_state" IS '(2-4) 부모 생존·혼인 관계 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__parents_family_status_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."is_private_rental_lessee" IS '(2-4) 민간임대 전·월세 임차인인지';

COMMENT ON COLUMN housing."member_profile_extra"."is_private_rental_lessee_state" IS '(2-4) 민간임대 전·월세 임차인인지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__is_private_rental_lessee_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_extra"."household_real_estate_value" IS '(2-4) 세대 부동산가액(원)';

COMMENT ON COLUMN housing."member_profile_extra"."household_real_estate_value_state" IS '(2-4) 세대 부동산가액(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__household_real_estate_value_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__household_real_estate_value_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_extra"."notice_answered_keys" IS '공고 화면에서 답한 항목의 카탈로그 키 목록(출처). 없으면 온보딩·내 정보에서 답한 값이다. 값을 지우면 키도 뺀다.';

COMMENT ON COLUMN housing."member_profile_extra"."updated_at" IS '이 행의 마지막 수정 시각. UPDATE 때 DB 트리거가 갱신한다.';

CREATE TABLE housing."member_profile_checklist" (
    "member_id" bigint CONSTRAINT nn_mpc__member_id NOT NULL,
    "is_national_merit" boolean,
    "is_national_merit_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_national_merit_state NOT NULL,
    "national_merit_category" varchar(128),
    "national_merit_category_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__national_merit_category_state NOT NULL,
    "national_merit_injury_grade" varchar(128),
    "national_merit_injury_grade_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__national_merit_injury_grade_state NOT NULL,
    "national_merit_mpva_rank" varchar(128),
    "national_merit_mpva_rank_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__national_merit_mpva_rank_state NOT NULL,
    "is_independence_merit" boolean,
    "is_independence_merit_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_independence_merit_state NOT NULL,
    "is_returned_pow" boolean,
    "is_returned_pow_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_returned_pow_state NOT NULL,
    "is_long_term_discharged_veteran" boolean,
    "is_long_term_discharged_veteran_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_long_term_discharged_veteran_state NOT NULL,
    "is_injured_discharged_veteran" boolean,
    "is_injured_discharged_veteran_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_injured_discharged_veteran_state NOT NULL,
    "is_comfort_woman_victim" boolean,
    "is_comfort_woman_victim_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_comfort_woman_victim_state NOT NULL,
    "is_abductee_victim" boolean,
    "is_abductee_victim_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_abductee_victim_state NOT NULL,
    "is_crime_victim" boolean,
    "is_crime_victim_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_crime_victim_state NOT NULL,
    "is_sexual_violence_victim" boolean,
    "is_sexual_violence_victim_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_sexual_violence_victim_state NOT NULL,
    "is_domestic_violence_victim" boolean,
    "is_domestic_violence_victim_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_domestic_violence_victim_state NOT NULL,
    "is_child_welfare_facility_leaver" boolean,
    "is_child_welfare_facility_leaver_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_child_welfare_facility_leaver_state NOT NULL,
    "child_welfare_facility_leave_date" date,
    "child_welfare_facility_leave_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__child_welfare_facility_leave_date_state NOT NULL,
    "is_youth_welfare_facility_leaver" boolean,
    "is_youth_welfare_facility_leaver_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_youth_welfare_facility_leaver_state NOT NULL,
    "youth_welfare_facility_stay_months" integer,
    "youth_welfare_facility_stay_months_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__youth_welfare_facility_stay_months_state NOT NULL,
    "is_child_headed_household" boolean,
    "is_child_headed_household_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_child_headed_household_state NOT NULL,
    "is_foster_care_family" boolean,
    "is_foster_care_family_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_foster_care_family_state NOT NULL,
    "is_grandparent_headed_family" boolean,
    "is_grandparent_headed_family_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_grandparent_headed_family_state NOT NULL,
    "minor_head_exception_type" varchar(128),
    "minor_head_exception_type_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__minor_head_exception_type_state NOT NULL,
    "has_housing_vulnerable_certificate" boolean,
    "has_housing_vulnerable_certificate_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__has_housing_vulnerable_certificate_state NOT NULL,
    "is_vinyl_house_resident" boolean,
    "is_vinyl_house_resident_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_vinyl_house_resident_state NOT NULL,
    "non_housing_residence_type" varchar(128),
    "non_housing_residence_type_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__non_housing_residence_type_state NOT NULL,
    "vulnerable_housing_type" varchar(128),
    "vulnerable_housing_type_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__vulnerable_housing_type_state NOT NULL,
    "vulnerable_housing_start_date" date,
    "vulnerable_housing_start_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__vulnerable_housing_start_date_state NOT NULL,
    "is_demolition_or_disaster_relocatee" boolean,
    "is_demolition_or_disaster_relocatee_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_demolition_or_disaster_relocatee_state NOT NULL,
    "is_unlicensed_building_tenant_compensated" boolean,
    "is_unlicensed_building_tenant_compensated_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_unlicensed_building_tenant_compensated_state NOT NULL,
    "is_permanent_rental_disqualified_leaver" boolean,
    "is_permanent_rental_disqualified_leaver_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_permanent_rental_disqualified_leaver_state NOT NULL,
    "is_permanent_rental_need_recognized" boolean,
    "is_permanent_rental_need_recognized_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_permanent_rental_need_recognized_state NOT NULL,
    "is_sme_worker" boolean,
    "is_sme_worker_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_sme_worker_state NOT NULL,
    "is_sme_manufacturing_worker" boolean,
    "is_sme_manufacturing_worker_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_sme_manufacturing_worker_state NOT NULL,
    "sme_employment_months" integer,
    "sme_employment_months_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__sme_employment_months_state NOT NULL,
    "has_sme_long_tenure_certificate" boolean,
    "has_sme_long_tenure_certificate_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__has_sme_long_tenure_certificate_state NOT NULL,
    "is_non_regular_worker" boolean,
    "is_non_regular_worker_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_non_regular_worker_state NOT NULL,
    "is_construction_worker_1yr" boolean,
    "is_construction_worker_1yr_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_construction_worker_1yr_state NOT NULL,
    "construction_mutual_aid_period" integer,
    "construction_mutual_aid_period_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__construction_mutual_aid_period_state NOT NULL,
    "construction_daily_worker_insured_period" integer,
    "construction_daily_worker_insured_period_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__construction_daily_worker_insured_period_state NOT NULL,
    "is_artist" boolean,
    "is_artist_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_artist_state NOT NULL,
    "is_germany_dispatched_worker" boolean,
    "is_germany_dispatched_worker_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_germany_dispatched_worker_state NOT NULL,
    "is_coal_miner" boolean,
    "is_coal_miner_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_coal_miner_state NOT NULL,
    "is_unemployment_benefit_eligible" boolean,
    "is_unemployment_benefit_eligible_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_unemployment_benefit_eligible_state NOT NULL,
    "retirement_date" date,
    "retirement_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__retirement_date_state NOT NULL,
    "is_severely_disabled_employment_act" boolean,
    "is_severely_disabled_employment_act_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_severely_disabled_employment_act_state NOT NULL,
    "household_has_wheelchair_user" boolean,
    "household_has_wheelchair_user_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__household_has_wheelchair_user_state NOT NULL,
    "resides_in_disability_facility" boolean,
    "resides_in_disability_facility_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__resides_in_disability_facility_state NOT NULL,
    "long_term_care_grade" varchar(128),
    "long_term_care_grade_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__long_term_care_grade_state NOT NULL,
    "is_north_korean_defector" boolean,
    "is_north_korean_defector_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_north_korean_defector_state NOT NULL,
    "is_long_term_overseas_korean_returnee" boolean,
    "is_long_term_overseas_korean_returnee_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpc__is_long_term_overseas_korean_returnee_state NOT NULL,
    "notice_answered_keys" text[] DEFAULT '{}' CONSTRAINT nn_mpc__notice_answered_keys NOT NULL,
    "updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_mpc__updated_at NOT NULL,
    CONSTRAINT pk_member_profile_checklist PRIMARY KEY ("member_id"),
    CONSTRAINT fk_member_profile_checklist__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE,
    CONSTRAINT ck_mpc__is_national_merit_state CHECK (("is_national_merit_state" = 'ANSWERED') = ("is_national_merit" IS NOT NULL)),
    CONSTRAINT ck_mpc__national_merit_category_state CHECK (("national_merit_category_state" = 'ANSWERED') = ("national_merit_category" IS NOT NULL)),
    CONSTRAINT ck_mpc__national_merit_injury_grade_state CHECK (("national_merit_injury_grade_state" = 'ANSWERED') = ("national_merit_injury_grade" IS NOT NULL)),
    CONSTRAINT ck_mpc__national_merit_mpva_rank_state CHECK (("national_merit_mpva_rank_state" = 'ANSWERED') = ("national_merit_mpva_rank" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_independence_merit_state CHECK (("is_independence_merit_state" = 'ANSWERED') = ("is_independence_merit" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_returned_pow_state CHECK (("is_returned_pow_state" = 'ANSWERED') = ("is_returned_pow" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_long_term_discharged_veteran_state CHECK (("is_long_term_discharged_veteran_state" = 'ANSWERED') = ("is_long_term_discharged_veteran" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_injured_discharged_veteran_state CHECK (("is_injured_discharged_veteran_state" = 'ANSWERED') = ("is_injured_discharged_veteran" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_comfort_woman_victim_state CHECK (("is_comfort_woman_victim_state" = 'ANSWERED') = ("is_comfort_woman_victim" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_abductee_victim_state CHECK (("is_abductee_victim_state" = 'ANSWERED') = ("is_abductee_victim" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_crime_victim_state CHECK (("is_crime_victim_state" = 'ANSWERED') = ("is_crime_victim" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_sexual_violence_victim_state CHECK (("is_sexual_violence_victim_state" = 'ANSWERED') = ("is_sexual_violence_victim" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_domestic_violence_victim_state CHECK (("is_domestic_violence_victim_state" = 'ANSWERED') = ("is_domestic_violence_victim" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_child_welfare_facility_leaver_state CHECK (("is_child_welfare_facility_leaver_state" = 'ANSWERED') = ("is_child_welfare_facility_leaver" IS NOT NULL)),
    CONSTRAINT ck_mpc__child_welfare_facility_leave_date_state CHECK (("child_welfare_facility_leave_date_state" = 'ANSWERED') = ("child_welfare_facility_leave_date" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_youth_welfare_facility_leaver_state CHECK (("is_youth_welfare_facility_leaver_state" = 'ANSWERED') = ("is_youth_welfare_facility_leaver" IS NOT NULL)),
    CONSTRAINT ck_mpc__youth_welfare_facility_stay_months_state CHECK (("youth_welfare_facility_stay_months_state" = 'ANSWERED') = ("youth_welfare_facility_stay_months" IS NOT NULL)),
    CONSTRAINT ck_mpc__youth_welfare_facility_stay_months_range CHECK ("youth_welfare_facility_stay_months" >= 0),
    CONSTRAINT ck_mpc__is_child_headed_household_state CHECK (("is_child_headed_household_state" = 'ANSWERED') = ("is_child_headed_household" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_foster_care_family_state CHECK (("is_foster_care_family_state" = 'ANSWERED') = ("is_foster_care_family" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_grandparent_headed_family_state CHECK (("is_grandparent_headed_family_state" = 'ANSWERED') = ("is_grandparent_headed_family" IS NOT NULL)),
    CONSTRAINT ck_mpc__minor_head_exception_type_state CHECK (("minor_head_exception_type_state" = 'ANSWERED') = ("minor_head_exception_type" IS NOT NULL)),
    CONSTRAINT ck_mpc__has_housing_vulnerable_certificate_state CHECK (("has_housing_vulnerable_certificate_state" = 'ANSWERED') = ("has_housing_vulnerable_certificate" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_vinyl_house_resident_state CHECK (("is_vinyl_house_resident_state" = 'ANSWERED') = ("is_vinyl_house_resident" IS NOT NULL)),
    CONSTRAINT ck_mpc__non_housing_residence_type_state CHECK (("non_housing_residence_type_state" = 'ANSWERED') = ("non_housing_residence_type" IS NOT NULL)),
    CONSTRAINT ck_mpc__vulnerable_housing_type_state CHECK (("vulnerable_housing_type_state" = 'ANSWERED') = ("vulnerable_housing_type" IS NOT NULL)),
    CONSTRAINT ck_mpc__vulnerable_housing_start_date_state CHECK (("vulnerable_housing_start_date_state" = 'ANSWERED') = ("vulnerable_housing_start_date" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_demolition_or_disaster_relocatee_state CHECK (("is_demolition_or_disaster_relocatee_state" = 'ANSWERED') = ("is_demolition_or_disaster_relocatee" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_unlicensed_building_tenant_compensated_state CHECK (("is_unlicensed_building_tenant_compensated_state" = 'ANSWERED') = ("is_unlicensed_building_tenant_compensated" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_permanent_rental_disqualified_leaver_state CHECK (("is_permanent_rental_disqualified_leaver_state" = 'ANSWERED') = ("is_permanent_rental_disqualified_leaver" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_permanent_rental_need_recognized_state CHECK (("is_permanent_rental_need_recognized_state" = 'ANSWERED') = ("is_permanent_rental_need_recognized" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_sme_worker_state CHECK (("is_sme_worker_state" = 'ANSWERED') = ("is_sme_worker" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_sme_manufacturing_worker_state CHECK (("is_sme_manufacturing_worker_state" = 'ANSWERED') = ("is_sme_manufacturing_worker" IS NOT NULL)),
    CONSTRAINT ck_mpc__sme_employment_months_state CHECK (("sme_employment_months_state" = 'ANSWERED') = ("sme_employment_months" IS NOT NULL)),
    CONSTRAINT ck_mpc__sme_employment_months_range CHECK ("sme_employment_months" >= 0),
    CONSTRAINT ck_mpc__has_sme_long_tenure_certificate_state CHECK (("has_sme_long_tenure_certificate_state" = 'ANSWERED') = ("has_sme_long_tenure_certificate" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_non_regular_worker_state CHECK (("is_non_regular_worker_state" = 'ANSWERED') = ("is_non_regular_worker" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_construction_worker_1yr_state CHECK (("is_construction_worker_1yr_state" = 'ANSWERED') = ("is_construction_worker_1yr" IS NOT NULL)),
    CONSTRAINT ck_mpc__construction_mutual_aid_period_state CHECK (("construction_mutual_aid_period_state" = 'ANSWERED') = ("construction_mutual_aid_period" IS NOT NULL)),
    CONSTRAINT ck_mpc__construction_mutual_aid_period_range CHECK ("construction_mutual_aid_period" >= 0),
    CONSTRAINT ck_mpc__construction_daily_worker_insured_period_state CHECK (("construction_daily_worker_insured_period_state" = 'ANSWERED') = ("construction_daily_worker_insured_period" IS NOT NULL)),
    CONSTRAINT ck_mpc__construction_daily_worker_insured_period_range CHECK ("construction_daily_worker_insured_period" >= 0),
    CONSTRAINT ck_mpc__is_artist_state CHECK (("is_artist_state" = 'ANSWERED') = ("is_artist" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_germany_dispatched_worker_state CHECK (("is_germany_dispatched_worker_state" = 'ANSWERED') = ("is_germany_dispatched_worker" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_coal_miner_state CHECK (("is_coal_miner_state" = 'ANSWERED') = ("is_coal_miner" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_unemployment_benefit_eligible_state CHECK (("is_unemployment_benefit_eligible_state" = 'ANSWERED') = ("is_unemployment_benefit_eligible" IS NOT NULL)),
    CONSTRAINT ck_mpc__retirement_date_state CHECK (("retirement_date_state" = 'ANSWERED') = ("retirement_date" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_severely_disabled_employment_act_state CHECK (("is_severely_disabled_employment_act_state" = 'ANSWERED') = ("is_severely_disabled_employment_act" IS NOT NULL)),
    CONSTRAINT ck_mpc__household_has_wheelchair_user_state CHECK (("household_has_wheelchair_user_state" = 'ANSWERED') = ("household_has_wheelchair_user" IS NOT NULL)),
    CONSTRAINT ck_mpc__resides_in_disability_facility_state CHECK (("resides_in_disability_facility_state" = 'ANSWERED') = ("resides_in_disability_facility" IS NOT NULL)),
    CONSTRAINT ck_mpc__long_term_care_grade_state CHECK (("long_term_care_grade_state" = 'ANSWERED') = ("long_term_care_grade" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_north_korean_defector_state CHECK (("is_north_korean_defector_state" = 'ANSWERED') = ("is_north_korean_defector" IS NOT NULL)),
    CONSTRAINT ck_mpc__is_long_term_overseas_korean_returnee_state CHECK (("is_long_term_overseas_korean_returnee_state" = 'ANSWERED') = ("is_long_term_overseas_korean_returnee" IS NOT NULL))
);

COMMENT ON TABLE housing."member_profile_checklist" IS '회원 대상 체크리스트 — 우선공급 대상 체크리스트와 후속 정보(카탈로그 2-2)를 저장한다. 처음 물을 때 행이 생기며 행이 없으면 모든 항목을 NOT_ANSWERED로 읽는다. 제약 이름의 mpc는 이 표의 줄임이다.';

COMMENT ON COLUMN housing."member_profile_checklist"."member_id" IS '프로필 주인 회원의 내부 BIGINT 키. 기본키이자 housing.member 참조이며 회원 1명당 1행이다.';

COMMENT ON CONSTRAINT pk_member_profile_checklist ON housing."member_profile_checklist" IS '회원 1명당 한 행만 둔다(member와 1:1).';

COMMENT ON CONSTRAINT fk_member_profile_checklist__member ON housing."member_profile_checklist" IS '프로필 주인 회원. 회원이 삭제되면(-248) 함께 삭제한다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_national_merit" IS '보훈: 국가유공자 등 해당 여부';

COMMENT ON COLUMN housing."member_profile_checklist"."is_national_merit_state" IS '보훈: 국가유공자 등 해당 여부의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_national_merit_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."national_merit_category" IS '보훈: 국가유공자 등 구분 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_checklist"."national_merit_category_state" IS '보훈: 국가유공자 등 구분 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__national_merit_category_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."national_merit_injury_grade" IS '보훈: 상이·장해 등급 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_checklist"."national_merit_injury_grade_state" IS '보훈: 상이·장해 등급 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__national_merit_injury_grade_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."national_merit_mpva_rank" IS '보훈: 국가보훈부 통보 순위';

COMMENT ON COLUMN housing."member_profile_checklist"."national_merit_mpva_rank_state" IS '보훈: 국가보훈부 통보 순위의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__national_merit_mpva_rank_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_independence_merit" IS '보훈: 독립유공자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_independence_merit_state" IS '보훈: 독립유공자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_independence_merit_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_returned_pow" IS '보훈: 등록포로';

COMMENT ON COLUMN housing."member_profile_checklist"."is_returned_pow_state" IS '보훈: 등록포로의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_returned_pow_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_long_term_discharged_veteran" IS '보훈: 장기복무 제대군인';

COMMENT ON COLUMN housing."member_profile_checklist"."is_long_term_discharged_veteran_state" IS '보훈: 장기복무 제대군인의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_long_term_discharged_veteran_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_injured_discharged_veteran" IS '보훈: 군 복무 중 부상 제대군인';

COMMENT ON COLUMN housing."member_profile_checklist"."is_injured_discharged_veteran_state" IS '보훈: 군 복무 중 부상 제대군인의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_injured_discharged_veteran_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_comfort_woman_victim" IS '피해자: 일본군위안부 피해자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_comfort_woman_victim_state" IS '피해자: 일본군위안부 피해자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_comfort_woman_victim_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_abductee_victim" IS '피해자: 납북피해자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_abductee_victim_state" IS '피해자: 납북피해자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_abductee_victim_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_crime_victim" IS '피해자: 범죄피해자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_crime_victim_state" IS '피해자: 범죄피해자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_crime_victim_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_sexual_violence_victim" IS '피해자: 성폭력피해자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_sexual_violence_victim_state" IS '피해자: 성폭력피해자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_sexual_violence_victim_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_domestic_violence_victim" IS '피해자: 가정폭력 피해자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_domestic_violence_victim_state" IS '피해자: 가정폭력 피해자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_domestic_violence_victim_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_child_welfare_facility_leaver" IS '시설 퇴소: 아동복지시설 퇴소자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_child_welfare_facility_leaver_state" IS '시설 퇴소: 아동복지시설 퇴소자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_child_welfare_facility_leaver_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."child_welfare_facility_leave_date" IS '시설 퇴소: 보호종료·시설 퇴소일';

COMMENT ON COLUMN housing."member_profile_checklist"."child_welfare_facility_leave_date_state" IS '시설 퇴소: 보호종료·시설 퇴소일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__child_welfare_facility_leave_date_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_youth_welfare_facility_leaver" IS '시설 퇴소: 청소년쉼터 퇴소자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_youth_welfare_facility_leaver_state" IS '시설 퇴소: 청소년쉼터 퇴소자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_youth_welfare_facility_leaver_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."youth_welfare_facility_stay_months" IS '시설 퇴소: 청소년쉼터 이용기간(개월)';

COMMENT ON COLUMN housing."member_profile_checklist"."youth_welfare_facility_stay_months_state" IS '시설 퇴소: 청소년쉼터 이용기간(개월)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__youth_welfare_facility_stay_months_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpc__youth_welfare_facility_stay_months_range ON housing."member_profile_checklist" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_child_headed_household" IS '아동 보호: 소년소녀가장';

COMMENT ON COLUMN housing."member_profile_checklist"."is_child_headed_household_state" IS '아동 보호: 소년소녀가장의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_child_headed_household_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_foster_care_family" IS '아동 보호: 아동위탁가정';

COMMENT ON COLUMN housing."member_profile_checklist"."is_foster_care_family_state" IS '아동 보호: 아동위탁가정의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_foster_care_family_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_grandparent_headed_family" IS '아동 보호: 조손가정';

COMMENT ON COLUMN housing."member_profile_checklist"."is_grandparent_headed_family_state" IS '아동 보호: 조손가정의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_grandparent_headed_family_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."minor_head_exception_type" IS '아동 보호: 미성년 세대주 예외 유형 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_checklist"."minor_head_exception_type_state" IS '아동 보호: 미성년 세대주 예외 유형 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__minor_head_exception_type_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."has_housing_vulnerable_certificate" IS '주거취약: 주거취약계층 확인서';

COMMENT ON COLUMN housing."member_profile_checklist"."has_housing_vulnerable_certificate_state" IS '주거취약: 주거취약계층 확인서의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__has_housing_vulnerable_certificate_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_vinyl_house_resident" IS '주거취약: 비닐간이공작물 거주자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_vinyl_house_resident_state" IS '주거취약: 비닐간이공작물 거주자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_vinyl_house_resident_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."non_housing_residence_type" IS '주거취약: 비주택 거주 유형 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_checklist"."non_housing_residence_type_state" IS '주거취약: 비주택 거주 유형 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__non_housing_residence_type_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."vulnerable_housing_type" IS '주거취약: 주거취약 거처 유형 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_checklist"."vulnerable_housing_type_state" IS '주거취약: 주거취약 거처 유형 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__vulnerable_housing_type_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."vulnerable_housing_start_date" IS '주거취약: 주거취약 거처 거주 시작일';

COMMENT ON COLUMN housing."member_profile_checklist"."vulnerable_housing_start_date_state" IS '주거취약: 주거취약 거처 거주 시작일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__vulnerable_housing_start_date_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_demolition_or_disaster_relocatee" IS '철거 이주: 철거지역·재해 이주자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_demolition_or_disaster_relocatee_state" IS '철거 이주: 철거지역·재해 이주자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_demolition_or_disaster_relocatee_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_unlicensed_building_tenant_compensated" IS '철거 이주: 무허가건축물 세입자 보상';

COMMENT ON COLUMN housing."member_profile_checklist"."is_unlicensed_building_tenant_compensated_state" IS '철거 이주: 무허가건축물 세입자 보상의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_unlicensed_building_tenant_compensated_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_permanent_rental_disqualified_leaver" IS '철거 이주: 영구임대 자격상실 퇴거자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_permanent_rental_disqualified_leaver_state" IS '철거 이주: 영구임대 자격상실 퇴거자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_permanent_rental_disqualified_leaver_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_permanent_rental_need_recognized" IS '철거 이주: 영구임대 입주 필요 인정자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_permanent_rental_need_recognized_state" IS '철거 이주: 영구임대 입주 필요 인정자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_permanent_rental_need_recognized_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_sme_worker" IS '근로: 중소기업 근로자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_sme_worker_state" IS '근로: 중소기업 근로자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_sme_worker_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_sme_manufacturing_worker" IS '근로: 중소기업 제조업체 근로자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_sme_manufacturing_worker_state" IS '근로: 중소기업 제조업체 근로자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_sme_manufacturing_worker_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."sme_employment_months" IS '근로: 중소기업 근무기간(개월)';

COMMENT ON COLUMN housing."member_profile_checklist"."sme_employment_months_state" IS '근로: 중소기업 근무기간(개월)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__sme_employment_months_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpc__sme_employment_months_range ON housing."member_profile_checklist" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_checklist"."has_sme_long_tenure_certificate" IS '근로: 중소기업 장기근속 확인서';

COMMENT ON COLUMN housing."member_profile_checklist"."has_sme_long_tenure_certificate_state" IS '근로: 중소기업 장기근속 확인서의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__has_sme_long_tenure_certificate_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_non_regular_worker" IS '근로: 비정규직 근로자 우선공급 대상';

COMMENT ON COLUMN housing."member_profile_checklist"."is_non_regular_worker_state" IS '근로: 비정규직 근로자 우선공급 대상의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_non_regular_worker_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_construction_worker_1yr" IS '근로: 건설근로자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_construction_worker_1yr_state" IS '근로: 건설근로자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_construction_worker_1yr_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."construction_mutual_aid_period" IS '근로: 건설근로자 퇴직공제 적립기간(단위 확정 전)';

COMMENT ON COLUMN housing."member_profile_checklist"."construction_mutual_aid_period_state" IS '근로: 건설근로자 퇴직공제 적립기간(단위 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__construction_mutual_aid_period_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpc__construction_mutual_aid_period_range ON housing."member_profile_checklist" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_checklist"."construction_daily_worker_insured_period" IS '근로: 건설일용근로자 고용보험 기간(단위 확정 전)';

COMMENT ON COLUMN housing."member_profile_checklist"."construction_daily_worker_insured_period_state" IS '근로: 건설일용근로자 고용보험 기간(단위 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__construction_daily_worker_insured_period_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpc__construction_daily_worker_insured_period_range ON housing."member_profile_checklist" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_artist" IS '근로: 예술인';

COMMENT ON COLUMN housing."member_profile_checklist"."is_artist_state" IS '근로: 예술인의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_artist_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_germany_dispatched_worker" IS '근로: 파독근로자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_germany_dispatched_worker_state" IS '근로: 파독근로자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_germany_dispatched_worker_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_coal_miner" IS '근로: 탄광근로자';

COMMENT ON COLUMN housing."member_profile_checklist"."is_coal_miner_state" IS '근로: 탄광근로자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_coal_miner_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_unemployment_benefit_eligible" IS '근로: 구직급여 수급자격 인정';

COMMENT ON COLUMN housing."member_profile_checklist"."is_unemployment_benefit_eligible_state" IS '근로: 구직급여 수급자격 인정의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_unemployment_benefit_eligible_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."retirement_date" IS '근로: 최종 퇴직일';

COMMENT ON COLUMN housing."member_profile_checklist"."retirement_date_state" IS '근로: 최종 퇴직일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__retirement_date_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_severely_disabled_employment_act" IS '장애·돌봄: 중증장애인 확인';

COMMENT ON COLUMN housing."member_profile_checklist"."is_severely_disabled_employment_act_state" IS '장애·돌봄: 중증장애인 확인의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_severely_disabled_employment_act_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."household_has_wheelchair_user" IS '장애·돌봄: 세대 내 휠체어 사용자';

COMMENT ON COLUMN housing."member_profile_checklist"."household_has_wheelchair_user_state" IS '장애·돌봄: 세대 내 휠체어 사용자의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__household_has_wheelchair_user_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."resides_in_disability_facility" IS '장애·돌봄: 장애인 거주시설 입소';

COMMENT ON COLUMN housing."member_profile_checklist"."resides_in_disability_facility_state" IS '장애·돌봄: 장애인 거주시설 입소의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__resides_in_disability_facility_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."long_term_care_grade" IS '장애·돌봄: 노인장기요양 등급 코드(허용 값 확정 전)';

COMMENT ON COLUMN housing."member_profile_checklist"."long_term_care_grade_state" IS '장애·돌봄: 노인장기요양 등급 코드(허용 값 확정 전)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__long_term_care_grade_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_north_korean_defector" IS '기타: 북한이탈주민';

COMMENT ON COLUMN housing."member_profile_checklist"."is_north_korean_defector_state" IS '기타: 북한이탈주민의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_north_korean_defector_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."is_long_term_overseas_korean_returnee" IS '기타: 장기 해외거주 후 영구귀국 재외동포';

COMMENT ON COLUMN housing."member_profile_checklist"."is_long_term_overseas_korean_returnee_state" IS '기타: 장기 해외거주 후 영구귀국 재외동포의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__is_long_term_overseas_korean_returnee_state ON housing."member_profile_checklist" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_profile_checklist"."notice_answered_keys" IS '공고 화면에서 답한 항목의 카탈로그 키 목록(출처). 없으면 온보딩·내 정보에서 답한 값이다. 값을 지우면 키도 뺀다.';

COMMENT ON COLUMN housing."member_profile_checklist"."updated_at" IS '이 행의 마지막 수정 시각. UPDATE 때 DB 트리거가 갱신한다.';

CREATE TABLE housing."member_household_person" (
    "person_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_mhp__person_id NOT NULL,
    "member_id" bigint CONSTRAINT nn_mhp__member_id NOT NULL,
    "person_type" varchar(16) CONSTRAINT nn_mhp__person_type NOT NULL,
    "relation" varchar(32),
    "birth_date" date,
    "birth_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__birth_date_state NOT NULL,
    "is_resident_together" boolean,
    "is_resident_together_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__is_resident_together_state NOT NULL,
    "is_adopted" boolean,
    "is_adopted_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__is_adopted_state NOT NULL,
    "adoption_date" date,
    "adoption_date_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__adoption_date_state NOT NULL,
    "is_from_previous_marriage" boolean,
    "is_from_previous_marriage_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__is_from_previous_marriage_state NOT NULL,
    "is_legitimated_out_of_wedlock" boolean,
    "is_legitimated_out_of_wedlock_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__is_legitimated_out_of_wedlock_state NOT NULL,
    "notice_answered_keys" text[] DEFAULT '{}' CONSTRAINT nn_mhp__notice_answered_keys NOT NULL,
    "updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_mhp__updated_at NOT NULL,
    CONSTRAINT pk_member_household_person PRIMARY KEY ("person_id"),
    CONSTRAINT fk_member_household_person__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE,
    CONSTRAINT ck_mhp__person_type_values CHECK ("person_type" IN ('CHILD','MEMBER')),
    CONSTRAINT ck_mhp__relation_values CHECK ("relation" IN ('PARENT','GRANDPARENT','SPOUSE_PARENT_OR_GRANDPARENT','GRANDCHILD','OTHER')),
    CONSTRAINT ck_mhp__relation_by_type CHECK (("person_type" = 'MEMBER') = ("relation" IS NOT NULL)),
    CONSTRAINT ck_mhp__child_only CHECK ("person_type" = 'CHILD' OR ("is_adopted" IS NULL AND "adoption_date" IS NULL AND "is_from_previous_marriage" IS NULL AND "is_legitimated_out_of_wedlock" IS NULL)),
    CONSTRAINT ck_mhp__birth_date_state CHECK (("birth_date_state" = 'ANSWERED') = ("birth_date" IS NOT NULL)),
    CONSTRAINT ck_mhp__is_resident_together_state CHECK (("is_resident_together_state" = 'ANSWERED') = ("is_resident_together" IS NOT NULL)),
    CONSTRAINT ck_mhp__is_adopted_state CHECK (("is_adopted_state" = 'ANSWERED') = ("is_adopted" IS NOT NULL)),
    CONSTRAINT ck_mhp__adoption_date_state CHECK (("adoption_date_state" = 'ANSWERED') = ("adoption_date" IS NOT NULL)),
    CONSTRAINT ck_mhp__is_from_previous_marriage_state CHECK (("is_from_previous_marriage_state" = 'ANSWERED') = ("is_from_previous_marriage" IS NOT NULL)),
    CONSTRAINT ck_mhp__is_legitimated_out_of_wedlock_state CHECK (("is_legitimated_out_of_wedlock_state" = 'ANSWERED') = ("is_legitimated_out_of_wedlock" IS NOT NULL))
);

COMMENT ON TABLE housing."member_household_person" IS '자녀·세대원 — 본인과 같은 세대로 다루는 사람(자녀 CHILD, 세대원 MEMBER)을 사람마다 한 행에 저장한다. JPA SINGLE_TABLE 상속의 구분 칼럼은 person_type이다. 배우자는 행을 만들지 않고 본인 표의 spouse_* 칼럼을 쓴다. 회원이 삭제되면 함께 삭제한다.';

COMMENT ON COLUMN housing."member_household_person"."person_id" IS '자녀·세대원 행의 내부 BIGINT 기본키. DB IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."member_household_person"."member_id" IS '이 사람을 등록한 회원의 내부 BIGINT 키. housing.member를 참조한다.';

COMMENT ON COLUMN housing."member_household_person"."person_type" IS '행 종류. CHILD 자녀(온보딩 4-1-1, 태아 포함), MEMBER 공고에서 받은 세대원(household_members). JPA @DiscriminatorColumn과 이름·값이 같다.';

COMMENT ON COLUMN housing."member_household_person"."relation" IS 'MEMBER 행의 본인 기준 관계 코드. CHILD 행은 NULL이다(배우자·자녀는 MEMBER로 두지 않는다).';

COMMENT ON COLUMN housing."member_household_person"."birth_date" IS '생년월일. CHILD는 생년월일 또는 출산 예정일(오늘 이후면 태아, children[].child_birth_date)';

COMMENT ON COLUMN housing."member_household_person"."birth_date_state" IS '생년월일. CHILD는 생년월일 또는 출산 예정일(오늘 이후면 태아, children[].child_birth_date)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mhp__birth_date_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_household_person"."is_resident_together" IS '주민등록상 같은 세대(동일 등본)인지. 태아는 NOT_APPLICABLE';

COMMENT ON COLUMN housing."member_household_person"."is_resident_together_state" IS '주민등록상 같은 세대(동일 등본)인지. 태아는 NOT_APPLICABLE의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mhp__is_resident_together_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_household_person"."is_adopted" IS '(CHILD만) 입양 자녀인지';

COMMENT ON COLUMN housing."member_household_person"."is_adopted_state" IS '(CHILD만) 입양 자녀인지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mhp__is_adopted_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_household_person"."adoption_date" IS '(CHILD만) 입양일';

COMMENT ON COLUMN housing."member_household_person"."adoption_date_state" IS '(CHILD만) 입양일의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mhp__adoption_date_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_household_person"."is_from_previous_marriage" IS '(CHILD만) 이전 혼인에서 얻은 자녀인지';

COMMENT ON COLUMN housing."member_household_person"."is_from_previous_marriage_state" IS '(CHILD만) 이전 혼인에서 얻은 자녀인지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mhp__is_from_previous_marriage_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_household_person"."is_legitimated_out_of_wedlock" IS '(CHILD만) 혼인 중 출생자로 인정되는지';

COMMENT ON COLUMN housing."member_household_person"."is_legitimated_out_of_wedlock_state" IS '(CHILD만) 혼인 중 출생자로 인정되는지의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mhp__is_legitimated_out_of_wedlock_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON COLUMN housing."member_household_person"."notice_answered_keys" IS '공고 화면에서 답한 항목의 카탈로그 키 목록(출처). 없으면 온보딩·내 정보에서 답한 값이다. 값을 지우면 키도 뺀다.';

COMMENT ON COLUMN housing."member_household_person"."updated_at" IS '이 행의 마지막 수정 시각. UPDATE 때 DB 트리거가 갱신한다.';

COMMENT ON CONSTRAINT pk_member_household_person ON housing."member_household_person" IS '자녀·세대원 행을 person_id로 유일하게 식별한다.';

COMMENT ON CONSTRAINT fk_member_household_person__member ON housing."member_household_person" IS '등록한 회원. 회원이 삭제되면(-248) 함께 삭제한다.';

COMMENT ON CONSTRAINT ck_mhp__person_type_values ON housing."member_household_person" IS 'JPA 구분 값 CHILD·MEMBER만 저장한다.';

COMMENT ON CONSTRAINT ck_mhp__relation_values ON housing."member_household_person" IS '세대원 관계는 온보딩 관계 코드에서 배우자·자녀를 뺀 값만 저장한다.';

COMMENT ON CONSTRAINT ck_mhp__relation_by_type ON housing."member_household_person" IS 'MEMBER 행만 관계가 있고 CHILD 행은 관계가 없다.';

COMMENT ON CONSTRAINT ck_mhp__child_only ON housing."member_household_person" IS '입양·이전 혼인·혼인 중 출생자 인정 칸은 CHILD 행에만 저장한다.';

CREATE INDEX idx_member_household_person__member_id ON housing."member_household_person" ("member_id");

CREATE TRIGGER tr_member_profile_basic_touch BEFORE UPDATE ON housing."member_profile_basic" FOR EACH ROW EXECUTE FUNCTION housing.touch_updated_at();

COMMENT ON TRIGGER tr_member_profile_basic_touch ON housing."member_profile_basic" IS '수정 시각 자동 기록. UPDATE 시 updated_at을 현재 저장 시각으로 바꾼다.';

CREATE TRIGGER tr_member_profile_extra_touch BEFORE UPDATE ON housing."member_profile_extra" FOR EACH ROW EXECUTE FUNCTION housing.touch_updated_at();

COMMENT ON TRIGGER tr_member_profile_extra_touch ON housing."member_profile_extra" IS '수정 시각 자동 기록. UPDATE 시 updated_at을 현재 저장 시각으로 바꾼다.';

CREATE TRIGGER tr_member_profile_checklist_touch BEFORE UPDATE ON housing."member_profile_checklist" FOR EACH ROW EXECUTE FUNCTION housing.touch_updated_at();

COMMENT ON TRIGGER tr_member_profile_checklist_touch ON housing."member_profile_checklist" IS '수정 시각 자동 기록. UPDATE 시 updated_at을 현재 저장 시각으로 바꾼다.';

CREATE TRIGGER tr_member_household_person_touch BEFORE UPDATE ON housing."member_household_person" FOR EACH ROW EXECUTE FUNCTION housing.touch_updated_at();

COMMENT ON TRIGGER tr_member_household_person_touch ON housing."member_household_person" IS '수정 시각 자동 기록. UPDATE 시 updated_at을 현재 저장 시각으로 바꾼다.';

-- member.profile_updated_at: 프로필이 새 표로 옮겨 왔으므로 새 표가 바뀔 때도 갱신한다.
-- 새 표의 AFTER 트리거가 member를 UPDATE하면 member의 BEFORE 트리거가 중첩 단계(pg_trigger_depth() > 1)로 실행된다.
-- 그때만 profile_updated_at을 갱신하고, 회원 행을 직접 UPDATE할 때는 기존처럼 profile_json·profile_completed_at 변경만 본다.
CREATE OR REPLACE FUNCTION housing.touch_profile_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN
 IF (NEW.profile_json,NEW.profile_completed_at) IS DISTINCT FROM (OLD.profile_json,OLD.profile_completed_at)
    OR pg_trigger_depth() > 1 THEN
   NEW.profile_updated_at:=clock_timestamp();
 ELSE NEW.profile_updated_at:=OLD.profile_updated_at;
 END IF;
 RETURN NEW;
END $$;

COMMENT ON FUNCTION housing.touch_profile_updated_at() IS 'profile_json·온보딩 완료 시각이 실제 변경되었거나 프로필 표 트리거가 회원 행을 갱신할 때만 profile_updated_at을 갱신한다. 다른 회원 필드 변경과 임의 시각 재지정은 프로필 변경으로 취급하지 않는다.';

CREATE FUNCTION housing.touch_member_profile_section() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN
 UPDATE housing."member" SET profile_updated_at = clock_timestamp()
 WHERE member_id = COALESCE(NEW.member_id, OLD.member_id);
 RETURN NULL;
END $$;

COMMENT ON FUNCTION housing.touch_member_profile_section() IS '프로필 표 행이 추가·변경·삭제되면 주인 회원의 profile_updated_at을 갱신한다. 회원 삭제로 함께 지워질 때는 회원 행이 이미 없어 아무것도 바꾸지 않는다.';

CREATE TRIGGER tr_member_profile_basic_profile_touch AFTER INSERT OR UPDATE OR DELETE ON housing."member_profile_basic" FOR EACH ROW EXECUTE FUNCTION housing.touch_member_profile_section();

COMMENT ON TRIGGER tr_member_profile_basic_profile_touch ON housing."member_profile_basic" IS '이 표가 바뀌면 회원의 프로필 마지막 수정 시각(member.profile_updated_at)을 갱신한다.';

CREATE TRIGGER tr_member_profile_extra_profile_touch AFTER INSERT OR UPDATE OR DELETE ON housing."member_profile_extra" FOR EACH ROW EXECUTE FUNCTION housing.touch_member_profile_section();

COMMENT ON TRIGGER tr_member_profile_extra_profile_touch ON housing."member_profile_extra" IS '이 표가 바뀌면 회원의 프로필 마지막 수정 시각(member.profile_updated_at)을 갱신한다.';

CREATE TRIGGER tr_member_profile_checklist_profile_touch AFTER INSERT OR UPDATE OR DELETE ON housing."member_profile_checklist" FOR EACH ROW EXECUTE FUNCTION housing.touch_member_profile_section();

COMMENT ON TRIGGER tr_member_profile_checklist_profile_touch ON housing."member_profile_checklist" IS '이 표가 바뀌면 회원의 프로필 마지막 수정 시각(member.profile_updated_at)을 갱신한다.';

CREATE TRIGGER tr_member_household_person_profile_touch AFTER INSERT OR UPDATE OR DELETE ON housing."member_household_person" FOR EACH ROW EXECUTE FUNCTION housing.touch_member_profile_section();

COMMENT ON TRIGGER tr_member_household_person_profile_touch ON housing."member_household_person" IS '이 표가 바뀌면 회원의 프로필 마지막 수정 시각(member.profile_updated_at)을 갱신한다.';

-- 프로필 표는 backend만 쓴다(회원 테이블과 같은 권한). AI 계정에는 주지 않는다
GRANT SELECT, INSERT, UPDATE, DELETE ON housing."member_profile_basic" TO backend;
GRANT SELECT, INSERT, UPDATE, DELETE ON housing."member_profile_extra" TO backend;
GRANT SELECT, INSERT, UPDATE, DELETE ON housing."member_profile_checklist" TO backend;
GRANT SELECT, INSERT, UPDATE, DELETE ON housing."member_household_person" TO backend;
