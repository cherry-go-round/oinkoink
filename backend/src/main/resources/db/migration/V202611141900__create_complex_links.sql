-- 모집단위·배정·임대조건을 공고 단지·공급 주택형에 잇는 연결 표 (S15P31A303-784) · PostgreSQL 18.x
-- 추출 모집단위 이름(「고덕 A-10」)과 기관 단지 이름(「평택고덕AB-10(공임리츠) Ab-10」), 추출 주택형(084.9700A·26)과
-- 기관 공급 주택형(84.9700A·26(고령자))은 표기가 달라 지금은 BE·FE가 화면마다 이름으로 맞춘다. ai_worker가 적재할 때
-- 규칙으로 한 번 맞춰 여기 저장하고, backend는 읽기만 한다(화면이 이 표를 읽게 바꾸는 일은 -785).
-- 추출 표(recruitment_unit·supply_allocation·rental_terms)는 고치지 않고 따로 둔다. 차수마다 행 id가 달라 이미
-- 공개한 차수에도 INSERT로 붙일 수 있다. 못 맞춘 행은 연결 행이 없다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 바꿀 것은 새 파일로 추가한다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

ALTER TABLE housing."notice_complex_house_type"
    ADD COLUMN "house_type_key" varchar(64);

COMMENT ON COLUMN housing."notice_complex_house_type"."house_type_key" IS '같은 주택형을 묶는 정규화 키(ai_worker가 원값과 전용면적으로 만든다. 예: 26(고령자)·26(청년) → 26, 84.9700A → 84.97A). 신청 계층별로 나뉜 공급 행이 같은 키를 갖는다. 아직 계산하지 않았으면 NULL.';

CREATE TABLE housing."recruitment_unit_complex_link" (
    "recruit_unit_id" bigint CONSTRAINT nn_recruitment_unit_complex_link__recruit_unit_id NOT NULL,
    "notice_complex_id" bigint CONSTRAINT nn_recruitment_unit_complex_link__notice_complex_id NOT NULL,
    "match_method" varchar(32) CONSTRAINT nn_recruitment_unit_complex_link__match_method NOT NULL,
    "complex_name" text CONSTRAINT nn_recruitment_unit_complex_link__complex_name NOT NULL,
    "linked_at" timestamptz(6) DEFAULT clock_timestamp()
        CONSTRAINT nn_recruitment_unit_complex_link__linked_at NOT NULL,
    CONSTRAINT pk_recruitment_unit_complex_link PRIMARY KEY ("recruit_unit_id"),
    CONSTRAINT fk_recruitment_unit_complex_link__recruitment_unit FOREIGN KEY ("recruit_unit_id")
        REFERENCES housing."recruitment_unit" ("recruit_unit_id"),
    CONSTRAINT fk_recruitment_unit_complex_link__notice_complex FOREIGN KEY ("notice_complex_id")
        REFERENCES housing."notice_complex" ("notice_complex_id"),
    CONSTRAINT ck_recruitment_unit_complex_link__match_method_values CHECK (
        "match_method" IN ('FULL_NAME','NAME_CORE','ONLY_COMPLEX','BLOCK_CODE'))
);

COMMENT ON TABLE housing."recruitment_unit_complex_link" IS '추출 모집단위 → 같은 공고 버전의 기관 단지(notice_complex). ai_worker가 적재할 때 이름 규칙으로 맞춘다. 맞출 단지가 없거나 여럿이면 행이 없다.';

COMMENT ON CONSTRAINT pk_recruitment_unit_complex_link ON housing."recruitment_unit_complex_link" IS '모집단위 하나는 단지 하나에 잇는다. 다시 맞출 때 이 키로 덮어쓴다.';

COMMENT ON CONSTRAINT fk_recruitment_unit_complex_link__recruitment_unit ON housing."recruitment_unit_complex_link" IS '잇는 추출 모집단위(차수마다 다른 행).';

COMMENT ON CONSTRAINT fk_recruitment_unit_complex_link__notice_complex ON housing."recruitment_unit_complex_link" IS '이어진 기관 단지.';

COMMENT ON CONSTRAINT ck_recruitment_unit_complex_link__match_method_values ON housing."recruitment_unit_complex_link" IS '맞춘 규칙 값 목록.';

COMMENT ON COLUMN housing."recruitment_unit_complex_link"."recruit_unit_id" IS '추출 모집단위의 내부 키. housing.recruitment_unit을 참조한다.';

COMMENT ON COLUMN housing."recruitment_unit_complex_link"."notice_complex_id" IS '이어진 기관 단지의 내부 키. housing.notice_complex를 참조한다.';

COMMENT ON COLUMN housing."recruitment_unit_complex_link"."match_method" IS '맞춘 규칙. FULL_NAME 상품 표기를 뺀 전체 이름이 같음, NAME_CORE 지명이 서로 포함됨, ONLY_COMPLEX 공고의 단지가 하나뿐, BLOCK_CODE 블록 코드가 같음.';

COMMENT ON COLUMN housing."recruitment_unit_complex_link"."complex_name" IS '맞출 때의 기관 단지 이름. 기관이 단지 순서를 바꿔 같은 단지 행에 다른 단지가 오면 이 값과 달라진다(-786 점검).';

COMMENT ON COLUMN housing."recruitment_unit_complex_link"."linked_at" IS '마지막으로 맞춘 시각. DB의 clock_timestamp()로 채운다.';

