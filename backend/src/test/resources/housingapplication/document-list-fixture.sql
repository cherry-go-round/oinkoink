-- 서류 목록·발급 기준(B20·B21, -187) 픽스처. /notice/sample-notices.sql, /housingapplication/application-fixture.sql 다음에 넣는다.
-- 공개한 차수에는 추출 행을 더할 수 없으므로(guard_extracted_row) N-M08(900001)에 규칙 차수 1을 새로 만들고
-- 신청 구분·일정을 차수 0에서 복사한 뒤 발급처·출처·세대원별 표시를 갖춘 서류 요건을 넣어 공개한다.

insert into housing.notice_revision overriding system value
select (jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
    || '{"notice_revision_id": 990021, "rule_revision": 1, "published_at": null}'::jsonb)).*
from housing.notice_revision r where r.notice_version_id = 900001 and r.rule_revision = 0;

-- 청년(AT-M08-youth-general) 900001 → 990001. 다른 신청 구분의 서류를 거르는지 보려고 가짜 신청 구분 990902를 더한다.
insert into housing.housing_application_category overriding system value
select (jsonb_populate_record(null::housing.housing_application_category, to_jsonb(c)
    || jsonb_build_object('apply_track_id', c.apply_track_id + 90000, 'rule_revision', 1))).*
from housing.housing_application_category c where c.notice_version_id = 900001 and c.rule_revision = 0;

insert into housing.housing_application_category overriding system value
select (jsonb_populate_record(null::housing.housing_application_category, to_jsonb(c)
    || '{"apply_track_id": 990902, "source_apply_track_id": "AT-T-other", "natural_key": "OTHER|GENERAL|DEFAULT"}'::jsonb)).*
from housing.housing_application_category c where c.apply_track_id = 990001;

insert into housing.notice_schedule overriding system value
select (jsonb_populate_record(null::housing.notice_schedule, to_jsonb(s)
    || jsonb_build_object('schedule_item_id', s.schedule_item_id + 90000, 'rule_revision', 1))).*
from housing.notice_schedule s where s.notice_version_id = 900001 and s.rule_revision = 0;

-- 서류 요건. 심사(REVIEW) 6건 + 계약(CONTRACT) 1건 + 입주 후(AFTER_HOUSING) 1건
-- 01 세대원별·MyMy 가능·공고일 이후 / 02 기준 미기재 / 03 공통·게시 양식 / 04 해당자(조건 문구) / 05 MyMy만·해당자(질문)
-- 06 다른 신청 구분 / 07 계약 단계(당첨 뒤) / 20 입주 후 단계의 해당자 서류(해당자 서류만 있는 단계, -649. 08·09는 재분석 픽스처가 쓴다)
-- 서류 묶음(requirement_group, -638): 01·02·03·06 COMMON / 04·05·20 EXTRA / 07 POST_SELECTION
-- 양식(form_ref): 03 공고문 PDF 12쪽 / 05 별도 첨부(QnA 문서를 양식 자리에 씀) / 02 다른 공고 버전(900002)의 문서
insert into housing.document_requirement
    (notice_version_id, rule_revision, natural_key, apply_track_id, name, stage, payload_json,
     source_doc_requirement_id)
