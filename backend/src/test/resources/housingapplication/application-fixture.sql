-- 내 신청 목록·상세(-252) 픽스처. /notice/sample-notices.sql 다음에 넣는다.
-- 공고: 900001 N-M08(호별형, 서류 먼저) · 900002 N-SH428(단지형) · 900003 N-YJ26(물색형)

-- N-SH428을 당첨 먼저 공고로 바꾼다. 공개한 차수의 추출 행은 고칠 수 없으므로(guard_extracted_row)
-- 규칙 차수 1을 새로 만들어 공개한다. 차수 1은 서류제출 대상 발표(900009)가 없고 서류 제출(900010)이 당첨 발표 뒤다.
insert into housing.notice_revision overriding system value
select (jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
    || '{"notice_revision_id": 990001, "rule_revision": 1, "published_at": null}'::jsonb)).*
from housing.notice_revision r where r.notice_version_id = 900002 and r.rule_revision = 0;

insert into housing.notice_schedule overriding system value
select (jsonb_populate_record(null::housing.notice_schedule, to_jsonb(s)
    || jsonb_build_object('schedule_item_id', s.schedule_item_id + 90000, 'rule_revision', 1)
    || case when s.schedule_item_id = 900010
        then '{"date_value": "2027-02-01", "end_date_value": "2027-02-03"}'::jsonb else '{}'::jsonb end)).*
from housing.notice_schedule s
where s.notice_version_id = 900002 and s.rule_revision = 0 and s.schedule_item_id <> 900009;

select housing.activate_notice_revision(900002, 1);

insert into housing.member (member_id, kakao_subject, sensitive_consent_version, sensitive_consented_at)
overriding system value
values (990001, 'my-applications-owner', 'v1', now()),
       (990002, 'my-applications-other', 'v1', now());

-- 990001의 기록. 등록 순서: 101 → 106
insert into housing.housing_application_record
    (housing_application_record_id, member_id, registration_kind, notice_id, notice_version_id, rule_revision,
     apply_track_id, manual_notice_name, manual_metadata_json, current_status, is_completed, termination_reason,
     created_at, updated_at)
overriding system value
values
    -- 서류제출 대상, 신청 구분 있음 → 다음 일정은 지난 서류 제출을 건너뛴 당첨 발표
    (990101, 990001, 'LINKED', 900001, 900001, 0, 900001, null, null, 'DOCUMENT_TARGET', false, null,
     '2026-10-20 10:00+09', '2026-10-21 09:00+09'),
    -- 당첨 먼저 공고, 신청 구분 없음 → 공통 일정 중 당첨 발표
    (990102, 990001, 'LINKED', 900002, 900002, 0, null, null, null, 'SUBMITTED', false, null,
     '2026-10-21 10:00+09', '2026-10-21 10:00+09'),
    -- 물색형, 상태 모름 → 개별 안내 일정
    (990103, 990001, 'LINKED', 900003, 900003, 0, null, null, null, 'UNKNOWN', false, null,
     '2026-10-22 10:00+09', '2026-10-22 10:00+09'),
    -- 직접 입력, 계약 완료이지만 종료 목록으로 옮기기 전
    (990104, 990001, 'MANUAL', null, null, null, null, '2024 대구 청년 매입임대',
     '{"agency": "LH", "url": "https://example.com/notice"}', 'CONTRACTED', false, null,
     '2026-10-23 10:00+09', '2026-10-23 10:00+09'),
    -- 같은 공고(N-M08)의 미선정 종료 기록
    (990105, 990001, 'LINKED', 900001, 900001, 0, null, null, null, 'UNKNOWN', true, 'NOT_SELECTED',
     '2026-10-24 10:00+09', '2026-10-30 10:00+09'),
    -- 직접 입력, 계약 완료로 종료 목록에 옮김(사유 없음)
    (990106, 990001, 'MANUAL', null, null, null, null, '2023 부산 행복주택', null, 'CONTRACTED', true, null,
     '2026-10-25 10:00+09', '2026-10-31 10:00+09'),
    -- 남의 기록
    (990201, 990002, 'LINKED', 900001, 900001, 0, null, null, null, 'SUBMITTED', false, null,
     '2026-10-26 10:00+09', '2026-10-26 10:00+09');

insert into housing.document_submission_fact (housing_application_record_id, stage, submitted_on, recorded_at)
values (990101, 'REVIEW', null, '2026-10-28 11:00+09'),
       (990101, 'APPLY', '2026-10-15', '2026-10-15 12:00+09');
