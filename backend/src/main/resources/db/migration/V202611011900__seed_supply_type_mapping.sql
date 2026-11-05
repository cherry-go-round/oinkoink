-- 공급 유형 매핑 초기 분류표와 기존 공고 연결 (S15P31A303-297)
--
-- 3층 분류(법정 유형 / 표시 유형 / 상품, U3 3.2·3.3)의 상품 목록 초안이다. 행 하나가 상품 하나다.
-- supply_type_key = 기관|법정 유형|상품명 정규화(공백·가운뎃점·괄호를 뺀다). AI 추출 계약의
-- product_key와 같다. supply_type_name은 기관 표기에 가까운 이름이다.
--
-- display_type은 표시 유형 8개(NATIONAL·PERMANENT·HAPPY·INTEGRATED·PURCHASE·JEONSE_LEASE·
-- PUBLIC·LONG_JEONSE, U3 NTC-02, FE -196 임시 코드와 같음)다.
--
-- source_codes_json은 LH 분양임대공고 목록의 상위·세부 유형 코드다. 매입임대·전세임대·공공임대는
-- 여러 상품이 같은 코드라 코드만으로 나눌 수 없고, 수집 쪽이 제목 등으로 가른다(S15P31A303-294).
-- SH·GH 코드는 각 기관 수집기 이후에 채운다.
--
-- judgment_enabled는 모두 false다. 판정 정답 케이스는 손으로 만든 추출 샘플로 엔진 계산만
-- 확인하고, 실제 추출 규칙으로 판정을 대조한 상품은 아직 없다(S15P31A303-283). 판정을 여는
-- 상품은 대조 결과를 근거로 새 마이그레이션에서 켠다.

INSERT INTO housing.supply_type_mapping
    (supply_type_key, agency, legal_type, supply_type_name, source_codes_json, display_type, supply_frame, judgment_enabled)
