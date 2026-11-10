SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE housing.refresh_token ADD COLUMN session_id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE INDEX idx_refresh_token__session_id ON housing.refresh_token (session_id);

CREATE TABLE housing.push_device (
    installation_id uuid PRIMARY KEY,
    member_id bigint NOT NULL REFERENCES housing.member(member_id) ON DELETE CASCADE,
    session_id uuid NOT NULL,
    push_token varchar(512) NOT NULL UNIQUE,
    platform varchar(7) NOT NULL CHECK (platform IN ('ANDROID', 'IOS')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX idx_push_device__member_id ON housing.push_device (member_id);
CREATE INDEX idx_push_device__session_id ON housing.push_device (session_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON housing.push_device TO backend;
