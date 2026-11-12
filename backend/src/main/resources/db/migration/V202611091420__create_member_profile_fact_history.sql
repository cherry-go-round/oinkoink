-- 회원 프로필 시점별 값 이력 (S15P31A303-578, ADR 0020) · PostgreSQL 18.x
-- 소득·자산·자동차·무주택·거주지·세대주·수급 자격 칸은 값이 바뀌면 덮어쓰지 않고 바뀐 날부터의 값을 한 행 더한다.
-- 현재 값은 그대로 프로필 표(ADR 0009)에 있고, 이 표는 판정 요청 person.fact_history에 싣는 사본이다.
-- 대상 칸 명단과 행을 더하는 규칙은 Java FactHistory가 정한다. 칸을 더하면 Java와 아래 첫 행 채우기를 새 파일로 함께 고친다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md).

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

CREATE TABLE housing."member_profile_fact_history" (
    "member_id" bigint CONSTRAINT nn_mpfh__member_id NOT NULL,
    "field_key" varchar(64) CONSTRAINT nn_mpfh__field_key NOT NULL,
    "effective_from" date CONSTRAINT nn_mpfh__effective_from NOT NULL,
    "state" housing.answer_state CONSTRAINT nn_mpfh__state NOT NULL,
    "value" jsonb,
    "updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_mpfh__updated_at NOT NULL,
    CONSTRAINT pk_member_profile_fact_history PRIMARY KEY ("member_id", "field_key", "effective_from"),
    CONSTRAINT fk_mpfh__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE,
    CONSTRAINT ck_mpfh__value_state CHECK (("state" = 'ANSWERED') = ("value" IS NOT NULL))
);

COMMENT ON TABLE housing."member_profile_fact_history" IS '회원 프로필 시점별 값 — 이력 대상 칸(ADR 0020)의 값과 응답 상태를 적용 시작일마다 한 행으로 둔다. 판정 엔진이 규칙의 기준일에 맞는 값을 고르도록 판정 요청에 싣는다. 제약 이름의 mpfh는 이 표의 줄임이다.';
COMMENT ON COLUMN housing."member_profile_fact_history"."field_key" IS '컬럼 카탈로그 식별자(프로필 표의 칼럼 이름).';
COMMENT ON COLUMN housing."member_profile_fact_history"."effective_from" IS '이 값을 적용하기 시작한 날(저장한 날, 한국 시간). 같은 날 다시 고치면 그 행을 덮어쓴다. 칸의 첫 행은 엔진이 그 이전 기간 전체에 적용한다.';
COMMENT ON COLUMN housing."member_profile_fact_history"."state" IS '응답 상태. 모름(UNKNOWN)·미입력(NOT_ANSWERED)이 값으로 바뀌면 새 행을 더하지 않고 그 행을 덮어쓴다.';
COMMENT ON COLUMN housing."member_profile_fact_history"."value" IS '판정 요청에 싣는 값(숫자·불·문자·날짜 문자열·목록). ANSWERED일 때만 있다.';

-- 기존 회원: 대상 칸의 지금 값을 첫 행으로 둔다. 첫 값은 엔진이 과거 전체에 적용하므로 날짜는 가입일로 둔다.
-- 아직 묻지 않은 칸(NOT_ANSWERED)은 넣지 않는다
INSERT INTO housing."member_profile_fact_history" ("member_id", "field_key", "effective_from", "state", "value")
SELECT b."member_id", f.key, (m."created_at" AT TIME ZONE 'Asia/Seoul')::date, f.state,
    CASE WHEN f.state = 'ANSWERED' THEN f.value END
