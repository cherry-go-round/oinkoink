-- 공고 단지 위치 (S15P31A303-505) · PostgreSQL 18.x
-- 기관 공고 API가 주는 단지(LH 상세 dsSbd)의 주소·좌표·주변 생활시설을 공고 버전마다 둔다.
-- 추출 규칙이 아니라 수집 값이라 규칙 재생성 차수(rule_revision)와 무관하다. 재추출해도 다시 구하지 않는다.
-- ai_worker가 배치·fill-complexes로 쓰고(같은 단지는 다시 구해 덮어씀), backend는 공고 상세 A19로 읽는다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 바꿀 것은 새 파일로 추가한다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

CREATE TABLE housing."notice_complex" (
    "notice_complex_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_notice_complex__id NOT NULL,
    "notice_version_id" bigint CONSTRAINT nn_notice_complex__notice_version_id NOT NULL,
    "complex_order" integer CONSTRAINT nn_notice_complex__complex_order NOT NULL,
    "name" text,
    "source_address" text,
    "source_detail_address" text,
    "road_address" text,
    "jibun_address" text,
    "latitude" double precision,
    "longitude" double precision,
    "household_count" integer,
    "move_in_month" text,
    "locate_status" varchar(32) CONSTRAINT nn_notice_complex__locate_status NOT NULL,
    "nearby_json" jsonb DEFAULT '{}'::jsonb CONSTRAINT nn_notice_complex__nearby_json NOT NULL,
    "located_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_notice_complex__located_at NOT NULL,
    CONSTRAINT pk_notice_complex PRIMARY KEY ("notice_complex_id"),
    CONSTRAINT fk_notice_complex__notice_version FOREIGN KEY ("notice_version_id")
        REFERENCES housing."notice_version" ("notice_version_id"),
    CONSTRAINT uq_notice_complex__version_order UNIQUE ("notice_version_id", "complex_order"),
    CONSTRAINT ck_notice_complex__complex_order_range CHECK ("complex_order" >= 0),
    CONSTRAINT ck_notice_complex__name_or_address CHECK (
        btrim(coalesce("name", '')) <> '' OR btrim(coalesce("source_address", '')) <> ''),
    CONSTRAINT ck_notice_complex__coordinates_pair CHECK (("latitude" IS NULL) = ("longitude" IS NULL)),
    CONSTRAINT ck_notice_complex__coordinates_range CHECK (
        "latitude" IS NULL OR ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)),
    CONSTRAINT ck_notice_complex__household_count_range CHECK ("household_count" IS NULL OR "household_count" >= 0),
    CONSTRAINT ck_notice_complex__locate_status_values CHECK (
        "locate_status" IN ('LOCATED','NOT_FOUND','FAILED','SKIPPED')),
    CONSTRAINT ck_notice_complex__located_has_coordinates CHECK (
        ("locate_status" = 'LOCATED') = ("latitude" IS NOT NULL)),
    CONSTRAINT ck_notice_complex__nearby_json_object CHECK (jsonb_typeof("nearby_json") = 'object')
);

COMMENT ON TABLE housing."notice_complex" IS '공고 단지 위치 — 기관 공고 API가 주는 단지 하나의 주소·좌표·주변 생활시설. 공고 버전마다 기관 목록 순서대로 둔다. 추출 모집단위(recruitment_unit)와는 아직 연결하지 않는다(이름이 기관 API와 추출에서 다르다).';

COMMENT ON CONSTRAINT pk_notice_complex ON housing."notice_complex" IS '단지 행을 내부 BIGINT notice_complex_id로 식별한다.';

COMMENT ON CONSTRAINT fk_notice_complex__notice_version ON housing."notice_complex" IS '단지 목록을 받은 공고 버전. 정정으로 새 버전이 생기면 그 버전의 단지를 따로 둔다.';

COMMENT ON CONSTRAINT uq_notice_complex__version_order ON housing."notice_complex" IS '한 공고 버전 안에서 기관 목록 순서는 하나다. 다시 구할 때 이 키로 덮어쓴다.';

COMMENT ON CONSTRAINT ck_notice_complex__name_or_address ON housing."notice_complex" IS '단지명과 원문 주소가 모두 빈 행은 두지 않는다.';

