-- 찜·저장한 주택(-536) 단지형 LH 공고 픽스처. /notice/sample-notices.sql 다음에 넣는다.
-- 개발 DB의 LH 과천지식정보타운 S12블록 행복주택(2015122300020960, 11/10)을 손으로 줄였다. 값은 그 공고의 값이다.
-- LH 단지형 추출 결과의 모양을 그대로 둔다: 모집단위 이름이 블록 코드(「B04-1」)이고 이름표의 지역 칸이 「-」이며,
-- 임대조건은 모집단위가 아니라 공고 단위(attach_kind NOTICE)로 주택형마다 붙는다. 기관 단지는 한 곳이다.
-- 공고 910001 · 버전 910001 · 차수 0. 신청 구분 청년(910001)·신혼부부(910002)·주거급여수급자(910003) 일반공급,
-- 모집단위 1개, 주택 26A(청년·주거급여수급자)·36A(청년·신혼부부).

insert into housing.notice
    (notice_id, agency, original_source_notice_id, title, source_url, supply_type_mapping_id, service_notice_id)
overriding system value
values (910001, 'LH', '2015122300020960', '과천지식정보타운 S12블록 행복주택 입주자 모집공고',
    'https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=2015122300020960',
    (select supply_type_mapping_id from housing.supply_type_mapping where supply_type_key = 'LH|HAPPY|행복주택'),
    'N-LH-S12');

insert into housing.notice_version
    (notice_version_id, notice_id, version_no, source_notice_id, notice_date, notice_date_certainty, schema_version,
     source_notice_version_id, collect_status, post_status, payload_json)
overriding system value
values (910001, 910001, 1, 'LH:2015122300020960', '2026-10-28', 'CONFIRMED', '1.5', 'NV-LH-S12-1', 'COMPLETE',
    'ACTIVE', '{"title": "과천지식정보타운 S12블록 행복주택 입주자 모집공고", "legal_type": "HAPPY",
      "is_revision": false, "product_key": "LH|HAPPY|행복주택", "supply_frame": "COMPLEX", "grouping_basis": "NONE",
      "doc_table_status": "PRESENT", "source_notice_ids": ["2015122300020960"]}');

insert into housing.notice_revision
    (notice_revision_id, notice_version_id, rule_revision, processing_status, extracted_at, supporting_objects_json)
overriding system value
values (910001, 910001, 0, 'COMPLETE', '2026-11-02T00:00:00Z',
    '{"recruit_group": [{"name": "전체", "natural_key": "전체", "total_units": null, "display_order": 1,
      "rule_revision": 0, "recruit_group_id": "RG-LH-S12-1", "notice_version_id": "NV-LH-S12-1",
      "evidence_clause_ids": []}]}');

insert into housing.housing_application_category
    (notice_version_id, rule_revision, apply_track_id, natural_key, source_label, applicant_type, supply_class,
     criteria_group, apply_unit, payload_json, source_apply_track_id)
overriding system value
values
    (910001, 0, 910001, 'YOUTH|GENERAL|DEFAULT', '청년', 'YOUTH', 'GENERAL', 'DEFAULT', 'HOUSE_TYPE', '{}',
     'AT-LH-S12-youth-general'),
    (910001, 0, 910002, 'NEWLYWED|GENERAL|DEFAULT', '신혼부부·한부모가족', 'NEWLYWED', 'GENERAL', 'DEFAULT',
     'HOUSE_TYPE', '{}', 'AT-LH-S12-newlywed-general'),
    (910001, 0, 910003, 'OTHER|GENERAL|DEFAULT', '주거급여수급자', 'OTHER', 'GENERAL', 'DEFAULT', 'HOUSE_TYPE', '{}',
     'AT-LH-S12-other-general');

insert into housing.recruitment_unit
    (notice_version_id, rule_revision, recruit_unit_id, natural_key, name, unit_kind, criteria_group, payload_json,
     source_recruit_unit_id)
overriding system value
values (910001, 0, 910001, 'B04-1|-', 'B04-1', 'COMPLEX', 'DEFAULT',
    '{"sido": "경기도", "sigungu": "과천시", "recruit_group_id": "RG-LH-S12-1"}', 'RU-LH-S12-B04-1');

insert into housing.supply_allocation
    (notice_version_id, rule_revision, supply_allocation_id, natural_key, apply_track_id, recruit_unit_id, house_type,
     units, payload_json, source_supply_allocation_id)
overriding system value
values
    (910001, 0, 910001, 'B04-1|-|26A|YOUTH|GENERAL|DEFAULT', 910001, 910001, '26A', 108, '{}', 'SA-LH-S12-01'),
    (910001, 0, 910002, 'B04-1|-|36A|YOUTH|GENERAL|DEFAULT', 910001, 910001, '36A', 58, '{}', 'SA-LH-S12-02'),
    (910001, 0, 910003, 'B04-1|-|36A|NEWLYWED|GENERAL|DEFAULT', 910002, 910001, '36A', 194, '{}', 'SA-LH-S12-03'),
    (910001, 0, 910004, 'B04-1|-|26A|OTHER|GENERAL|DEFAULT', 910003, 910001, '26A', 30, '{}', 'SA-LH-S12-04');

