-- 신청의 진행 상태와 종료 목록 소속을 구분한다.
ALTER TABLE housing.housing_application_record
    ADD COLUMN is_completed boolean NOT NULL DEFAULT false;

ALTER TABLE housing.housing_application_record
    DROP CONSTRAINT ck_housing_application_record__closed_reason,
    DROP CONSTRAINT ck_housing_application_record__current_status_values;

-- 이전 진행 단계는 저장되어 있지 않으므로 추정하지 않는다.
UPDATE housing.housing_application_record
SET current_status = 'UNKNOWN', is_completed = true
WHERE current_status = 'CLOSED';

-- 폐지된 상태는 기존 사실을 보존하면서 알 수 없는 진행 상태로 이관한다.
ALTER TABLE housing.housing_application_record ADD COLUMN legacy_status varchar(64);
UPDATE housing.housing_application_record
SET legacy_status = current_status, current_status = 'UNKNOWN'
WHERE current_status = 'AWAITING_OCCUPANCY';

ALTER TABLE housing.housing_application_record
    ADD CONSTRAINT ck_housing_application_record__current_status_values
        CHECK (current_status IN ('SUBMITTED', 'DOCUMENT_TARGET', 'SELECTED', 'RESERVE',
            'HOUSING_SELECTED', 'CONTRACTED', 'UNKNOWN')),
    ADD CONSTRAINT ck_housing_application_record__completion_reason
        CHECK (termination_reason IS NULL OR
            (is_completed AND termination_reason IN ('NOT_SELECTED', 'WITHDRAWN', 'OTHER')));

COMMENT ON COLUMN housing.housing_application_record.is_completed IS
    '신청 기록의 종료 목록 소속 여부. 계약 완료 등 실제 신청 상태와 별개이다.';
COMMENT ON COLUMN housing.housing_application_record.legacy_status IS
    '이관 시 폐지된 진행 상태 원본. 새 신청 상태로 사용하지 않는다.';
COMMENT ON COLUMN housing.housing_application_record.termination_reason IS
    '미선정·취소 또는 포기 등 종료 사유. 계약 완료 기록은 사유 없이 종료 목록에 보관할 수 있다.';
