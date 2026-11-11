-- S15P31A303-629: 모집단위 지역이 모두 UNKNOWN이면 공고 단지 주소(notice_complex, 505)의 시·군·구로 잡는다.
-- 모집단위가 주택형(31A)이나 단지 이름뿐이면 연결이 UNKNOWN이 되어 공고 탐색 지역 필터에서 빠진다.
-- 조회(공고 목록·신청 기록 등)는 UNKNOWN 행이 하나라도 있으면 미확인으로 읽으므로 UNKNOWN 행을 단지 지역으로 바꾼다.
-- 모집단위와 단지는 이름이 달라 짝짓지 않는다. 단지가 여럿이면 단지들의 지역을 모든 모집단위에 잇는다.
-- 배치는 차수를 저장·연결한 뒤 단지를 따로 저장하므로 연결 함수 끝과 단지 저장 트리거 두 곳에서 부른다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

-- 단지 주소로 잡은 지역 코드로 그 차수 모집단위의 UNKNOWN 연결을 바꾼다. 잡힌 코드가 없으면 그대로 둔다.
-- 연결 함수가 「모집단위가 스스로 잡은 지역이 없음」을 확인하고 부른다. ai_worker에 DELETE가 없어 소유자 권한으로 돈다.
CREATE FUNCTION housing.link_unit_regions_from_complexes(p_version_id bigint, p_revision integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, housing AS $$
DECLARE codes varchar(5)[];
BEGIN
    SELECT array_agg(DISTINCT found.code) INTO codes
    FROM (SELECT coalesce(housing.find_region_code(c.road_address), housing.find_region_code(c.jibun_address),
                          housing.find_region_code(c.source_address)) AS code
          FROM housing.notice_complex c WHERE c.notice_version_id = p_version_id) found
    WHERE found.code IS NOT NULL;
    IF codes IS NULL THEN
        RETURN;
    END IF;
    DELETE FROM housing.recruitment_unit_region l USING housing.recruitment_unit u
    WHERE l.recruit_unit_id = u.recruit_unit_id AND l.region_scope = 'UNKNOWN'
        AND u.notice_version_id = p_version_id AND u.rule_revision = p_revision;
    INSERT INTO housing.recruitment_unit_region
    SELECT u.recruit_unit_id, code, 'REGIONAL'
    FROM housing.recruitment_unit u CROSS JOIN unnest(codes) code
    WHERE u.notice_version_id = p_version_id AND u.rule_revision = p_revision
    ON CONFLICT DO NOTHING;
END
$$;

-- V202611021250의 본문에 「모집단위가 스스로 잡은 지역이 없으면 단지 주소로」를 더한다.
-- 단지 대체로 생긴 REGIONAL 행은 모집단위 자신의 결과와 구별되지 않아 루프에서 직접 센다.
-- 그래서 같은 차수에 다시 불러도 같은 결과이고, 단지가 늘면 늘어난 단지의 지역이 더해진다.
CREATE OR REPLACE FUNCTION housing.link_recruitment_unit_regions(p_version_id bigint, p_revision integer) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, housing AS $$
DECLARE u record; address_text text; code varchar(5); structured_text text; known boolean := false;
BEGIN
    FOR u IN SELECT * FROM housing.recruitment_unit
             WHERE notice_version_id = p_version_id AND rule_revision = p_revision LOOP
        structured_text := concat_ws(' ', nullif(u.payload_json->>'sido',''),
            nullif(u.payload_json->>'sigungu',''), nullif(u.payload_json->>'gu',''));
        IF btrim(structured_text) = '전국' OR (btrim(structured_text) = ''
            AND btrim(u.name) IN ('전국', '전국 모집', '전국모집')) THEN
            INSERT INTO housing.recruitment_unit_region VALUES (u.recruit_unit_id, NULL, 'NATIONWIDE')
            ON CONFLICT DO NOTHING;
            known := true;
            CONTINUE;
        END IF;
        -- 개별 주택 주소가 있으면 시·도만 있는 모집단위보다 구체적인 주소를 사용한다.
        IF jsonb_array_length(u.houses_json) > 0 THEN
            FOR address_text IN SELECT h->>'address' FROM jsonb_array_elements(u.houses_json) h LOOP
                code := housing.find_region_code(address_text);
                INSERT INTO housing.recruitment_unit_region VALUES
                    (u.recruit_unit_id, code, CASE WHEN code IS NULL THEN 'UNKNOWN' ELSE 'REGIONAL' END)
                ON CONFLICT DO NOTHING;
                known := known OR code IS NOT NULL;
            END LOOP;
        ELSE
            code := housing.find_region_code(structured_text);
            IF code IS NOT NULL THEN
                INSERT INTO housing.recruitment_unit_region VALUES (u.recruit_unit_id, code, 'REGIONAL')
                ON CONFLICT DO NOTHING;
                known := true;
            ELSE
                -- 물색형의 "수도권(서울, 경기, 인천)"처럼 명시적으로 열거한 시·도만 연결한다.
                INSERT INTO housing.recruitment_unit_region
                SELECT DISTINCT u.recruit_unit_id, r.region_code, 'REGIONAL'
                FROM housing.region r CROSS JOIN LATERAL unnest(r.aliases) a(name)
                WHERE u.unit_kind = 'REGION' AND r.district_name IS NULL
                    AND a.name = ANY(regexp_split_to_array(u.name, '[[:space:],()/·]+'))
                ON CONFLICT DO NOTHING;
                IF FOUND THEN
                    known := true;
                END IF;
                IF NOT EXISTS (SELECT 1 FROM housing.recruitment_unit_region l
                               WHERE l.recruit_unit_id = u.recruit_unit_id AND l.region_scope = 'REGIONAL') THEN
                    INSERT INTO housing.recruitment_unit_region VALUES (u.recruit_unit_id, NULL, 'UNKNOWN')
                    ON CONFLICT DO NOTHING;
                END IF;
            END IF;
        END IF;
    END LOOP;
    IF NOT known THEN
        PERFORM housing.link_unit_regions_from_complexes(p_version_id, p_revision);
    END IF;
END
$$;

-- 단지는 차수 저장 뒤 한 행씩 따로 들어온다(ai worker/complexes.py). 단지마다 그 버전의 차수를 다시 연결한다.
-- 연결 함수는 추가만 하고(단지 대체 제외) 멱등이라 모집단위가 스스로 지역을 잡은 차수는 바뀌지 않는다.
CREATE FUNCTION housing.link_unit_regions_on_complex_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, housing AS $$
DECLARE rev integer;
BEGIN
    FOR rev IN SELECT DISTINCT rule_revision FROM housing.recruitment_unit
               WHERE notice_version_id = NEW.notice_version_id LOOP
        PERFORM housing.link_recruitment_unit_regions(NEW.notice_version_id, rev);
    END LOOP;
    RETURN NULL;
END
$$;

CREATE TRIGGER tg_notice_complex__link_unit_regions
AFTER INSERT OR UPDATE OF road_address, jibun_address, source_address ON housing.notice_complex
FOR EACH ROW EXECUTE FUNCTION housing.link_unit_regions_on_complex_change();

-- 이미 저장된 차수(현재 차수 포함) 중 단지가 있는 버전을 다시 연결한다.
DO $$ DECLARE rev record;
BEGIN
    FOR rev IN SELECT DISTINCT u.notice_version_id, u.rule_revision FROM housing.recruitment_unit u
               WHERE EXISTS (SELECT 1 FROM housing.notice_complex c WHERE c.notice_version_id = u.notice_version_id)
    LOOP
        PERFORM housing.link_recruitment_unit_regions(rev.notice_version_id, rev.rule_revision);
    END LOOP;
END $$;

-- 연결 함수(ai_worker 권한으로 돎)와 단지 저장 트리거가 부른다. backend·ai_api는 부르지 않는다.
REVOKE ALL ON FUNCTION housing.link_unit_regions_from_complexes(bigint, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION housing.link_unit_regions_from_complexes(bigint, integer) TO ai_worker;
REVOKE ALL ON FUNCTION housing.link_unit_regions_on_complex_change() FROM PUBLIC;
