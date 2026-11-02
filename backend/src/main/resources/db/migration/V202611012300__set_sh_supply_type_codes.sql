-- SH 공급 유형 코드 채우기와 SH 상품 3개 추가 (S15P31A303-295)
--
-- SH 청약 게시판 목록에는 공급유형 칸이 없어, 수집기(ai collect/sh.py)가 주택임대 종류 필터 코드
-- (splyTy)마다 따로 받고 그 코드를 목록 칸으로 남긴다. source_codes_json의 {"splyTy": …}가 그 코드다.
-- 같은 코드에 상품이 여럿이면(04 매입임대, 02 국민공공임대에 재개발임대가 섞임) 수집 쪽이 제목으로 가른다.
--
-- 추가하는 3행은 법정 유형이 분명한 것만이다. 최근 SH 매입 공고명이 "신혼·신생아 매입임대주택Ⅰ·Ⅱ"다
-- (11/01 게시판 확인). 재개발임대·희망하우징·청년안심주택 등 나머지 SH 유형은 실제 공고를 보고
-- 공공임대 포함 여부와 법정 유형을 정한 뒤 더한다(S15P31A303-307). 판정은 모두 닫힌 채(false)다.

UPDATE housing.supply_type_mapping m
SET source_codes_json = codes.source_codes_json::jsonb
FROM (VALUES
    ('SH|HAPPY|행복주택', '[{"splyTy": "07"}]'),
    ('SH|NATIONAL|국민임대', '[{"splyTy": "02"}]'),
    ('SH|LONG_JEONSE|장기전세', '[{"splyTy": "03"}]'),
    ('SH|PURCHASE|청년매입임대', '[{"splyTy": "04"}]'),
    ('SH|PURCHASE|신혼부부매입임대', '[{"splyTy": "04"}]')
) AS codes(supply_type_key, source_codes_json)
WHERE m.supply_type_key = codes.supply_type_key;

INSERT INTO housing.supply_type_mapping
    (supply_type_key, agency, legal_type, supply_type_name, source_codes_json, display_type, supply_frame, judgment_enabled)
VALUES
    ('SH|PURCHASE|신혼신생아매입임대Ⅰ', 'SH', 'PURCHASE', '신혼·신생아 매입임대Ⅰ',
        '[{"splyTy": "04"}]', 'PURCHASE', 'UNIT', false),
    ('SH|PURCHASE|신혼신생아매입임대Ⅱ', 'SH', 'PURCHASE', '신혼·신생아 매입임대Ⅱ',
        '[{"splyTy": "04"}]', 'PURCHASE', 'UNIT', false),
    ('SH|PERMANENT|영구임대', 'SH', 'PERMANENT', '영구임대',
        '[{"splyTy": "22"}]', 'PERMANENT', 'COMPLEX', false)
ON CONFLICT (supply_type_key) DO NOTHING;

-- 매핑이 비어 있는 공고를 공고 버전의 product_key로 연결한다(첫 시드 파일과 같다)
UPDATE housing.notice n
SET supply_type_mapping_id = m.supply_type_mapping_id
FROM housing.notice_version v
JOIN housing.supply_type_mapping m ON m.supply_type_key = v.payload_json ->> 'product_key'
WHERE v.notice_id = n.notice_id
  AND n.supply_type_mapping_id IS NULL;
