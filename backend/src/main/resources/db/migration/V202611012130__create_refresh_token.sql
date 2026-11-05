-- Refresh 토큰 저장소 (S15P31A303-166) · PostgreSQL 18.x
-- 자동 로그인 유지·다기기 동시 로그인을 위해 기기마다 별도 Refresh 토큰을 한 행에 둔다(결정 44).
-- 토큰 원문은 저장하지 않고 SHA-256 해시만 저장한다. 로그아웃은 해당 행을 폐기(revoked_at)하고, 재발급은 회전한다.
-- V202610301100__create_db_roles.sql 표의 "회원 테이블"에 더하는 backend 전용 테이블이다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 바꿀 것은 새 파일로 추가한다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

CREATE TABLE housing."refresh_token" (
    "refresh_token_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_refresh_token__id NOT NULL,
    "member_id" bigint CONSTRAINT nn_refresh_token__member_id NOT NULL,
    "token_hash" varchar(64) CONSTRAINT nn_refresh_token__token_hash NOT NULL,
    "device_id" varchar(128),
    "expires_at" timestamptz(6) CONSTRAINT nn_refresh_token__expires_at NOT NULL,
    "revoked_at" timestamptz(6),
    "created_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_refresh_token__created_at NOT NULL,
    CONSTRAINT pk_refresh_token PRIMARY KEY ("refresh_token_id"),
    CONSTRAINT fk_refresh_token__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE,
    CONSTRAINT uq_refresh_token__token_hash UNIQUE ("token_hash"),
    CONSTRAINT ck_refresh_token__token_hash_nonblank CHECK (btrim("token_hash") <> ''),
    CONSTRAINT ck_refresh_token__expires_after_created CHECK ("expires_at" > "created_at")
);

CREATE INDEX idx_refresh_token__member_id ON housing."refresh_token" ("member_id");

COMMENT ON TABLE housing."refresh_token" IS 'Refresh 토큰 — 회원의 기기별 자동 로그인 토큰을 한 행에 저장한다. 토큰 원문이 아닌 SHA-256 해시만 보관하며, 로그아웃은 revoked_at로 폐기하고 재발급은 새 행으로 회전한다. 같은 회원이 여러 기기에서 각자의 행을 가진다.';

COMMENT ON CONSTRAINT pk_refresh_token ON housing."refresh_token" IS 'Refresh 토큰 저장 행을 내부 BIGINT refresh_token_id로 유일하게 식별한다. 토큰 값 자체로 식별하지 않는다.';

COMMENT ON CONSTRAINT fk_refresh_token__member ON housing."refresh_token" IS '토큰의 소유 회원. 회원이 삭제되면(개인정보 삭제, -248) 해당 회원의 토큰도 함께 삭제한다.';

COMMENT ON CONSTRAINT uq_refresh_token__token_hash ON housing."refresh_token" IS '토큰 해시의 중복을 방지한다. 재발급 시 발급하는 새 토큰의 해시는 전체 범위에서 유일하다.';

COMMENT ON CONSTRAINT ck_refresh_token__token_hash_nonblank ON housing."refresh_token" IS '토큰 해시에 빈 문자열·공백만 저장하는 것을 막는다.';

COMMENT ON CONSTRAINT ck_refresh_token__expires_after_created ON housing."refresh_token" IS '만료 시각은 생성 시각보다 뒤여야 한다. 이미 만료된 토큰을 발급하지 않는다.';

COMMENT ON COLUMN housing."refresh_token"."refresh_token_id" IS 'Refresh 토큰의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다.';

COMMENT ON COLUMN housing."refresh_token"."member_id" IS '토큰을 소유한 회원의 내부 BIGINT 키. housing.member를 참조한다.';

COMMENT ON COLUMN housing."refresh_token"."token_hash" IS '발급한 Refresh 토큰 원문의 SHA-256 16진 해시(64자). 원문은 발급 응답으로만 클라이언트에 주고 저장하지 않는다. 조회는 제시된 토큰을 같은 방식으로 해시해 비교한다.';

COMMENT ON COLUMN housing."refresh_token"."device_id" IS '토큰을 발급한 기기 식별값(선택). 관찰·구분 용도이며 토큰의 유효성 판단 기준이 아니다. NULL은 기기 정보를 받지 못한 발급이다.';

COMMENT ON COLUMN housing."refresh_token"."expires_at" IS '토큰 만료 시각. 이 시각 이후에는 재발급에 사용할 수 없다.';

COMMENT ON COLUMN housing."refresh_token"."revoked_at" IS '토큰을 폐기한 시각. NULL은 유효(미폐기). 로그아웃·재발급 회전 시 이전 토큰을 폐기한다. 폐기된 토큰으로는 재발급할 수 없다.';

COMMENT ON COLUMN housing."refresh_token"."created_at" IS '토큰을 발급해 저장한 시각. DB의 clock_timestamp()로 채운다.';

-- Refresh 토큰 테이블은 backend만 쓴다(회원 테이블과 같은 권한). AI 계정에는 주지 않는다
GRANT SELECT, INSERT, UPDATE, DELETE ON housing."refresh_token" TO backend;