VALUES
    -- LH 건설임대
    ('LH|NATIONAL|국민임대', 'LH', 'NATIONAL', '국민임대',
        '[{"UPP_AIS_TP_CD": "06", "AIS_TP_CD": "07"}]', 'NATIONAL', 'COMPLEX', false),
    ('LH|PERMANENT|영구임대', 'LH', 'PERMANENT', '영구임대',
        '[{"UPP_AIS_TP_CD": "06", "AIS_TP_CD": "09"}]', 'PERMANENT', 'COMPLEX', false),
    ('LH|HAPPY|행복주택', 'LH', 'HAPPY', '행복주택',
        '[{"UPP_AIS_TP_CD": "06", "AIS_TP_CD": "10"}]', 'HAPPY', 'COMPLEX', false),
    ('LH|HAPPY|행복주택신혼희망', 'LH', 'HAPPY', '행복주택(신혼희망)',
        '[{"UPP_AIS_TP_CD": "39", "AIS_TP_CD": "42"}]', 'HAPPY', 'COMPLEX', false),
    ('LH|INTEGRATED|통합공공임대', 'LH', 'INTEGRATED', '통합공공임대',
        '[{"UPP_AIS_TP_CD": "06", "AIS_TP_CD": "48"}]', 'INTEGRATED', 'COMPLEX', false),
    ('LH|SALE_CONVERSION|10년공공임대', 'LH', 'SALE_CONVERSION', '10년 공공임대',
        '[{"UPP_AIS_TP_CD": "06", "AIS_TP_CD": "08"}]', 'PUBLIC', 'COMPLEX', false),
    ('LH|LEGACY_PUBLIC|50년공공임대', 'LH', 'LEGACY_PUBLIC', '50년 공공임대',
        '[{"UPP_AIS_TP_CD": "06", "AIS_TP_CD": "08"}]', 'PUBLIC', 'COMPLEX', false),
    ('LH|SALE_CONVERSION|6년공공임대', 'LH', 'SALE_CONVERSION', '6년 공공임대',
        '[{"UPP_AIS_TP_CD": "06", "AIS_TP_CD": "52"}]', 'PUBLIC', 'COMPLEX', false),
    -- LH 매입임대
    ('LH|PURCHASE|일반매입임대', 'LH', 'PURCHASE', '일반 매입임대',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}]', 'PURCHASE', 'UNIT', false),
    ('LH|PURCHASE|청년매입임대', 'LH', 'PURCHASE', '청년 매입임대',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}]', 'PURCHASE', 'UNIT', false),
    ('LH|PURCHASE|신혼신생아매입임대Ⅰ', 'LH', 'PURCHASE', '신혼·신생아 매입임대Ⅰ',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}]', 'PURCHASE', 'UNIT', false),
    ('LH|PURCHASE|신혼신생아매입임대Ⅱ', 'LH', 'PURCHASE', '신혼·신생아 매입임대Ⅱ',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}]', 'PURCHASE', 'UNIT', false),
    ('LH|PURCHASE|다자녀매입임대', 'LH', 'PURCHASE', '다자녀 매입임대',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}]', 'PURCHASE', 'UNIT', false),
    ('LH|PURCHASE|고령자매입임대', 'LH', 'PURCHASE', '고령자 매입임대',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}]', 'PURCHASE', 'UNIT', false),
    ('LH|PURCHASE|기숙사형청년주택', 'LH', 'PURCHASE', '기숙사형 청년주택',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}]', 'PURCHASE', 'UNIT', false),
    ('LH|PURCHASE|든든전세주택', 'LH', 'PURCHASE', '든든전세주택',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}]', 'PURCHASE', 'UNIT', false),
    ('LH|PURCHASE|공공전세주택', 'LH', 'PURCHASE', '공공전세주택',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}]', 'PURCHASE', 'UNIT', false),
    -- LH 전세임대
    ('LH|JEONSE_LEASE|기존주택전세임대', 'LH', 'JEONSE_LEASE', '기존주택 전세임대',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "17"}]', 'JEONSE_LEASE', 'SEARCH', false),
    ('LH|JEONSE_LEASE|청년전세임대', 'LH', 'JEONSE_LEASE', '청년 전세임대',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "17"}]', 'JEONSE_LEASE', 'SEARCH', false),
    ('LH|JEONSE_LEASE|신혼신생아전세임대Ⅰ', 'LH', 'JEONSE_LEASE', '신혼·신생아 전세임대Ⅰ',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "17"}]', 'JEONSE_LEASE', 'SEARCH', false),
    ('LH|JEONSE_LEASE|신혼신생아전세임대Ⅱ', 'LH', 'JEONSE_LEASE', '신혼·신생아 전세임대Ⅱ',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "17"}]', 'JEONSE_LEASE', 'SEARCH', false),
    ('LH|JEONSE_LEASE|다자녀전세임대', 'LH', 'JEONSE_LEASE', '다자녀 전세임대',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "17"}]', 'JEONSE_LEASE', 'SEARCH', false),
    ('LH|JEONSE_LEASE|전세임대형든든주택', 'LH', 'JEONSE_LEASE', '전세임대형 든든주택',
        '[{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "17"}]', 'JEONSE_LEASE', 'SEARCH', false),
    -- SH (코드는 SH 수집기 이후)
    ('SH|HAPPY|행복주택', 'SH', 'HAPPY', '행복주택', '[]', 'HAPPY', 'COMPLEX', false),
    ('SH|NATIONAL|국민임대', 'SH', 'NATIONAL', '국민임대', '[]', 'NATIONAL', 'COMPLEX', false),
    ('SH|LONG_JEONSE|장기전세', 'SH', 'LONG_JEONSE', '장기전세', '[]', 'LONG_JEONSE', 'COMPLEX', false),
    ('SH|PURCHASE|청년매입임대', 'SH', 'PURCHASE', '청년 매입임대', '[]', 'PURCHASE', 'UNIT', false),
    ('SH|PURCHASE|신혼부부매입임대', 'SH', 'PURCHASE', '신혼부부 매입임대', '[]', 'PURCHASE', 'UNIT', false),
    -- GH (코드는 GH 수집기 이후)
    ('GH|HAPPY|경기행복주택', 'GH', 'HAPPY', '경기행복주택', '[]', 'HAPPY', 'COMPLEX', false),
    ('GH|NATIONAL|국민임대', 'GH', 'NATIONAL', '국민임대', '[]', 'NATIONAL', 'COMPLEX', false),
    ('GH|PERMANENT|영구임대', 'GH', 'PERMANENT', '영구임대', '[]', 'PERMANENT', 'COMPLEX', false),
    ('GH|LONG_JEONSE|장기전세', 'GH', 'LONG_JEONSE', '장기전세', '[]', 'LONG_JEONSE', 'COMPLEX', false),
    ('GH|INTEGRATED|통합공공임대', 'GH', 'INTEGRATED', '통합공공임대', '[]', 'INTEGRATED', 'COMPLEX', false)
ON CONFLICT (supply_type_key) DO NOTHING;

-- 매핑이 비어 있는 공고를 공고 버전의 product_key로 연결한다
UPDATE housing.notice n
SET supply_type_mapping_id = m.supply_type_mapping_id
FROM housing.notice_version v
JOIN housing.supply_type_mapping m ON m.supply_type_key = v.payload_json ->> 'product_key'
WHERE v.notice_id = n.notice_id
  AND n.supply_type_mapping_id IS NULL;
