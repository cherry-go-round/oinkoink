SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE housing.notice_bookmark (
    member_id bigint NOT NULL REFERENCES housing.member (member_id) ON DELETE CASCADE,
    notice_id bigint NOT NULL REFERENCES housing.notice (notice_id),
    created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT pk_notice_bookmark PRIMARY KEY (member_id, notice_id)
);

CREATE INDEX ix_notice_bookmark__member_created ON housing.notice_bookmark
    (member_id, created_at DESC, notice_id DESC);

COMMENT ON TABLE housing.notice_bookmark IS '회원이 나중에 다시 볼 공고를 북마크한 기록';
GRANT SELECT, INSERT, DELETE ON housing.notice_bookmark TO backend;