values
    (900001, 1, 'resident_registration_abstract|REVIEW|EACH', 990001, 'resident_registration_abstract', 'REVIEW',
     '{"source_label":"주민등록표초본","requirement_group":"COMMON","acquire_types":["EXTERNAL_ISSUE","MYMY"],"household_scope_id":"HS-M08",
       "per_member":"EACH","copies":1,"lead_time_days":1,"issuer":"주민센터·정부24","online_issue":"정부24 온라인 발급",
       "submit_methods":"LH청약플러스 온라인 제출","issue_notes":"주민등록번호 뒷자리 포함",
       "issue_anchor":"NOTICE_DATE","issue_window":{"kind":"AFTER","days":null,"base_date":null},
       "method":"ENGINE","validation_status":"PASSED"}', 'DR-M08-01'),
    (900001, 1, 'family_relation_certificate|REVIEW', 990001, 'family_relation_certificate', 'REVIEW',
     '{"source_label":"가족관계증명서(상세)","requirement_group":"COMMON","acquire_types":["EXTERNAL_ISSUE","MYMY"],"lead_time_days":3,
       "form_ref":{"document_id":"DOC-c8036b71c670131f","page_from":3,"page_to":null},"method":"ENGINE","validation_status":"PASSED"}', 'DR-M08-02'),
    (900001, 1, 'privacy_consent_form|REVIEW', null, 'privacy_consent_form', 'REVIEW',
     '{"source_label":"개인정보 수집·이용 동의서","requirement_group":"COMMON","acquire_types":["POST_FORM","ONLINE_SIGN"],
       "reason_text":"모든 신청자가 제출",
       "form_ref":{"document_id":"DOC-b40127b8ea0f0d07","page_from":12,"page_to":null},"method":"ENGINE","validation_status":"PASSED"}', 'DR-M08-03'),
    (900001, 1, 'subscription_account_rank_certificate|REVIEW', 990001, 'subscription_account_rank_certificate',
     'REVIEW', '{"source_label":"청약통장 순위확인서","requirement_group":"EXTRA",
       "reason_text":"청약 배점을 인정받으려는 경우","acquire_types":["EXTERNAL_ISSUE"],"method":"ENGINE",
       "validation_status":"PASSED"}', 'DR-M08-04'),
    (900001, 1, 'disability_certificate|REVIEW', 990001, 'disability_certificate', 'REVIEW',
     '{"source_label":"장애인증명서","requirement_group":"EXTRA","acquire_types":["MYMY"],"method":"SELF_CHECK",
       "self_check_question":"장애인으로 등록되어 있습니까?","disqualify_notes":"허위 제출 시 당첨 취소",
       "form_ref":{"document_id":"DOC-52279bd57fac9b00","page_from":null,"page_to":null},"validation_status":"PASSED"}', 'DR-M08-05'),
    (900001, 1, 'other_track_document|REVIEW', 990902, 'other_track_document', 'REVIEW',
     '{"source_label":"다른 신청 구분 서류","requirement_group":"COMMON","acquire_types":["SELF"],"method":"ENGINE","validation_status":"PASSED"}',
     'DR-M08-06'),
    (900001, 1, 'lease_contract_document|CONTRACT', null, 'lease_contract_document', 'CONTRACT',
     '{"source_label":"계약자 신분증","requirement_group":"POST_SELECTION","acquire_types":["SELF"],"issue_anchor":"SUBMIT_DATE",
       "issue_window":{"kind":"WITHIN_DAYS","days":30,"base_date":null},"method":"ENGINE",
       "validation_status":"PASSED"}', 'DR-M08-07'),
    (900001, 1, 'move_in_report|AFTER_HOUSING', null, 'move_in_report', 'AFTER_HOUSING',
     '{"source_label":"전입신고 확인서","requirement_group":"EXTRA","acquire_types":["SELF"],"method":"SELF_CHECK",
       "validation_status":"PASSED"}', 'DR-M08-20');

-- 01의 근거 조항. 추출은 근거를 payload_json이 아니라 evidence_link에 둔다(-638). 조항은 샘플 공고문 조항(900001)을 쓴다
insert into housing.evidence_link
    (notice_version_id, rule_revision, owner_kind, source_owner_id, clause_id, role)
values (900001, 1, 'doc_requirement', 'DR-M08-01', 900001, 'REFERENCE');

select housing.activate_notice_revision(900001, 1);

-- 990001의 세대원(부모 2명)과 자녀 1명
insert into housing.member_household_person (person_id, member_id, person_type, relation, origin, ordinal)
overriding system value
values (990801, 990001, 'MEMBER', 'PARENT', 'ONBOARDING', 1),
       (990802, 990001, 'MEMBER', 'PARENT', 'ONBOARDING', 2);

insert into housing.member_household_person (person_id, member_id, person_type)
overriding system value
values (990803, 990001, 'CHILD');

-- 990001의 기록
insert into housing.housing_application_record
    (housing_application_record_id, member_id, registration_kind, notice_id, notice_version_id, rule_revision,
     apply_track_id, current_status, is_completed, created_at, updated_at)
