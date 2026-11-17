-- 공고 단지 원값·단지별 일정·단지 주택형과 기관 API 응답 원본 (S15P31A303-783) · PostgreSQL 18.x
-- LH는 한 공고 안에서 단지명을 단지(dsSbd)·단지 이미지(dsSbdAhfl)·일정(dsSplScdl)·공급정보(dsList01·02)에
-- 같은 글자로 준다. ai_worker가 단지명으로 일정·주택형을 단지에 붙여 저장하고, backend는 읽기만 한다.
-- 수집 값이라 규칙 재생성 차수(rule_revision)와 무관하다. 같은 단지·순서는 다시 받을 때 덮어쓴다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 바꿀 것은 새 파일로 추가한다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

ALTER TABLE housing."notice_complex"
    ADD COLUMN "source_json" jsonb DEFAULT '{}'::jsonb CONSTRAINT nn_notice_complex__source_json NOT NULL,
    ADD COLUMN "schedule_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_notice_complex__schedule_json NOT NULL,
    ADD CONSTRAINT ck_notice_complex__source_json_object CHECK (jsonb_typeof("source_json") = 'object'),
    ADD CONSTRAINT ck_notice_complex__schedule_json_array CHECK (jsonb_typeof("schedule_json") = 'array');

COMMENT ON COLUMN housing."notice_complex"."source_json" IS '기관이 준 단지 행 원값 전체(LH dsSbd). 전용면적 범위·난방·편의시설 등 따로 칸이 없는 값이 여기 있다. 없으면 빈 객체.';

COMMENT ON COLUMN housing."notice_complex"."schedule_json" IS '단지별 공급 일정(LH 상세 dsSplScdl 중 단지명이 이 단지인 행). [{application_start, application_end, application_period, document_target_announcement, document_start, document_end, winner_announcement, contract_start, contract_end, source_row}], 날짜는 YYYY-MM-DD 또는 null. 없으면 빈 배열.';

COMMENT ON CONSTRAINT ck_notice_complex__source_json_object ON housing."notice_complex" IS '단지 행 원값은 JSON 객체다.';

COMMENT ON CONSTRAINT ck_notice_complex__schedule_json_array ON housing."notice_complex" IS '단지별 일정은 JSON 배열이다.';

CREATE TABLE housing."notice_complex_house_type" (
    "notice_complex_house_type_id" bigint GENERATED ALWAYS AS IDENTITY
        CONSTRAINT nn_notice_complex_house_type__id NOT NULL,
    "notice_complex_id" bigint CONSTRAINT nn_notice_complex_house_type__notice_complex_id NOT NULL,
    "row_order" integer CONSTRAINT nn_notice_complex_house_type__row_order NOT NULL,
    "house_type" text CONSTRAINT nn_notice_complex_house_type__house_type NOT NULL,
    "exclusive_area" numeric(10, 4),
    "supply_area" numeric(10, 4),
    "total_household_count" integer,
    "supply_household_count" integer,
    "deposit_amount" bigint,
    "monthly_rent" bigint,
    "source_json" jsonb DEFAULT '{}'::jsonb CONSTRAINT nn_notice_complex_house_type__source_json NOT NULL,
    "collected_at" timestamptz(6) DEFAULT clock_timestamp()
        CONSTRAINT nn_notice_complex_house_type__collected_at NOT NULL,
    CONSTRAINT pk_notice_complex_house_type PRIMARY KEY ("notice_complex_house_type_id"),
    CONSTRAINT fk_notice_complex_house_type__notice_complex FOREIGN KEY ("notice_complex_id")
        REFERENCES housing."notice_complex" ("notice_complex_id"),
    CONSTRAINT uq_notice_complex_house_type__complex_order UNIQUE ("notice_complex_id", "row_order"),
    CONSTRAINT ck_notice_complex_house_type__row_order_range CHECK ("row_order" >= 0),
    CONSTRAINT ck_notice_complex_house_type__house_type_not_blank CHECK (btrim("house_type") <> ''),
    CONSTRAINT ck_notice_complex_house_type__areas_range CHECK (
        ("exclusive_area" IS NULL OR "exclusive_area" >= 0) AND ("supply_area" IS NULL OR "supply_area" >= 0)),
    CONSTRAINT ck_notice_complex_house_type__counts_range CHECK (
        ("total_household_count" IS NULL OR "total_household_count" >= 0)
        AND ("supply_household_count" IS NULL OR "supply_household_count" >= 0)),
    CONSTRAINT ck_notice_complex_house_type__amounts_range CHECK (
        ("deposit_amount" IS NULL OR "deposit_amount" >= 0) AND ("monthly_rent" IS NULL OR "monthly_rent" >= 0)),
    CONSTRAINT ck_notice_complex_house_type__source_json_object CHECK (jsonb_typeof("source_json") = 'object')
);

