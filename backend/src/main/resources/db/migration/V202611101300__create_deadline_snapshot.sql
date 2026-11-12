SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE housing.deadline_notification_run (
    run_date date PRIMARY KEY
);

CREATE TABLE housing.deadline_notification_target (
    run_date date NOT NULL REFERENCES housing.deadline_notification_run(run_date) ON DELETE CASCADE,
    member_id bigint NOT NULL REFERENCES housing.member(member_id) ON DELETE CASCADE,
    application_id bigint NOT NULL REFERENCES housing.housing_application_record(housing_application_record_id)
        ON DELETE CASCADE,
    notification_type varchar(40) NOT NULL,
    deduplication_key varchar(512) NOT NULL,
    PRIMARY KEY (run_date, member_id, deduplication_key, notification_type)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON housing.deadline_notification_run TO backend;
GRANT SELECT, INSERT, UPDATE, DELETE ON housing.deadline_notification_target TO backend;
