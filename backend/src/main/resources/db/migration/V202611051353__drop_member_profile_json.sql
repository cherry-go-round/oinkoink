-- member.profile_json 제거 (S15P31A303-402) · PostgreSQL 18.x
-- 프로필은 회원 프로필 표(-281, ADR 0009)에 저장하고, 판정 요청도 그 표에서 만든다(-402). profile_json을 읽거나 쓰는 코드가 없다.
-- ADR 0009 「결과」대로 판정 입력 전환(-402)과 순서를 맞춰 지운다.
-- 회원 행 BEFORE UPDATE 트리거 함수(touch_profile_updated_at)가 profile_json을 읽으므로, 함수를 먼저 바꾼 뒤 칼럼을 지운다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 바꿀 것은 새 파일로 추가한다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

-- 회원 행을 직접 UPDATE할 때는 온보딩 완료 시각 변경만 프로필 변경으로 본다. 프로필 표가 바뀌면
-- 표의 AFTER 트리거가 회원 행을 갱신하고, 그때 이 함수는 중첩 단계(pg_trigger_depth() > 1)로 실행된다(-281과 같음).
CREATE OR REPLACE FUNCTION housing.touch_profile_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN
 IF NEW.profile_completed_at IS DISTINCT FROM OLD.profile_completed_at
    OR pg_trigger_depth() > 1 THEN
   NEW.profile_updated_at:=clock_timestamp();
 ELSE NEW.profile_updated_at:=OLD.profile_updated_at;
 END IF;
 RETURN NEW;
END $$;

COMMENT ON FUNCTION housing.touch_profile_updated_at() IS '온보딩 완료 시각이 실제 변경되었거나 프로필 표 트리거가 회원 행을 갱신할 때만 profile_updated_at을 갱신한다. 다른 회원 필드 변경과 임의 시각 재지정은 프로필 변경으로 취급하지 않는다.';

COMMENT ON TRIGGER tr_member_profile_touch ON housing."member" IS '온보딩 완료 시각이 실제 변경되었거나 프로필 표가 바뀐 경우에만 profile_updated_at을 갱신한다. 다른 회원 필드 변경과 임의 시각 재지정은 프로필 변경으로 취급하지 않는다.';

ALTER TABLE housing."member"
    DROP CONSTRAINT ck_member__profile_object,
    DROP CONSTRAINT ck_member__subjects_array,
    DROP CONSTRAINT ck_member__fact_items_array,
    DROP CONSTRAINT ck_member__facts_required_keys,
    DROP COLUMN "profile_json";