COMMENT ON TABLE housing."notice_complex_house_type" IS '공고 단지의 주택형 한 줄 — 기관 공급정보(LH lhLeaseNoticeSplInfo1 dsList01·dsList02)의 단지별 주택형·면적·세대수·금액. 추출 결과가 아니라 수집 값이다. 단지 행(notice_complex)마다 기관 응답 순서대로 둔다.';

COMMENT ON CONSTRAINT pk_notice_complex_house_type ON housing."notice_complex_house_type" IS '주택형 행을 내부 BIGINT notice_complex_house_type_id로 식별한다.';

COMMENT ON CONSTRAINT fk_notice_complex_house_type__notice_complex ON housing."notice_complex_house_type" IS '주택형이 속한 공고 단지.';

COMMENT ON CONSTRAINT uq_notice_complex_house_type__complex_order ON housing."notice_complex_house_type" IS '한 단지 안에서 기관 응답 순서는 하나다. 다시 받을 때 이 키로 덮어쓴다.';

COMMENT ON CONSTRAINT ck_notice_complex_house_type__row_order_range ON housing."notice_complex_house_type" IS '순서는 0부터다.';

COMMENT ON CONSTRAINT ck_notice_complex_house_type__house_type_not_blank ON housing."notice_complex_house_type" IS '주택형 원값이 빈 행은 두지 않는다(매입·전세의 주택 행은 이 표에 넣지 않는다).';

COMMENT ON CONSTRAINT ck_notice_complex_house_type__areas_range ON housing."notice_complex_house_type" IS '면적은 음수가 될 수 없다.';

COMMENT ON CONSTRAINT ck_notice_complex_house_type__counts_range ON housing."notice_complex_house_type" IS '세대수는 음수가 될 수 없다.';

COMMENT ON CONSTRAINT ck_notice_complex_house_type__amounts_range ON housing."notice_complex_house_type" IS '금액은 음수가 될 수 없다.';

COMMENT ON CONSTRAINT ck_notice_complex_house_type__source_json_object ON housing."notice_complex_house_type" IS '행 원값은 JSON 객체다.';

COMMENT ON COLUMN housing."notice_complex_house_type"."notice_complex_house_type_id" IS '주택형 행의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."notice_complex_house_type"."notice_complex_id" IS '주택형이 속한 공고 단지의 내부 키. housing.notice_complex를 참조한다.';

COMMENT ON COLUMN housing."notice_complex_house_type"."row_order" IS '단지 안의 기관 응답 순서(0부터).';

COMMENT ON COLUMN housing."notice_complex_house_type"."house_type" IS '기관이 준 주택형 원값(LH HTY_NNA·HTY_NM, 예: 16A형(대학생, 청년), 74.9300A). 추출·평면도의 주택형 표기와 다를 수 있다.';

COMMENT ON COLUMN housing."notice_complex_house_type"."exclusive_area" IS '전용면적(㎡, LH DDO_AR·RSDN_DDO_AR). 숫자로 읽지 못했으면 NULL.';

COMMENT ON COLUMN housing."notice_complex_house_type"."supply_area" IS '공급면적(㎡, LH SPL_AR). 숫자로 읽지 못했으면 NULL.';

COMMENT ON COLUMN housing."notice_complex_house_type"."total_household_count" IS '단지의 이 주택형 총세대수(LH HSH_CNT·TOT_HSH_CNT). 숫자로 읽지 못했으면 NULL.';

COMMENT ON COLUMN housing."notice_complex_house_type"."supply_household_count" IS '이번 공고에 공급하는 세대수(LH NOW_HSH_CNT). 분양전환형(060)처럼 칸이 없으면 NULL.';

