-- 다음 할 일(B17, -243) 픽스처. /notice/sample-notices.sql, /housingapplication/application-fixture.sql 다음에 넣는다.
-- 공개한 차수에는 추출 행을 더할 수 없으므로(guard_extracted_row) N-M08(900001)에 규칙 차수 1을 새로 만들고
-- 신청 구분·일정을 차수 0에서 복사한 뒤 공고 행동을 넣어 공개한다. 차수 0에는 공고 행동이 없다.

insert into housing.notice_revision overriding system value
select (jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
    || '{"notice_revision_id": 990011, "rule_revision": 1, "published_at": null}'::jsonb)).*
from housing.notice_revision r where r.notice_version_id = 900001 and r.rule_revision = 0;

-- 청년(AT-M08-youth-general) 900001 → 990001. 다른 신청 구분의 행동을 거르는지 보려고 가짜 신청 구분 990902를 더한다.
insert into housing.housing_application_category overriding system value
select (jsonb_populate_record(null::housing.housing_application_category, to_jsonb(c)
    || jsonb_build_object('apply_track_id', c.apply_track_id + 90000, 'rule_revision', 1))).*
from housing.housing_application_category c where c.notice_version_id = 900001 and c.rule_revision = 0;

insert into housing.housing_application_category overriding system value
select (jsonb_populate_record(null::housing.housing_application_category, to_jsonb(c)
    || '{"apply_track_id": 990902, "source_apply_track_id": "AT-T-other", "natural_key": "OTHER|GENERAL|DEFAULT"}'::jsonb)).*
from housing.housing_application_category c where c.apply_track_id = 990001;

-- 일정 900001~900006 → 990001~990006(서류 제출 990004, 계약 개별 안내 990006)
insert into housing.notice_schedule overriding system value
select (jsonb_populate_record(null::housing.notice_schedule, to_jsonb(s)
    || jsonb_build_object('schedule_item_id', s.schedule_item_id + 90000, 'rule_revision', 1))).*
from housing.notice_schedule s where s.notice_version_id = 900001 and s.rule_revision = 0;

-- 기재 순서를 일부러 id 순서와 다르게 둔다(source_order로 정렬하는지 본다)
insert into housing.procedure_guidance
    (notice_version_id, rule_revision, natural_key, apply_track_id, apply_status, deadline_schedule_item_id,
     method_text, payload_json, source_notice_action_id, action_kind, source_label)
values
    (900001, 1, 'CONTRACT_NOTICE|ALL', null, '당첨자', 990006, '개별 안내 후 방문 계약',
     '{"source_order": 3, "validation_status": "PASSED"}', 'NA-T-contract', 'CONTRACT_NOTICE', '계약 체결 안내'),
    (900001, 1, 'DOC_SUBMIT|ALL', null, '서류제출 대상자', 990004, 'LH청약플러스 온라인 제출',
     '{"source_order": 1, "validation_status": "PASSED"}', 'NA-T-doc-submit', 'DOC_SUBMIT', '서류제출대상자 서류 제출'),
    (900001, 1, 'HOUSE_SELECT|ALL', null, '당첨자', null, '현장 동호 추첨',
     '{"source_order": 2, "validation_status": "UNRESOLVED", "failure_reasons": ["REF_UNRESOLVED"]}',
     'NA-T-house-select', 'HOUSE_SELECT', '동호 선택'),
    (900001, 1, 'OTHER|ALL', null, '당첨자', null, null,
     '{"source_order": 4, "validation_status": "PASSED"}', 'NA-T-other', 'OTHER', '입주 전 사전 점검'),
    (900001, 1, 'OTHER|NO_EVIDENCE', null, '당첨자', null, null,
     '{"source_order": 5, "validation_status": "UNRESOLVED", "failure_reasons": ["NO_EVIDENCE"]}',
     'NA-T-no-evidence', 'OTHER', '근거 없는 안내'),
    (900001, 1, 'MOVE_IN_WAIT_NOTICE|ALL', null, '예비입주자', null, null,
     '{"source_order": 6, "validation_status": "PASSED"}', 'NA-T-move-in', 'MOVE_IN_WAIT_NOTICE', '입주 대기 안내'),
    (900001, 1, 'OTHER|YOUTH', 990001, '당첨자', null, null,
     '{"source_order": 7, "validation_status": "PASSED"}', 'NA-T-youth', 'OTHER', '청년 소득 확인'),
    (900001, 1, 'OTHER|OTHER', 990902, '당첨자', null, null,
     '{"source_order": 8, "validation_status": "PASSED"}', 'NA-T-other-track', 'OTHER', '다른 신청 구분 안내');

select housing.activate_notice_revision(900001, 1);
