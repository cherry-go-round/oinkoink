-- 찜(-534) 재추출 픽스처. /notice/sample-notices.sql 다음에 넣는다.
-- N-SH428(공고 버전 900002)을 다시 추출한 것처럼 규칙 차수 1을 만들어 공개한다. 공개한 차수의 추출 행은 고칠 수 없으므로
-- (guard_extracted_row) 차수 0의 행을 복사한다. 내부 id는 +90000, 추출 모집단위 id는 끝에 -r1을 붙인다.
-- 강동리엔파크 11단지는 이름표가 같고(찜이 새 id로 보여야 한다), 디에이치 아너힐즈는 구가 바뀐다(찜이 숨겨져야 한다).

insert into housing.notice_revision overriding system value
select (jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
    || '{"notice_revision_id": 980001, "rule_revision": 1, "published_at": null}'::jsonb)).*
from housing.notice_revision r where r.notice_version_id = 900002 and r.rule_revision = 0;

insert into housing.housing_application_category overriding system value
select (jsonb_populate_record(null::housing.housing_application_category, to_jsonb(c)
    || jsonb_build_object('apply_track_id', c.apply_track_id + 90000, 'rule_revision', 1))).*
from housing.housing_application_category c where c.notice_version_id = 900002 and c.rule_revision = 0;

insert into housing.recruitment_unit overriding system value
select (jsonb_populate_record(null::housing.recruitment_unit, to_jsonb(u)
    || jsonb_build_object(
        'recruit_unit_id', u.recruit_unit_id + 90000,
        'rule_revision', 1,
        'source_recruit_unit_id', u.source_recruit_unit_id || '-r1',
        'natural_key', replace(u.natural_key, '|강남구', '|서초구')))).*
from housing.recruitment_unit u where u.notice_version_id = 900002 and u.rule_revision = 0;

insert into housing.supply_allocation overriding system value
select (jsonb_populate_record(null::housing.supply_allocation, to_jsonb(a)
    || jsonb_build_object(
        'supply_allocation_id', a.supply_allocation_id + 90000,
        'rule_revision', 1,
        'apply_track_id', a.apply_track_id + 90000,
        'recruit_unit_id', a.recruit_unit_id + 90000))).*
from housing.supply_allocation a where a.notice_version_id = 900002 and a.rule_revision = 0;

insert into housing.rental_terms overriding system value
select (jsonb_populate_record(null::housing.rental_terms, to_jsonb(t)
    || jsonb_build_object(
        'rent_condition_id', t.rent_condition_id + 90000,
        'rule_revision', 1,
        'recruit_unit_id', t.recruit_unit_id + 90000,
        'apply_track_id', t.apply_track_id + 90000))).*
from housing.rental_terms t where t.notice_version_id = 900002 and t.rule_revision = 0;

select housing.activate_notice_revision(900002, 1);
