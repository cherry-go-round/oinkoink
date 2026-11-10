SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 설치 등록 해제와 무관하게 멱등 이력을 보존한다. 회원 삭제 시에는 함께 삭제한다.
CREATE TABLE housing.push_delivery (
    id uuid PRIMARY KEY,
    member_id bigint NOT NULL REFERENCES housing.member(member_id) ON DELETE CASCADE,
    installation_id uuid NOT NULL,
    deduplication_key varchar(512) NOT NULL,
    notification_type varchar(40) NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    application_id varchar(100),
    notice_id varchar(100),
    status varchar(32) NOT NULL,
    attempts integer NOT NULL DEFAULT 0,
    scheduled_at timestamptz NOT NULL,
    next_attempt_at timestamptz NOT NULL,
    claim_id uuid,
    claim_until timestamptz,
    ticket_id text,
    sent_token text,
    sent_registration_at timestamptz,
    last_error varchar(100),
    updated_at timestamptz NOT NULL,
    UNIQUE (member_id, deduplication_key, installation_id)
);
CREATE INDEX idx_push_delivery__due ON housing.push_delivery (next_attempt_at)
    WHERE status IN ('PENDING', 'RECEIPT');
CREATE INDEX idx_push_delivery__claim ON housing.push_delivery (claim_until)
    WHERE status IN ('SENDING', 'CHECKING');
GRANT SELECT, INSERT, UPDATE, DELETE ON housing.push_delivery TO backend;

CREATE TABLE housing.push_delivery_event (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_id uuid NOT NULL REFERENCES housing.push_delivery(id) ON DELETE CASCADE,
    phase varchar(20) NOT NULL,
    result varchar(32) NOT NULL,
    error_code varchar(100),
    occurred_at timestamptz NOT NULL
);
CREATE INDEX idx_push_delivery_event__delivery_id ON housing.push_delivery_event (delivery_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON housing.push_delivery_event TO backend;
