-- 내 신청 구분 지정(A6, -358) 테스트 픽스처. assessment-fixture.sql 다음에 넣는다.
-- N-A355에 정정 버전 NV-A355-2(규칙 차수 0 공개)를 더하고 현재 버전으로 바꾼다. 정정 버전에는 청년 일반과
-- 새로 생긴 청년 우선만 있다. 대학생 우선(AT-M08-student-priority)은 이전 버전에만 남아 정정으로 없어진 신청 구분이다.

insert into housing.notice_version
    (notice_id, version_no, source_notice_id, notice_date_certainty, schema_version, source_notice_version_id,
     collect_status, post_status)
select notice_id, 2, 'TEST-A355', 'CONFIRMED', '1.5', 'NV-A355-2', 'COMPLETE', 'ACTIVE'
from housing.notice
where service_notice_id = 'N-A355';

insert into housing.notice_revision
    (notice_version_id, rule_revision, processing_status, extracted_at, supporting_objects_json)
select notice_version_id, 0, 'COMPLETE', timestamptz '2026-10-25 09:00:00+09', '{}'::jsonb
from housing.notice_version
where source_notice_version_id = 'NV-A355-2';

insert into housing.housing_application_category
    (notice_version_id, rule_revision, natural_key, source_label, applicant_type, supply_class, criteria_group,
     apply_unit, payload_json, source_apply_track_id)
select nv.notice_version_id, 0, v.natural_key, v.source_label, 'YOUTH', v.supply_class, 'DEFAULT', 'HOUSE',
       '{}'::jsonb, v.track_id
from housing.notice_version nv
cross join (values
    ('YOUTH|GENERAL|DEFAULT', '청년 일반공급', 'GENERAL', 'AT-M08-youth-general'),
    ('YOUTH|PRIORITY|DEFAULT', '청년 우선공급', 'PRIORITY', 'AT-M08-youth-priority')
) as v(natural_key, source_label, supply_class, track_id)
where nv.source_notice_version_id = 'NV-A355-2';

select housing.activate_notice_revision(notice_version_id, 0)
from housing.notice_version
where source_notice_version_id = 'NV-A355-2';

update housing.notice n
set current_notice_version_id = nv.notice_version_id
from housing.notice_version nv
where nv.source_notice_version_id = 'NV-A355-2' and n.notice_id = nv.notice_id;