FROM housing."member_profile_basic" b
JOIN housing."member" m ON m."member_id" = b."member_id"
CROSS JOIN LATERAL (VALUES
    ('applicant_monthly_income', b."applicant_monthly_income_state", to_jsonb(b."applicant_monthly_income")),
    ('spouse_has_income', b."spouse_has_income_state", to_jsonb(b."spouse_has_income")),
    ('spouse_monthly_income', b."spouse_monthly_income_state", to_jsonb(b."spouse_monthly_income")),
    ('applicant_total_assets', b."applicant_total_assets_state", to_jsonb(b."applicant_total_assets")),
    ('owns_car', b."owns_car_state", to_jsonb(b."owns_car")),
    ('applicant_car_value', b."applicant_car_value_state", to_jsonb(b."applicant_car_value")),
    ('owns_house', b."owns_house_state", to_jsonb(b."owns_house")),
    ('household_member_owns_house', b."household_member_owns_house_state", to_jsonb(b."household_member_owns_house")),
    ('residence_sido', b."residence_sido_state", to_jsonb(b."residence_sido")),
    ('residence_sigungu', b."residence_sigungu_state", to_jsonb(b."residence_sigungu")),
    ('residence_move_in_date', b."residence_move_in_date_state", to_jsonb(b."residence_move_in_date")),
    ('is_household_head', b."is_household_head_state", to_jsonb(b."is_household_head")),
    ('welfare_qualifications', b."welfare_qualifications_state", to_jsonb(b."welfare_qualifications"))
) AS f(key, state, value)
WHERE f.state <> 'NOT_ANSWERED';

INSERT INTO housing."member_profile_fact_history" ("member_id", "field_key", "effective_from", "state", "value")
SELECT e."member_id", f.key, (m."created_at" AT TIME ZONE 'Asia/Seoul')::date, f.state,
    CASE WHEN f.state = 'ANSWERED' THEN f.value END
FROM housing."member_profile_extra" e
JOIN housing."member" m ON m."member_id" = e."member_id"
CROSS JOIN LATERAL (VALUES
    ('co_registered_parents_monthly_income', e."co_registered_parents_monthly_income_state",
        to_jsonb(e."co_registered_parents_monthly_income")),
    ('co_registered_members_monthly_income', e."co_registered_members_monthly_income_state",
        to_jsonb(e."co_registered_members_monthly_income")),
    ('spouse_total_assets', e."spouse_total_assets_state", to_jsonb(e."spouse_total_assets")),
    ('co_registered_parents_total_assets', e."co_registered_parents_total_assets_state",
        to_jsonb(e."co_registered_parents_total_assets")),
    ('co_registered_members_total_assets', e."co_registered_members_total_assets_state",
        to_jsonb(e."co_registered_members_total_assets")),
    ('spouse_car_value', e."spouse_car_value_state", to_jsonb(e."spouse_car_value")),
    ('co_registered_parents_car_value', e."co_registered_parents_car_value_state",
        to_jsonb(e."co_registered_parents_car_value")),
    ('co_registered_members_car_value', e."co_registered_members_car_value_state",
        to_jsonb(e."co_registered_members_car_value")),
    ('spouse_owns_house', e."spouse_owns_house_state", to_jsonb(e."spouse_owns_house")),
    ('co_registered_parents_owns_house', e."co_registered_parents_owns_house_state",
        to_jsonb(e."co_registered_parents_owns_house")),
    ('co_registered_members_owns_house', e."co_registered_members_owns_house_state",
        to_jsonb(e."co_registered_members_owns_house")),
    ('supported_ascendant_owns_house', e."supported_ascendant_owns_house_state",
        to_jsonb(e."supported_ascendant_owns_house")),
    ('residence_start_date', e."residence_start_date_state", to_jsonb(e."residence_start_date")),
    ('sido_residence_start_date', e."sido_residence_start_date_state", to_jsonb(e."sido_residence_start_date"))
) AS f(key, state, value)
WHERE f.state <> 'NOT_ANSWERED';

-- 프로필 표와 같이 backend만 쓴다. AI 계정에는 주지 않는다(판정 서버는 요청 본문으로 받는다)
GRANT SELECT, INSERT, UPDATE, DELETE ON housing."member_profile_fact_history" TO backend;
