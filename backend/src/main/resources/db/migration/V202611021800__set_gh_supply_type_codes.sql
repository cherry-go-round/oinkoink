-- GH 공급 유형 코드 채우기 (S15P31A303-296)
--
-- GH 청약센터 목록은 행마다 유형 이름(data-bizTyNm)을 준다. 수집기(ai collect/gh.py)가 이 값을 목록 칸으로
-- 남기고, source_codes_json의 {"bizTyNm": …}가 그 값이다. 숫자 코드(data-bizTyCd)는 경쟁률 버튼이 있는
-- 행에만 있어 쓰지 않는다. 공공임대(10년 분양전환·일반매각)는 처리 여부를 정하지 않아 행을 더하지 않고,
-- 미분류로 남긴다. 판정은 모두 닫힌 채(false)다. GH 공고가 아직 DB에 없어 공고 연결은 하지 않는다.

UPDATE housing.supply_type_mapping m
SET source_codes_json = codes.source_codes_json::jsonb
FROM (VALUES
    ('GH|HAPPY|경기행복주택', '[{"bizTyNm": "행복주택"}]'),
    ('GH|NATIONAL|국민임대', '[{"bizTyNm": "국민임대"}]'),
    ('GH|PERMANENT|영구임대', '[{"bizTyNm": "영구임대"}]'),
    ('GH|LONG_JEONSE|장기전세', '[{"bizTyNm": "장기전세"}]'),
    ('GH|INTEGRATED|통합공공임대', '[{"bizTyNm": "통합공공임대"}]')
) AS codes(supply_type_key, source_codes_json)
WHERE m.supply_type_key = codes.supply_type_key;
