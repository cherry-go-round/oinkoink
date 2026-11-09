-- 공고별 주택 찜·저장한 주택 (S15P31A303-533, ADR 0021) · PostgreSQL 18.x
-- 회원이 공고 안에서 마음에 드는 주택(모집단위 × 주택형)을 찜한 행이다. 찜 중 이 공고에 신청하려고 고른 하나는
-- saved_at이 있다(화면 「저장됨」, 기능 FUT-15 담아둠). 실제 신청 기록(housing_application_record)이 아니다.
-- 주택은 모집단위 행 id가 아니라 natural_key와 주택형 원문으로 가리킨다. 재추출·정정으로 모집단위 행이 새로 생겨도
-- 같은 단지를 다시 찾기 위해서다. 그래서 모집단위 FK가 없다.
-- backend만 쓴다(찜 API -534, 저장 API -535). develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md).

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

CREATE TABLE housing."notice_house_like" (
    "notice_house_like_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_notice_house_like__id NOT NULL,
    "member_id" bigint CONSTRAINT nn_notice_house_like__member_id NOT NULL,
    "notice_id" bigint CONSTRAINT nn_notice_house_like__notice_id NOT NULL,
    "recruit_unit_natural_key" text CONSTRAINT nn_notice_house_like__recruit_unit_natural_key NOT NULL,
    "house_type" varchar(64) CONSTRAINT nn_notice_house_like__house_type NOT NULL,
    "created_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_notice_house_like__created_at NOT NULL,
    "saved_at" timestamptz(6),
    CONSTRAINT pk_notice_house_like PRIMARY KEY ("notice_house_like_id"),
    CONSTRAINT fk_notice_house_like__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE,
    CONSTRAINT fk_notice_house_like__notice FOREIGN KEY ("notice_id")
        REFERENCES housing."notice" ("notice_id"),
    CONSTRAINT uq_notice_house_like__member_house
        UNIQUE ("member_id", "notice_id", "recruit_unit_natural_key", "house_type"),
    CONSTRAINT ck_notice_house_like__recruit_unit_natural_key_nonblank CHECK (btrim("recruit_unit_natural_key") <> ''),
    CONSTRAINT ck_notice_house_like__house_type_nonblank CHECK (btrim("house_type") <> '')
);

CREATE UNIQUE INDEX uq_notice_house_like__saved_per_notice ON housing."notice_house_like" ("member_id", "notice_id")
    WHERE "saved_at" IS NOT NULL;

COMMENT ON TABLE housing."notice_house_like" IS '공고별 주택 찜 — 회원이 공고 안에서 마음에 드는 주택(모집단위 × 주택형)을 표시한 행. 신청 구분과 무관하게 주택만 기억한다. saved_at이 있는 행은 찜 중 이 공고에 신청하려고 고른 저장한 주택이며 공고마다 하나다. 실제 신청 기록이 아니며 신청 기록으로 넘어가도 이 행을 바꾸지 않는다.';

COMMENT ON CONSTRAINT pk_notice_house_like ON housing."notice_house_like" IS '찜 행을 내부 BIGINT notice_house_like_id로 식별한다.';

COMMENT ON CONSTRAINT fk_notice_house_like__member ON housing."notice_house_like" IS '찜을 한 회원. 회원을 지우면 찜도 함께 지운다.';

COMMENT ON CONSTRAINT fk_notice_house_like__notice ON housing."notice_house_like" IS '찜한 주택이 속한 공고. 최초·정정 버전을 묶는 공고 id라 정정공고가 나와도 바뀌지 않는다.';

COMMENT ON CONSTRAINT uq_notice_house_like__member_house ON housing."notice_house_like" IS '한 회원은 한 공고의 같은 주택(모집단위 natural_key × 주택형)을 한 번만 찜한다. 회원·공고별 찜 목록 조회에도 앞 두 칸을 쓴다.';

COMMENT ON CONSTRAINT ck_notice_house_like__recruit_unit_natural_key_nonblank ON housing."notice_house_like" IS '모집단위 natural_key에 빈 문자열·공백만 저장하는 것을 막는다.';

COMMENT ON CONSTRAINT ck_notice_house_like__house_type_nonblank ON housing."notice_house_like" IS '주택형에 빈 문자열·공백만 저장하는 것을 막는다.';

COMMENT ON INDEX housing.uq_notice_house_like__saved_per_notice IS '한 회원의 한 공고에서 saved_at이 있는 찜(저장한 주택)은 하나다. 저장을 옮길 때는 같은 트랜잭션에서 이전 행의 saved_at을 먼저 비운다.';

COMMENT ON COLUMN housing."notice_house_like"."notice_house_like_id" IS '찜 행의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."notice_house_like"."member_id" IS '찜을 한 회원의 내부 키. housing.member를 참조한다.';

COMMENT ON COLUMN housing."notice_house_like"."notice_id" IS '찜한 주택이 속한 공고의 내부 키. housing.notice를 참조한다. 공고 버전·규칙 차수는 저장하지 않고 읽을 때 현재 버전·차수로 주택을 찾는다.';

COMMENT ON COLUMN housing."notice_house_like"."recruit_unit_natural_key" IS '찜한 단지의 모집단위 natural_key 값(추출 규칙상 「이름|시·군·구」). 재추출·정정 뒤에도 같은 단지를 찾는 키다. 현재 버전·차수에 같은 키가 없으면 그 찜은 화면에서 숨기고 지우지 않는다.';

COMMENT ON COLUMN housing."notice_house_like"."house_type" IS '찜한 주택형의 원문 값. supply_allocation.house_type과 같은 값이다(예: 36A).';

COMMENT ON COLUMN housing."notice_house_like"."created_at" IS '찜한 시각. DB의 clock_timestamp()로 채운다.';

COMMENT ON COLUMN housing."notice_house_like"."saved_at" IS '이 찜을 공고의 저장한 주택으로 고른 시각. NULL이면 찜만 한 주택이다. 저장을 취소하면 NULL로 되돌린다.';

-- 회원 데이터다. backend만 쓰고 AI 계정은 쓰지 않는다
GRANT SELECT, INSERT, UPDATE, DELETE ON housing."notice_house_like" TO backend;