COMMENT ON COLUMN housing."notice_complex_house_type"."deposit_amount" IS '임대보증금(원, LH LS_GMY). 분양전환형(060)만 숫자로 오고 나머지는 "공고문 참조"라 NULL.';

COMMENT ON COLUMN housing."notice_complex_house_type"."monthly_rent" IS '월임대료(원, LH RFE·MM_RFE). 보증금과 같이 060만 숫자다.';

COMMENT ON COLUMN housing."notice_complex_house_type"."source_json" IS '기관이 준 공급 행 원값 전체.';

COMMENT ON COLUMN housing."notice_complex_house_type"."collected_at" IS '이 행을 마지막으로 저장한 시각. DB의 clock_timestamp()로 채운다.';

CREATE TABLE housing."notice_source_response" (
    "notice_source_response_id" bigint GENERATED ALWAYS AS IDENTITY
        CONSTRAINT nn_notice_source_response__id NOT NULL,
    "notice_version_id" bigint CONSTRAINT nn_notice_source_response__notice_version_id NOT NULL,
    "source_kind" varchar(32) CONSTRAINT nn_notice_source_response__source_kind NOT NULL,
    "response_json" jsonb CONSTRAINT nn_notice_source_response__response_json NOT NULL,
    "fetched_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_notice_source_response__fetched_at NOT NULL,
    CONSTRAINT pk_notice_source_response PRIMARY KEY ("notice_source_response_id"),
    CONSTRAINT fk_notice_source_response__notice_version FOREIGN KEY ("notice_version_id")
        REFERENCES housing."notice_version" ("notice_version_id"),
    CONSTRAINT uq_notice_source_response__version_kind UNIQUE ("notice_version_id", "source_kind"),
    CONSTRAINT ck_notice_source_response__source_kind_values CHECK ("source_kind" IN ('LH_DETAIL','LH_SUPPLY')),
    CONSTRAINT ck_notice_source_response__response_json_shape CHECK (
        jsonb_typeof("response_json") IN ('array','object'))
);

COMMENT ON TABLE housing."notice_source_response" IS '기관 공고 API 응답 원본 — 공고 버전마다 종류별 응답 하나. 단지·주택형·일정으로 옮기지 않은 블록(계약 장소·정정 사유·매입 주택 행 등)도 여기 그대로 남는다.';

COMMENT ON CONSTRAINT pk_notice_source_response ON housing."notice_source_response" IS '응답 행을 내부 BIGINT notice_source_response_id로 식별한다.';

COMMENT ON CONSTRAINT fk_notice_source_response__notice_version ON housing."notice_source_response" IS '응답을 받은 공고 버전.';

COMMENT ON CONSTRAINT uq_notice_source_response__version_kind ON housing."notice_source_response" IS '공고 버전·종류마다 응답은 하나다. 다시 받을 때 이 키로 덮어쓴다.';

COMMENT ON CONSTRAINT ck_notice_source_response__source_kind_values ON housing."notice_source_response" IS '응답 종류 값 목록.';

COMMENT ON CONSTRAINT ck_notice_source_response__response_json_shape ON housing."notice_source_response" IS '응답 원본은 JSON 배열 또는 객체다.';

COMMENT ON COLUMN housing."notice_source_response"."notice_source_response_id" IS '응답 행의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."notice_source_response"."notice_version_id" IS '응답을 받은 공고 버전의 내부 키. housing.notice_version을 참조한다.';

COMMENT ON COLUMN housing."notice_source_response"."source_kind" IS '응답 종류. LH_DETAIL LH 공고별 상세정보, LH_SUPPLY LH 공고별 공급정보.';

COMMENT ON COLUMN housing."notice_source_response"."response_json" IS '기관이 준 응답 본문 그대로(LH는 블록 목록 배열). 인증키는 들어 있지 않다.';

COMMENT ON COLUMN housing."notice_source_response"."fetched_at" IS '응답을 마지막으로 받아 저장한 시각. DB의 clock_timestamp()로 채운다.';

-- ai_worker가 쓰고 다시 받을 때 덮어쓴다. backend는 읽기만 한다. ai_api는 쓰지 않는다
GRANT SELECT ON housing."notice_complex_house_type", housing."notice_source_response" TO backend;
GRANT SELECT, INSERT, UPDATE ON housing."notice_complex_house_type", housing."notice_source_response" TO ai_worker;
