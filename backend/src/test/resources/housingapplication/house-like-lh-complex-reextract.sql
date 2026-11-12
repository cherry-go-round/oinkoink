-- 찜·저장한 주택(-536) 단지형 LH 공고 재추출 픽스처. house-like-lh-complex.sql 다음에 넣는다.
-- N-LH-S12(공고 버전 910001)를 다시 추출한 것처럼 규칙 차수 1을 만들어 공개한다. 공개한 차수의 추출 행은 고칠 수 없으므로
-- (guard_extracted_row) 차수 0의 행을 복사한다. 내부 id는 +1000, 추출 모집단위 id는 끝에 -r1을 붙인다.
-- 모집단위 이름표(「B04-1|-」)는 그대로라 찜·저장한 주택이 새 id로 보여야 한다.

insert into housing.notice_revision overriding system value
select (jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
    || '{"notice_revision_id": 911001, "rule_revision": 1, "published_at": null}'::jsonb)).*
from housing.notice_revision r where r.notice_version_id = 910001 and r.rule_revision = 0;

insert into housing.housing_application_category overriding system value
select (jsonb_populate_record(null::housing.housing_application_category, to_jsonb(c)
    || jsonb_build_object('apply_track_id', c.apply_track_id + 1000, 'rule_revision', 1))).*
from housing.housing_application_category c where c.notice_version_id = 910001 and c.rule_revision = 0;

insert into housing.recruitment_unit overriding system value
select (jsonb_populate_record(null::housing.recruitment_unit, to_jsonb(u)
    || jsonb_build_object(
        'recruit_unit_id', u.recruit_unit_id + 1000,
        'rule_revision', 1,
        'source_recruit_unit_id', u.source_recruit_unit_id || '-r1'))).*
from housing.recruitment_unit u where u.notice_version_id = 910001 and u.rule_revision = 0;

insert into housing.supply_allocation overriding system value
select (jsonb_populate_record(null::housing.supply_allocation, to_jsonb(a)
    || jsonb_build_object(
        'supply_allocation_id', a.supply_allocation_id + 1000,
        'rule_revision', 1,
        'apply_track_id', a.apply_track_id + 1000,
        'recruit_unit_id', a.recruit_unit_id + 1000))).*
from housing.supply_allocation a where a.notice_version_id = 910001 and a.rule_revision = 0;

insert into housing.rental_terms overriding system value
select (jsonb_populate_record(null::housing.rental_terms, to_jsonb(t)
    || jsonb_build_object(
        'rent_condition_id', t.rent_condition_id + 1000,
        'rule_revision', 1,
        'apply_track_id', t.apply_track_id + 1000))).*
from housing.rental_terms t where t.notice_version_id = 910001 and t.rule_revision = 0;

insert into housing.notice_schedule overriding system value
select (jsonb_populate_record(null::housing.notice_schedule, to_jsonb(s)
    || jsonb_build_object('schedule_item_id', s.schedule_item_id + 1000, 'rule_revision', 1))).*
from housing.notice_schedule s where s.notice_version_id = 910001 and s.rule_revision = 0;

select housing.link_recruitment_unit_regions(910001, 1);
select housing.activate_notice_revision(910001, 1);
