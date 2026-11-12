SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE housing.notification_preference (
    member_id bigint PRIMARY KEY REFERENCES housing.member(member_id) ON DELETE CASCADE,
    application_schedule boolean NOT NULL,
    document_deadline boolean NOT NULL,
    notice_change boolean NOT NULL
);
GRANT SELECT, INSERT, UPDATE, DELETE ON housing.notification_preference TO backend;
