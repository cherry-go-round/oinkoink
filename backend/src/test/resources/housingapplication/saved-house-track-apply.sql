-- 저장한 주택 목록(F6, -536) 신청 구분별 접수 일정 픽스처. /notice/sample-notices.sql 다음에 넣는다.
-- N-SH428(공고 버전 900002)에 규칙 차수 1을 만들어 공개한다. 신청 구분·모집단위·공급 배정·임대조건은 차수 0을 복사하고
-- (내부 id +70000, 추출 id·이름표 그대로라 주택이 이어진다), 일정은 공통 접수(APPLY, 신청 구분 없음) 두 줄을 빼고
-- 신청 구분별 접수 두 줄을 넣는다: 신혼부부 일반 9/15~9/16, 고령자 일반 9/12~9/13. F6은 가장 이른 9/13 마감을 보여야 한다.

insert into housing.notice_revision overriding system value
select (jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
    || '{"notice_revision_id": 970001, "rule_revision": 1, "published_at": null}'::jsonb)).*
from housing.notice_revision r where r.notice_version_id = 900002 and r.rule_revision = 0;

insert into housing.housing_application_category overriding system value
select (jsonb_populate_record(null::housing.housing_application_category, to_jsonb(c)
    || jsonb_build_object('apply_track_id', c.apply_track_id + 70000, 'rule_revision', 1))).*
from housing.housing_application_category c where c.notice_version_id = 900002 and c.rule_revision = 0;

insert into housing.recruitment_unit overriding system value
select (jsonb_populate_record(null::housing.recruitment_unit, to_jsonb(u)
    || jsonb_build_object('recruit_unit_id', u.recruit_unit_id + 70000, 'rule_revision', 1))).*
from housing.recruitment_unit u where u.notice_version_id = 900002 and u.rule_revision = 0;

insert into housing.supply_allocation overriding system value
select (jsonb_populate_record(null::housing.supply_allocation, to_jsonb(a)
    || jsonb_build_object(
        'supply_allocation_id', a.supply_allocation_id + 70000,
        'rule_revision', 1,
        'apply_track_id', a.apply_track_id + 70000,
        'recruit_unit_id', a.recruit_unit_id + 70000))).*
from housing.supply_allocation a where a.notice_version_id = 900002 and a.rule_revision = 0;

insert into housing.rental_terms overriding system value
select (jsonb_populate_record(null::housing.rental_terms, to_jsonb(t)
    || jsonb_build_object(
        'rent_condition_id', t.rent_condition_id + 70000,
        'rule_revision', 1,
        'recruit_unit_id', t.recruit_unit_id + 70000,
        'apply_track_id', t.apply_track_id + 70000))).*
from housing.rental_terms t where t.notice_version_id = 900002 and t.rule_revision = 0;

insert into housing.notice_schedule overriding system value
select (jsonb_populate_record(null::housing.notice_schedule, to_jsonb(s)
    || jsonb_build_object('schedule_item_id', s.schedule_item_id + 70000, 'rule_revision', 1))).*
from housing.notice_schedule s
where s.notice_version_id = 900002 and s.rule_revision = 0 and s.event <> 'APPLY';

-- 신혼부부 일반(900006) · 고령자 일반(900008)의 차수 1 신청 구분
insert into housing.notice_schedule
    (notice_version_id, rule_revision, schedule_item_id, natural_key, apply_track_id, event, date_status, date_value,
     time_value, end_date_value, end_time_value, payload_json, source_schedule_item_id)
overriding system value
values
    (900002, 1, 970101, 'APPLY|NEWLYWED|GENERAL|DEFAULT', 970006, 'APPLY', 'FIXED', '2026-09-15', '10:00:00',
     '2026-09-16', '17:00:00', '{"source_label": "신혼부부 일반공급 청약", "source_order": 2, "applies_if_key": "ALL"}',
     'SI-SH428-apply-newlywed'),
    (900002, 1, 970102, 'APPLY|ELDERLY|GENERAL|DEFAULT', 970008, 'APPLY', 'FIXED', '2026-09-12', '10:00:00',
     '2026-09-13', '17:00:00', '{"source_label": "고령자 일반공급 청약", "source_order": 3, "applies_if_key": "ALL"}',
     'SI-SH428-apply-elderly');

select housing.link_recruitment_unit_regions(900002, 1);
select housing.activate_notice_revision(900002, 1);