COMMENT ON CONSTRAINT ck_notice_complex__coordinates_pair ON housing."notice_complex" IS '위도와 경도는 함께 있거나 함께 없다.';

COMMENT ON CONSTRAINT ck_notice_complex__coordinates_range ON housing."notice_complex" IS 'WGS84 위경도 범위를 벗어난 값을 막는다.';

COMMENT ON CONSTRAINT ck_notice_complex__household_count_range ON housing."notice_complex" IS '세대수는 음수가 될 수 없다.';

COMMENT ON CONSTRAINT ck_notice_complex__locate_status_values ON housing."notice_complex" IS '위치 찾기 결과 값 목록.';

COMMENT ON CONSTRAINT ck_notice_complex__located_has_coordinates ON housing."notice_complex" IS 'LOCATED일 때만 좌표가 있다.';

COMMENT ON CONSTRAINT ck_notice_complex__nearby_json_object ON housing."notice_complex" IS '주변 시설 요약은 JSON 객체다. 구하지 않았으면 빈 객체다.';

COMMENT ON COLUMN housing."notice_complex"."notice_complex_id" IS '단지 행의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."notice_complex"."notice_version_id" IS '단지 목록을 받은 공고 버전의 내부 키. housing.notice_version을 참조한다.';

COMMENT ON COLUMN housing."notice_complex"."complex_order" IS '기관 목록 안의 단지 순서(0부터). 화면 정렬 기준이다.';

COMMENT ON COLUMN housing."notice_complex"."name" IS '기관이 준 단지명 원값(LH LCC_NT_NM·BZDT_NM). 추출 모집단위 이름과 다를 수 있다. 없으면 NULL.';

COMMENT ON COLUMN housing."notice_complex"."source_address" IS '기관이 준 주소 원값(LH LGDN_ADR·LCT_ARA_ADR). 동까지만 있을 수 있다. 없으면 NULL.';

COMMENT ON COLUMN housing."notice_complex"."source_detail_address" IS '기관이 준 상세주소 원값(LH LGDN_DTL_ADR·LCT_ARA_DTL_ADR). 주소가 동까지만이면 번지·도로명이 여기 온다. 없으면 NULL.';

COMMENT ON COLUMN housing."notice_complex"."road_address" IS '도로명주소 검색 API가 준 표준 도로명주소(참고항목 제외). 찾지 못했으면 NULL.';

COMMENT ON COLUMN housing."notice_complex"."jibun_address" IS '도로명주소 검색 API가 준 표준 지번주소. 찾지 못했으면 NULL.';

COMMENT ON COLUMN housing."notice_complex"."latitude" IS 'WGS84 위도(VWorld 지오코더). LOCATED가 아니면 NULL.';

COMMENT ON COLUMN housing."notice_complex"."longitude" IS 'WGS84 경도(VWorld 지오코더). LOCATED가 아니면 NULL.';

COMMENT ON COLUMN housing."notice_complex"."household_count" IS '기관이 준 단지 총세대수. 숫자로 읽지 못했으면 NULL.';

COMMENT ON COLUMN housing."notice_complex"."move_in_month" IS '기관이 준 입주 예정월 원값. 형식이 공고마다 다르다(2018.06, 2018년 11월). 없으면 NULL.';

COMMENT ON COLUMN housing."notice_complex"."locate_status" IS '위치 찾기 결과. LOCATED 좌표 있음, NOT_FOUND 주소로 찾지 못함, FAILED 외부 API 오류, SKIPPED 키가 없어 찾지 않음.';

COMMENT ON COLUMN housing."notice_complex"."nearby_json" IS '좌표 주변 생활시설 요약(카카오 로컬 카테고리 검색). {radius_m, categories:[{code, label, count, places:[{name, distance_m, latitude, longitude}]}]}. 구하지 않았거나 실패하면 빈 객체.';

COMMENT ON COLUMN housing."notice_complex"."located_at" IS '위치·주변 시설을 마지막으로 구한 시각. DB의 clock_timestamp()로 채운다.';

-- ai_worker가 쓰고 다시 구할 때 덮어쓴다. backend는 읽기만 한다. ai_api는 쓰지 않는다
GRANT SELECT ON housing."notice_complex" TO backend;
GRANT SELECT, INSERT, UPDATE ON housing."notice_complex" TO ai_worker;
