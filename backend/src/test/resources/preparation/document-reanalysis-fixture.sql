-- 같은 공고를 다시 분석한 상황(-378). /preparation/document-list-fixture.sql 다음, 테스트 중간에 넣는다.
-- N-M08(900001) 같은 판본에 규칙 차수 2를 만들고 공개한다. AI가 서류를 다른 순서로 내 요건 id가 밀린 경우를 흉내 낸다.
--   가족관계증명서(차수 1의 DR-M08-02) → DR-M08-04, 청약통장 순위확인서(차수 1의 DR-M08-04) → DR-M08-02
--   장애인증명서(DR-M08-05)는 빠지고, 새 서류 DR-M08-08이 생긴다
--   DR-M08-09는 개인정보 동의서(DR-M08-03)와 natural_key가 같아 두 요건 모두 서류 하나로 정할 수 없다
-- 차수 2의 판정 기록은 없다(다시 판정하기 전). 그래서 사람마다 펼치지 않는 서류는 본인(SELF) 한 항목이다.

insert into housing.notice_revision overriding system value
select (jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
    || '{"notice_revision_id": 990022, "rule_revision": 2, "published_at": null}'::jsonb)).*
from housing.notice_revision r where r.notice_version_id = 900001 and r.rule_revision = 1;

insert into housing.housing_application_category overriding system value
select (jsonb_populate_record(null::housing.housing_application_category, to_jsonb(c)
    || jsonb_build_object('apply_track_id', c.apply_track_id + 1000, 'rule_revision', 2))).*
from housing.housing_application_category c where c.notice_version_id = 900001 and c.rule_revision = 1;

insert into housing.notice_schedule overriding system value
select (jsonb_populate_record(null::housing.notice_schedule, to_jsonb(s)
    || jsonb_build_object('schedule_item_id', s.schedule_item_id + 1000, 'rule_revision', 2))).*
from housing.notice_schedule s where s.notice_version_id = 900001 and s.rule_revision = 1;

insert into housing.document_requirement
    (notice_version_id, rule_revision, natural_key, apply_track_id, name, stage, payload_json,
     source_doc_requirement_id)
select notice_version_id, 2, natural_key, apply_track_id + 1000, name, stage, payload_json,
       case source_doc_requirement_id
           when 'DR-M08-02' then 'DR-M08-04'
           when 'DR-M08-04' then 'DR-M08-02'
           else source_doc_requirement_id end
from housing.document_requirement
where notice_version_id = 900001 and rule_revision = 1 and source_doc_requirement_id <> 'DR-M08-05';

insert into housing.document_requirement
    (notice_version_id, rule_revision, natural_key, apply_track_id, name, stage, payload_json,
     source_doc_requirement_id)
values
    (900001, 2, 'health_insurance_certificate|REVIEW', null, 'health_insurance_certificate', 'REVIEW',
     '{"source_label":"건강보험자격득실확인서","acquire_types":["EXTERNAL_ISSUE"],"method":"ENGINE",
       "validation_status":"PASSED"}', 'DR-M08-08'),
    (900001, 2, 'privacy_consent_form|REVIEW', null, 'privacy_consent_form', 'REVIEW',
     '{"source_label":"개인정보 제3자 제공 동의서","acquire_types":["POST_FORM"],"method":"ENGINE",
       "validation_status":"PASSED"}', 'DR-M08-09');

select housing.activate_notice_revision(900001, 2);
