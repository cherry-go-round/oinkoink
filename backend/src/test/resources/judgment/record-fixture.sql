-- 판정 기록 테스트(-236) 픽스처. 테스트 트랜잭션 안에서 넣고 테스트가 끝나면 되돌린다.
-- 제주 청년매입(-183 예시 01) 공고 하나에 버전 v1(NV-M08-1)·정정 v2(NV-M08-2), 각 버전의 공개된 규칙 차수 0,
-- 판정을 연 공급 유형 매핑, 회원 민수(kakao_subject 'minsu', 입력 버전 7)와 온보딩을 마치지 않은 회원 nobody.
-- 민수의 프로필은 profile-fixture.sql이 넣는다.

insert into housing.supply_type_mapping
    (supply_type_key, agency, legal_type, supply_type_name, display_type, supply_frame, judgment_enabled)
values ('TEST:youth-purchase', 'LH', 'PURCHASE_RENTAL', '청년 매입임대', 'PURCHASE_RENTAL', 'GENERAL', true);

insert into housing.notice
    (agency, original_source_notice_id, title, source_url, supply_type_mapping_id, service_notice_id)
select 'LH', 'TEST-M08', '제주 청년 매입임대', 'https://example.test/notices/m08', supply_type_mapping_id, 'N-M08'
from housing.supply_type_mapping
where supply_type_key = 'TEST:youth-purchase';

insert into housing.notice_version
    (notice_id, version_no, source_notice_id, notice_date_certainty, schema_version, source_notice_version_id,
     collect_status, post_status)
select notice_id, 1, 'TEST-M08', 'CONFIRMED', '1.5', 'NV-M08-1', 'COMPLETE', 'SUPERSEDED'
from housing.notice
where service_notice_id = 'N-M08';

insert into housing.notice_version
    (notice_id, version_no, previous_version_id, source_notice_id, notice_date_certainty, schema_version,
     source_notice_version_id, collect_status, post_status)
select notice_id, 2, notice_version_id, 'TEST-M08', 'CONFIRMED', '1.5', 'NV-M08-2', 'COMPLETE', 'ACTIVE'
from housing.notice_version
where source_notice_version_id = 'NV-M08-1';

insert into housing.notice_revision
    (notice_version_id, rule_revision, processing_status, extracted_at, supporting_objects_json)
select notice_version_id, 0, 'COMPLETE', timestamptz '2026-10-20 09:00:00+09', '{}'::jsonb
from housing.notice_version
where source_notice_version_id in ('NV-M08-1', 'NV-M08-2');

select housing.activate_notice_revision(notice_version_id, 0)
from housing.notice_version
where source_notice_version_id in ('NV-M08-1', 'NV-M08-2');

insert into housing.member (kakao_subject, input_version, sensitive_consent_version, sensitive_consented_at)
values ('minsu', 7, 'test-v1', timestamptz '2026-10-20 09:00:00+09'),
       ('nobody', 1, 'test-v1', timestamptz '2026-10-20 09:00:00+09');
