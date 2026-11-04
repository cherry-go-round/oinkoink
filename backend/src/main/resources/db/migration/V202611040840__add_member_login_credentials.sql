-- 회원 아이디·비밀번호 로그인 컬럼과 제약 조건 (PostgreSQL 18.x)

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

ALTER TABLE housing."member"
    ADD COLUMN "login_id" varchar(64),
    ADD COLUMN "password_hash" varchar(100),
    ADD CONSTRAINT uq_member__login_id UNIQUE ("login_id"),
    ADD CONSTRAINT ck_member__login_id_nonblank CHECK (btrim("login_id") <> ''),
    ADD CONSTRAINT ck_member__login_credentials_pair CHECK (("login_id" IS NULL) = ("password_hash" IS NULL));

COMMENT ON COLUMN housing."member"."login_id" IS '아이디·비밀번호 로그인의 아이디. 시연용 테스트 계정만 갖고 카카오 회원은 NULL이다. 아이디로 가입하는 기능은 없다.';

COMMENT ON COLUMN housing."member"."password_hash" IS '아이디·비밀번호 로그인의 비밀번호 BCrypt 해시. 원문은 저장하지 않는다. login_id와 함께 있거나 함께 없다.';

COMMENT ON CONSTRAINT uq_member__login_id ON housing."member" IS '같은 아이디로 회원이 둘 생기지 않게 한다. NULL(카카오 회원)끼리는 중복으로 보지 않는다.';

COMMENT ON CONSTRAINT ck_member__login_id_nonblank ON housing."member" IS '아이디에 빈 문자열·공백만 저장하는 것을 막는다.';

COMMENT ON CONSTRAINT ck_member__login_credentials_pair ON housing."member" IS '아이디와 비밀번호 해시가 함께 있거나 함께 없게 한다. 한쪽만 있으면 로그인할 수 없는 계정이 된다.';
