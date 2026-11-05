-- 공고 판정 조회·실행(A1·A2, -355) 테스트 픽스처. 테스트 트랜잭션 안에서 넣고 테스트가 끝나면 되돌린다.
-- 제주 청년매입 공고 N-A355 하나, 현재 버전 NV-A355-1, 규칙 차수 0(공개). 신청 구분 2개(청년 일반·대학생 우선),
-- 청년 일반에 공급 배정 2행(12호 + 11호). 판정을 연 공급 유형 매핑, 회원 민수(프로필은 profile-fixture.sql)와
-- 온보딩을 마치지 않은 회원 nobody. 추출 행은 공개한 차수에 넣을 수 없어(guard_extracted_row) 공개 전에 넣는다.

insert into housing.supply_type_mapping
    (supply_type_key, agency, legal_type, supply_type_name, display_type, supply_frame, judgment_enabled)
values ('TEST:a355-youth-purchase', 'LH', 'PURCHASE_RENTAL', '청년 매입임대', 'PURCHASE_RENTAL', 'GENERAL', true);

insert into housing.notice
    (agency, original_source_notice_id, title, source_url, supply_type_mapping_id, service_notice_id)
select 'LH', 'TEST-A355', '제주 청년 매입임대', 'https://example.test/notices/a355', supply_type_mapping_id, 'N-A355'
from housing.supply_type_mapping
where supply_type_key = 'TEST:a355-youth-purchase';

insert into housing.notice_version
    (notice_id, version_no, source_notice_id, notice_date_certainty, schema_version, source_notice_version_id,
     collect_status, post_status)
select notice_id, 1, 'TEST-A355', 'CONFIRMED', '1.5', 'NV-A355-1', 'COMPLETE', 'ACTIVE'
from housing.notice
where service_notice_id = 'N-A355';

update housing.notice n
set current_notice_version_id = nv.notice_version_id
from housing.notice_version nv
where nv.source_notice_version_id = 'NV-A355-1' and n.notice_id = nv.notice_id;

insert into housing.notice_revision
    (notice_version_id, rule_revision, processing_status, extracted_at, supporting_objects_json)
select notice_version_id, 0, 'COMPLETE', timestamptz '2026-10-20 09:00:00+09', '{}'::jsonb
from housing.notice_version
where source_notice_version_id = 'NV-A355-1';

insert into housing.housing_application_category
    (notice_version_id, rule_revision, natural_key, source_label, applicant_type, supply_class, criteria_group,
     apply_unit, payload_json, source_apply_track_id)
select notice_version_id, 0, 'YOUTH|GENERAL|DEFAULT', '청년 일반공급', 'YOUTH', 'GENERAL', 'DEFAULT', 'HOUSE',
       '{}'::jsonb, 'AT-M08-youth-general'
from housing.notice_version
where source_notice_version_id = 'NV-A355-1';

insert into housing.housing_application_category
    (notice_version_id, rule_revision, natural_key, source_label, applicant_type, supply_class, criteria_group,
     apply_unit, payload_json, source_apply_track_id)
select notice_version_id, 0, 'STUDENT|PRIORITY|DEFAULT', '대학생 우선공급', 'STUDENT', 'PRIORITY', 'DEFAULT', 'HOUSE',
       '{}'::jsonb, 'AT-M08-student-priority'
from housing.notice_version
where source_notice_version_id = 'NV-A355-1';

insert into housing.supply_allocation
    (notice_version_id, rule_revision, natural_key, apply_track_id, house_type, units, payload_json,
     source_supply_allocation_id)
select c.notice_version_id, 0, v.natural_key, c.apply_track_id, '26A', v.units, '{}'::jsonb, v.source_id
from housing.housing_application_category c
cross join (values ('SA-1', 'YOUTH|26A', 12), ('SA-2', 'YOUTH|36B', 11)) as v(source_id, natural_key, units)
where c.source_apply_track_id = 'AT-M08-youth-general';

select housing.activate_notice_revision(notice_version_id, 0)
from housing.notice_version
where source_notice_version_id = 'NV-A355-1';

insert into housing.member (kakao_subject, input_version, sensitive_consent_version, sensitive_consented_at)
values ('minsu', 7, 'test-v1', timestamptz '2026-10-20 09:00:00+09'),
       ('nobody', 1, 'test-v1', timestamptz '2026-10-20 09:00:00+09');