overriding system value
values
    -- 서류제출 대상, 판정 기록 있음 → 심사 서류
    (990301, 990001, 'LINKED', 900001, 900001, 0, 900001, 'DOCUMENT_TARGET', false,
     '2026-11-01 10:00+09', '2026-11-01 10:00+09'),
    -- 청년 전세임대, 판정 기록 없음 → 신청 서류(공통·자격 증빙이라 모두 필수)
    (990302, 990001, 'LINKED', 900003, 900003, 0, 900012, 'UNKNOWN', false,
     '2026-11-02 10:00+09', '2026-11-02 10:00+09');

-- 판정 기록. 서류 목록은 판정 기록을 읽지 않는다(-638). 판정이 04를 불필요로 봐도 목록에 나오는지 보려고 남긴다
insert into housing.assessment_record
    (member_id, notice_id, notice_version_id, rule_revision, assessment_context_json, assessment_input_json,
     condition_assessment_results_json, overall_result, rank_results_json, score_results_json, engine_version,
     engine_schema_version, reuse_key, assessed_at)
values
    (990001, 900001, 900001, 1, '{}', '{}',
     '[{"apply_track_id":"AT-M08-youth-general","result":"ELIGIBLE","documents":{"stage":"REVIEW","next_stage":null,
       "items":[{"doc_requirement_id":"DR-M08-04","member_id":null,"decision":"REQUIRED","missing_fields":[],
       "preview":false}]}}]',
     'ELIGIBLE', '[]', '[]', 'test', 'test', repeat('a', 64), '2026-11-01 09:00+09'),
    (990001, 900001, 900001, 1, '{}', '{}',
     '[{"apply_track_id":"AT-T-other","result":"ELIGIBLE","documents":{"stage":"REVIEW","next_stage":null,
       "items":[{"doc_requirement_id":"DR-M08-06","member_id":null,"decision":"REQUIRED","missing_fields":[],
       "preview":false}]}},
       {"apply_track_id":"AT-M08-youth-general","result":"ELIGIBLE","documents":{"stage":"REVIEW",
       "next_stage":"CONTRACT","items":[
       {"doc_requirement_id":"DR-M08-01","member_id":null,"decision":"REQUIRED","missing_fields":[],"preview":false},
       {"doc_requirement_id":"DR-M08-01","member_id":"990801","decision":"REQUIRED","missing_fields":[],
        "preview":false},
       {"doc_requirement_id":"DR-M08-01","member_id":"990802","decision":"CHECK_NEEDED","reason":"INFO_MISSING",
        "missing_fields":["is_resident_together"],"preview":false},
       {"doc_requirement_id":"DR-M08-01","member_id":"990803","decision":"NOT_REQUIRED","missing_fields":[],
        "preview":false},
       {"doc_requirement_id":"DR-M08-02","member_id":null,"decision":"REQUIRED","missing_fields":[],"preview":false},
       {"doc_requirement_id":"DR-M08-02","member_id":"SPOUSE","decision":"REQUIRED","missing_fields":[],
        "preview":false},
       {"doc_requirement_id":"DR-M08-02","member_id":"UNLISTED-SPOUSE_HOUSEHOLD","decision":"CHECK_NEEDED",
        "reason":"INFO_MISSING","missing_fields":[],"preview":false},
       {"doc_requirement_id":"DR-M08-03","member_id":null,"decision":"REQUIRED","missing_fields":[],"preview":false},
       {"doc_requirement_id":"DR-M08-04","member_id":null,"decision":"NOT_REQUIRED","reason":"POINTS_NOT_SELECTED",
        "missing_fields":[],"preview":false},
       {"doc_requirement_id":"DR-M08-05","member_id":null,"decision":"CHECK_NEEDED","reason":"SELF_CHECK",
        "missing_fields":[],"preview":false},
       {"doc_requirement_id":"DR-M08-07","member_id":null,"decision":"REQUIRED","missing_fields":[],
        "preview":true}]}}]',
     'ELIGIBLE', '[]', '[]', 'test', 'test', repeat('b', 64), '2026-11-02 09:00+09');
