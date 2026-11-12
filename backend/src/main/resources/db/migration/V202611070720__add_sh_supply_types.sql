-- SH 공급 유형 매핑 보완: 전세임대·매입임대·청년안심주택·재개발임대 8행과 매입임대 13 코드 (S15P31A303-307)
--
-- 2024-11~2026-11 SH 청약 게시판 목록을 주택임대 종류 필터 코드(splyTy)마다 확인했다(11/07).
-- - 매입임대 공고는 04 말고 13("도시형생활") 필터에만 올라오는 것이 있다(청년 매입임대 5건, 미리내집
--   신혼·신생아 매입임대Ⅱ, 장기미임대 매입임대). 13에는 원룸·협동조합주택 등이 섞여, 수집 쪽
--   (ai collect/products.py)이 13을 섞인 코드로 보고 제목에 상품명이 있을 때만 고른다.
-- - 20 전세임대·04 다자녀·기숙사형은 LH에 같은 상품 행이 있어 같은 법정 유형·틀로 넣는다.
-- - 10 청년안심주택(공공임대)은 공고문에 "공공임대주택으로서 민간이 건설하고 서울시와 SH가 매입하여
--   공급"하며 「매입임대주택 업무처리지침」을 따른다고 적혀 있어 매입임대로 둔다. 같은 단지의
--   공공지원민간임대분은 이 공고가 아니다.
-- - 재개발임대(02에 섞임, 23)는 도시정비법 임대라 LH 50년 공공임대와 같이 LEGACY_PUBLIC로 둔다.
-- - 희망하우징·보증금지원형 장기안심·공공원룸·공공·주거환경임대는 보류, 두레주택·협동조합주택·사회주택
--   등은 넣지 않는다(미분류로 남는다). 판정은 모두 닫힌 채(false)다.

UPDATE housing.supply_type_mapping
SET source_codes_json = '[{"splyTy": "04"}, {"splyTy": "13"}]'::jsonb
WHERE supply_type_key IN (
    'SH|PURCHASE|청년매입임대',
    'SH|PURCHASE|신혼부부매입임대',
    'SH|PURCHASE|신혼신생아매입임대Ⅰ',
    'SH|PURCHASE|신혼신생아매입임대Ⅱ'
);

INSERT INTO housing.supply_type_mapping
    (supply_type_key, agency, legal_type, supply_type_name, source_codes_json, display_type, supply_frame, judgment_enabled)
VALUES
    ('SH|JEONSE_LEASE|전세임대형든든주택', 'SH', 'JEONSE_LEASE', '전세임대형 든든주택',
        '[{"splyTy": "20"}]', 'JEONSE_LEASE', 'SEARCH', false),
    ('SH|JEONSE_LEASE|신혼신생아전세임대Ⅰ', 'SH', 'JEONSE_LEASE', '신혼·신생아 전세임대Ⅰ',
        '[{"splyTy": "20"}]', 'JEONSE_LEASE', 'SEARCH', false),
    ('SH|PURCHASE|다자녀매입임대', 'SH', 'PURCHASE', '다자녀 매입임대',
        '[{"splyTy": "04"}, {"splyTy": "13"}]', 'PURCHASE', 'UNIT', false),
    ('SH|PURCHASE|기숙사형청년주택', 'SH', 'PURCHASE', '기숙사형 청년주택',
        '[{"splyTy": "04"}, {"splyTy": "13"}]', 'PURCHASE', 'UNIT', false),
    ('SH|PURCHASE|장기미임대매입임대', 'SH', 'PURCHASE', '장기미임대 매입임대',
        '[{"splyTy": "04"}, {"splyTy": "13"}]', 'PURCHASE', 'UNIT', false),
    ('SH|PURCHASE|수요자맞춤형매입임대', 'SH', 'PURCHASE', '수요자맞춤형 매입임대',
        '[{"splyTy": "14"}]', 'PURCHASE', 'UNIT', false),
    ('SH|PURCHASE|청년안심주택', 'SH', 'PURCHASE', '청년안심주택',
        '[{"splyTy": "10"}]', 'PURCHASE', 'COMPLEX', false),
    ('SH|LEGACY_PUBLIC|재개발임대', 'SH', 'LEGACY_PUBLIC', '재개발임대',
        '[{"splyTy": "02"}, {"splyTy": "23"}]', 'PUBLIC', 'COMPLEX', false)
ON CONFLICT (supply_type_key) DO NOTHING;

-- 매핑이 비어 있는 공고를 공고 버전의 product_key로 연결한다(첫 시드 파일과 같다)
UPDATE housing.notice n
SET supply_type_mapping_id = m.supply_type_mapping_id
FROM housing.notice_version v
JOIN housing.supply_type_mapping m ON m.supply_type_key = v.payload_json ->> 'product_key'
WHERE v.notice_id = n.notice_id
  AND n.supply_type_mapping_id IS NULL;