-- 26A는 청년 소득 유무로 금액이 갈리고(신청 구분 없음), 주거급여수급자 신청 구분에 붙은 「전체」 줄이 하나 더 있다.
-- 그 줄은 주거급여수급자 안에서만 「전체」라 다른 회원 카드의 금액으로 고르면 안 된다(-536 개발 서버에서 찾은 F1 버그).
-- 36A는 신혼부부 금액 한 줄만 둔다.
insert into housing.rental_terms
    (notice_version_id, rule_revision, rent_condition_id, natural_key, recruit_unit_id, apply_track_id, payload_json,
     source_rent_condition_id)
overriding system value
values
    (910001, 0, 910001, 'COMMON|26A|INCOME=ABSENT', null, null,
     '{"deposit": 93500000, "house_type": "26A", "attach_kind": "NOTICE", "monthly_rent": 374000,
       "value_status": "PRESENT", "applies_if_key": "INCOME=ABSENT", "rent_structure": "DEPOSIT_MONTHLY",
       "amount_basis_date": "2026-10-28", "amount_basis_note": "대학생, 청년(소득無)"}', 'RC-LH-S12-01'),
    (910001, 0, 910002, 'COMMON|26A|INCOME=PRESENT', null, null,
     '{"deposit": 99000000, "house_type": "26A", "attach_kind": "NOTICE", "monthly_rent": 396000,
       "value_status": "PRESENT", "applies_if_key": "INCOME=PRESENT", "rent_structure": "DEPOSIT_MONTHLY",
       "amount_basis_date": "2026-10-28", "amount_basis_note": "청년(소득有)"}', 'RC-LH-S12-02'),
    (910001, 0, 910003, 'COMMON|36A|ALL|NEWLYWED|GENERAL|DEFAULT', null, 910002,
     '{"deposit": 150800000, "house_type": "36A", "attach_kind": "NOTICE", "monthly_rent": 603200,
       "value_status": "PRESENT", "applies_if_key": "ALL", "rent_structure": "DEPOSIT_MONTHLY",
       "amount_basis_date": "2026-10-28", "amount_basis_note": "신혼부부·한부모가족"}', 'RC-LH-S12-03'),
    (910001, 0, 910004, 'COMMON|26A|ALL|OTHER|GENERAL|DEFAULT', null, 910003,
     '{"deposit": 82500000, "house_type": "26A", "attach_kind": "NOTICE", "monthly_rent": 330000,
       "value_status": "PRESENT", "applies_if_key": "ALL", "rent_structure": "DEPOSIT_MONTHLY",
       "amount_basis_date": "2026-10-28", "amount_basis_note": "주거급여수급자"}', 'RC-LH-S12-04');

insert into housing.notice_schedule
    (notice_version_id, rule_revision, schedule_item_id, natural_key, event, date_status, date_value, time_value,
     end_date_value, end_time_value, payload_json, source_schedule_item_id)
overriding system value
values
    (910001, 0, 910001, 'NOTICE|ALL', 'NOTICE', 'FIXED', '2026-10-28', null, null, null,
     '{"source_label": "입주자 모집공고", "source_order": 1, "applies_if_key": "ALL"}', 'SI-LH-S12-notice'),
    (910001, 0, 910002, 'APPLY|CHANNEL=ONLINE', 'APPLY', 'FIXED', '2026-11-10', '10:00:00', '2026-11-12', '17:00:00',
     '{"source_label": "인터넷(PC 또는 모바일) 청약 접수기간", "source_order": 2, "applies_if_key": "CHANNEL=ONLINE"}',
     'SI-LH-S12-apply'),
    (910001, 0, 910003, 'WINNER_ANNOUNCE|ALL', 'WINNER_ANNOUNCE', 'FIXED', '2027-03-24', null, null, null,
     '{"source_label": "당첨자 발표", "source_order": 3, "applies_if_key": "ALL"}', 'SI-LH-S12-winner');

select housing.link_recruitment_unit_regions(910001, 0);
select housing.activate_notice_revision(910001, 0);
update housing.notice set current_notice_version_id = 910001 where notice_id = 910001;

-- 기관 단지 한 곳(LH 상세 API 단지 목록, -608). 주변 시설은 개발 DB 값 중 지하철역·버스 정류장만 둔다.
insert into housing.notice_complex (notice_version_id, complex_order, name, source_address, road_address, latitude,
    longitude, household_count, locate_status, nearby_json)
values (910001, 0, '과천지식정보타운 S12블록 행복주택', '경기도 과천시 갈현동', '경기도 과천시 과천대로12가길 33',
    37.41712090270643, 126.98748745119708, 1424, 'LOCATED',
    '{"radius_m": 1000, "categories": [
      {"code": "SW8", "label": "지하철역", "count": 0, "places": []},
      {"code": "BUS", "label": "버스 정류장", "radius_m": 500, "count": 6, "places": [
        {"name": "과천푸르지오오르투스", "distance_m": 210, "latitude": 37.4152333, "longitude": 126.9875333}]}]}');
