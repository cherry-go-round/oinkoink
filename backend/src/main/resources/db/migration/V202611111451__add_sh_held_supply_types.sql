-- SH 보류 상품 매핑: 보증금지원형 장기안심주택·희망하우징·공공·주거환경임대 3행 (S15P31A303-541)
--
-- 307(V202611070720)에서 보류한 상품의 2024-11~2026-11 공고문을 읽었다(11/11).
-- - 05 보증금지원형 장기안심주택(303656): 「전월세 세입자가 입주를 원하는 주택의 보증금 40%, 최대
--   7천만원을 서울시가 무이자로 최장 10년까지 지원하는 서울시 공공임대주택」. 실주택을 공급하지 않고
--   당첨자가 직접 주택을 찾으며 SH가 공동임차인으로 3자 계약한다. 서울시 사업이라 LOCAL_PROGRAM,
--   직접 집을 찾는 모양이 전세임대와 같아 표시 JEONSE_LEASE·틀 SEARCH다.
-- - 06 희망하우징(310258): 「SH가 건설한 원룸형 및 기숙사형 주택을 주거지원이 필요한 대학생에게
--   저렴하게 공급하는 임대주택」. 서울시 대학생 주거 사업이라 LOCAL_PROGRAM, 표시 PUBLIC, 주택명별
--   모집이라 COMPLEX다.
-- - 02 공공·주거환경임대(294206): 「서울시가 무주택 시민을 위하여 건설한 주택으로 도시계획사업과
--   주거환경개선사업 등으로 인한 철거민 등에게 우선공급하고 남은 공가를 공급」. 재개발임대와 같이
--   LEGACY_PUBLIC·PUBLIC·COMPLEX다. 02는 섞인 코드라 수집 쪽이 제목에 상품명이 있을 때만 고른다.
-- - 공공원룸(사당동 원룸, 02·13)은 중소제조업체 청년근로자·대학생 1인가구 대상 잔여 8호라 넣지
--   않는다(미분류로 남는다). 판정은 모두 닫힌 채(false)다.

INSERT INTO housing.supply_type_mapping
    (supply_type_key, agency, legal_type, supply_type_name, source_codes_json, display_type, supply_frame, judgment_enabled)
VALUES
    ('SH|LOCAL_PROGRAM|보증금지원형장기안심주택', 'SH', 'LOCAL_PROGRAM', '보증금지원형 장기안심주택',
        '[{"splyTy": "05"}]', 'JEONSE_LEASE', 'SEARCH', false),
    ('SH|LOCAL_PROGRAM|희망하우징', 'SH', 'LOCAL_PROGRAM', '희망하우징',
        '[{"splyTy": "06"}]', 'PUBLIC', 'COMPLEX', false),
    ('SH|LEGACY_PUBLIC|공공주거환경임대', 'SH', 'LEGACY_PUBLIC', '공공·주거환경임대',
        '[{"splyTy": "02"}]', 'PUBLIC', 'COMPLEX', false)
ON CONFLICT (supply_type_key) DO NOTHING;

-- 매핑이 비어 있는 공고를 공고 버전의 product_key로 연결한다(307과 같다)
UPDATE housing.notice n
SET supply_type_mapping_id = m.supply_type_mapping_id
FROM housing.notice_version v
JOIN housing.supply_type_mapping m ON m.supply_type_key = v.payload_json ->> 'product_key'
WHERE v.notice_id = n.notice_id
  AND n.supply_type_mapping_id IS NULL;