CREATE TABLE housing."house_type_complex_link" (
    "house_type_complex_link_id" bigint GENERATED ALWAYS AS IDENTITY
        CONSTRAINT nn_house_type_complex_link__id NOT NULL,
    "supply_allocation_id" bigint,
    "rent_condition_id" bigint,
    "notice_complex_id" bigint CONSTRAINT nn_house_type_complex_link__notice_complex_id NOT NULL,
    "house_type_key" varchar(64) CONSTRAINT nn_house_type_complex_link__house_type_key NOT NULL,
    "match_method" varchar(32) CONSTRAINT nn_house_type_complex_link__match_method NOT NULL,
    "linked_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_house_type_complex_link__linked_at NOT NULL,
    CONSTRAINT pk_house_type_complex_link PRIMARY KEY ("house_type_complex_link_id"),
    CONSTRAINT fk_house_type_complex_link__supply_allocation FOREIGN KEY ("supply_allocation_id")
        REFERENCES housing."supply_allocation" ("supply_allocation_id"),
    CONSTRAINT fk_house_type_complex_link__rental_terms FOREIGN KEY ("rent_condition_id")
        REFERENCES housing."rental_terms" ("rent_condition_id"),
    CONSTRAINT fk_house_type_complex_link__notice_complex FOREIGN KEY ("notice_complex_id")
        REFERENCES housing."notice_complex" ("notice_complex_id"),
    CONSTRAINT uq_house_type_complex_link__source_complex UNIQUE NULLS NOT DISTINCT (
        "supply_allocation_id", "rent_condition_id", "notice_complex_id"),
    CONSTRAINT ck_house_type_complex_link__one_source CHECK (
        num_nonnulls("supply_allocation_id", "rent_condition_id") = 1),
    CONSTRAINT ck_house_type_complex_link__house_type_key_not_blank CHECK (btrim("house_type_key") <> ''),
    CONSTRAINT ck_house_type_complex_link__match_method_values CHECK (
        "match_method" IN ('SAME_TEXT','SAME_KEY','SAME_AREA','ONLY_NUMBER'))
);

COMMENT ON TABLE housing."house_type_complex_link" IS '추출 배정(supply_allocation)·임대조건(rental_terms) 행의 주택형 → 기관 단지의 공급 주택형(notice_complex_house_type.house_type_key). ai_worker가 적재할 때 주택형 규칙으로 맞춘다. 모집단위 없이 공고 전체에 붙은 임대조건은 그 주택형이 있는 단지마다 행이 하나씩이다.';

COMMENT ON CONSTRAINT pk_house_type_complex_link ON housing."house_type_complex_link" IS '연결 행을 내부 BIGINT house_type_complex_link_id로 식별한다.';

COMMENT ON CONSTRAINT fk_house_type_complex_link__supply_allocation ON housing."house_type_complex_link" IS '잇는 추출 배정 행.';

COMMENT ON CONSTRAINT fk_house_type_complex_link__rental_terms ON housing."house_type_complex_link" IS '잇는 추출 임대조건 행.';

COMMENT ON CONSTRAINT fk_house_type_complex_link__notice_complex ON housing."house_type_complex_link" IS '주택형이 있는 기관 단지.';

COMMENT ON CONSTRAINT uq_house_type_complex_link__source_complex ON housing."house_type_complex_link" IS '원래 행·단지마다 연결은 하나다. 다시 맞출 때 이 키로 덮어쓴다.';

COMMENT ON CONSTRAINT ck_house_type_complex_link__one_source ON housing."house_type_complex_link" IS '배정·임대조건 중 하나만 가리킨다.';

COMMENT ON CONSTRAINT ck_house_type_complex_link__house_type_key_not_blank ON housing."house_type_complex_link" IS '주택형 키는 빈 값이 아니다.';

COMMENT ON CONSTRAINT ck_house_type_complex_link__match_method_values ON housing."house_type_complex_link" IS '맞춘 규칙 값 목록.';

COMMENT ON COLUMN housing."house_type_complex_link"."house_type_complex_link_id" IS '연결 행의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."house_type_complex_link"."supply_allocation_id" IS '잇는 추출 배정 행의 내부 키. 임대조건 행이면 NULL.';

COMMENT ON COLUMN housing."house_type_complex_link"."rent_condition_id" IS '잇는 추출 임대조건 행의 내부 키. 배정 행이면 NULL.';

COMMENT ON COLUMN housing."house_type_complex_link"."notice_complex_id" IS '주택형이 있는 기관 단지의 내부 키. housing.notice_complex를 참조한다.';

COMMENT ON COLUMN housing."house_type_complex_link"."house_type_key" IS '이어진 공급 주택형의 키(notice_complex_house_type.house_type_key). 추출 주택형이 26A/26B처럼 여럿이면 쉼표로 잇는다.';

COMMENT ON COLUMN housing."house_type_complex_link"."match_method" IS '맞춘 규칙. SAME_TEXT 괄호·「형」·공백을 뺀 원값이 같음, SAME_KEY 주택형 키가 같음, SAME_AREA 전용면적(소수 2자리)과 글자가 같음, ONLY_NUMBER 같은 정수의 주택형이 단지에 하나뿐.';

COMMENT ON COLUMN housing."house_type_complex_link"."linked_at" IS '마지막으로 맞춘 시각. DB의 clock_timestamp()로 채운다.';

-- ai_worker가 쓰고 다시 맞출 때 덮어쓴다. backend는 읽기만 한다. ai_api는 쓰지 않는다
GRANT SELECT ON housing."recruitment_unit_complex_link", housing."house_type_complex_link" TO backend;
GRANT SELECT, INSERT, UPDATE ON housing."recruitment_unit_complex_link", housing."house_type_complex_link" TO ai_worker;
