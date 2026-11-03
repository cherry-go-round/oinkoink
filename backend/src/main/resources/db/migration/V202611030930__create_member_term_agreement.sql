-- 회원 약관 동의 내역 (S15P31A303-167) · PostgreSQL 18.x
-- 가입 때 받은 약관 항목별 동의 여부·약관 버전·결정 시각을 한 행에 둔다(결정 21). 11-1 "처리방침·동의 내역"에서 다시 보여 준다.
-- 민감정보 동의는 housing.member의 sensitive_consent_version·sensitive_consented_at에도 같은 값으로 남는다.
-- V202610301100__create_db_roles.sql 표의 "회원 테이블"에 더하는 backend 전용 테이블이다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 바꿀 것은 새 파일로 추가한다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

CREATE TABLE housing."member_term_agreement" (
    "member_term_agreement_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_member_term_agreement__id NOT NULL,
    "member_id" bigint CONSTRAINT nn_member_term_agreement__member_id NOT NULL,
    "term_code" varchar(32) CONSTRAINT nn_member_term_agreement__term_code NOT NULL,
    "term_version" varchar(64) CONSTRAINT nn_member_term_agreement__term_version NOT NULL,
    "agreed" boolean CONSTRAINT nn_member_term_agreement__agreed NOT NULL,
    "decided_at" timestamptz(6) CONSTRAINT nn_member_term_agreement__decided_at NOT NULL,
    "created_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_member_term_agreement__created_at NOT NULL,
    CONSTRAINT pk_member_term_agreement PRIMARY KEY ("member_term_agreement_id"),
    CONSTRAINT fk_member_term_agreement__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE,
    CONSTRAINT uq_member_term_agreement__member_term_version UNIQUE ("member_id", "term_code", "term_version"),
    CONSTRAINT ck_member_term_agreement__term_code_values CHECK ("term_code" IN ('SERVICE','PRIVACY','SENSITIVE')),
    CONSTRAINT ck_member_term_agreement__term_version_nonblank CHECK (btrim("term_version") <> '')
);

COMMENT ON TABLE housing."member_term_agreement" IS '회원 약관 동의 내역 — 회원이 약관 항목의 특정 버전에 동의했는지와 그 시각을 한 행에 저장한다. 약관 본문은 저장하지 않는다. 회원이 삭제되면 함께 삭제한다.';

COMMENT ON CONSTRAINT pk_member_term_agreement ON housing."member_term_agreement" IS '동의 내역 저장 행을 내부 BIGINT member_term_agreement_id로 유일하게 식별한다.';

COMMENT ON CONSTRAINT fk_member_term_agreement__member ON housing."member_term_agreement" IS '동의한 회원. 회원이 삭제되면(개인정보 삭제, -248) 해당 회원의 동의 내역도 함께 삭제한다.';

COMMENT ON CONSTRAINT uq_member_term_agreement__member_term_version ON housing."member_term_agreement" IS '한 회원이 같은 약관 항목의 같은 버전에 대해 결정을 두 번 저장하지 못하게 한다. 약관 버전이 바뀌면 새 행으로 남긴다.';

COMMENT ON CONSTRAINT ck_member_term_agreement__term_code_values ON housing."member_term_agreement" IS '서버가 정의한 약관 항목 코드만 저장한다. 항목을 더할 때는 새 마이그레이션으로 이 제약을 바꾼다.';

COMMENT ON CONSTRAINT ck_member_term_agreement__term_version_nonblank ON housing."member_term_agreement" IS '약관 버전에 빈 문자열·공백만 저장하는 것을 막는다.';

COMMENT ON COLUMN housing."member_term_agreement"."member_term_agreement_id" IS '동의 내역의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다.';

COMMENT ON COLUMN housing."member_term_agreement"."member_id" IS '동의한 회원의 내부 BIGINT 키. housing.member를 참조한다.';

COMMENT ON COLUMN housing."member_term_agreement"."term_code" IS '약관 항목 코드. SERVICE 서비스 이용약관, PRIVACY 개인정보 수집·이용, SENSITIVE 민감정보(소득·자산 등) 수집·이용.';

COMMENT ON COLUMN housing."member_term_agreement"."term_version" IS '회원에게 보여 준 약관의 버전(시행일 형식, 예: 2026-11-01). 클라이언트가 보낸 값이 아니라 서버가 정한 현재 버전을 저장한다.';

COMMENT ON COLUMN housing."member_term_agreement"."agreed" IS '해당 약관 버전에 동의했는지. 필수 약관은 동의해야 가입할 수 있어 가입 시 true로 저장된다.';

COMMENT ON COLUMN housing."member_term_agreement"."decided_at" IS '회원이 동의 여부를 결정한 실제 시각. 서버가 가입 요청을 처리한 시각이다.';

COMMENT ON COLUMN housing."member_term_agreement"."created_at" IS '서비스가 해당 행을 최초 저장한 시각. DB의 clock_timestamp()로 채운다.';

-- 동의 내역 테이블은 backend만 쓴다(회원 테이블과 같은 권한). AI 계정에는 주지 않는다
GRANT SELECT, INSERT, UPDATE, DELETE ON housing."member_term_agreement" TO backend;
