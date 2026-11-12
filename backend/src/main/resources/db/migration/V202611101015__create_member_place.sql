-- 회원 장소 (S15P31A303-508) · PostgreSQL 18.x
-- 출퇴근 경로(A29)의 도착 장소. 회원이 직장·학교 등을 장소 검색으로 골라 저장한다(U6~U9, 회원당 5개).
-- 개인정보 수집·이용 동의의 선택 항목 「출퇴근 장소」다. 회원을 지우면 함께 지운다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 바꿀 것은 새 파일로 추가한다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

CREATE TABLE housing."member_place" (
    "place_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_member_place__place_id NOT NULL,
    "member_id" bigint CONSTRAINT nn_member_place__member_id NOT NULL,
    "label" varchar(10) CONSTRAINT nn_member_place__label NOT NULL,
    "name" varchar(50) CONSTRAINT nn_member_place__name NOT NULL,
    "address" text,
    "latitude" double precision CONSTRAINT nn_member_place__latitude NOT NULL,
    "longitude" double precision CONSTRAINT nn_member_place__longitude NOT NULL,
    "created_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_member_place__created_at NOT NULL,
    "updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_member_place__updated_at NOT NULL,
    CONSTRAINT pk_member_place PRIMARY KEY ("place_id"),
    CONSTRAINT fk_member_place__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE,
    CONSTRAINT uq_member_place__member_label UNIQUE ("member_id", "label"),
    CONSTRAINT ck_member_place__label_nonblank CHECK (btrim("label") <> ''),
    CONSTRAINT ck_member_place__name_nonblank CHECK (btrim("name") <> ''),
    CONSTRAINT ck_member_place__coordinates_range CHECK (
        "latitude" BETWEEN 33 AND 39 AND "longitude" BETWEEN 124 AND 132)
);

CREATE TRIGGER tr_member_place_touch BEFORE UPDATE ON housing."member_place"
    FOR EACH ROW EXECUTE FUNCTION housing.touch_updated_at();

COMMENT ON TABLE housing."member_place" IS '회원 장소 — 출퇴근 경로(A29)의 도착 장소. 회원이 직장·학교 등을 저장한다(회원당 5개, 개수는 backend가 지킨다). 개인정보 수집·이용 동의의 선택 항목이다.';

COMMENT ON CONSTRAINT pk_member_place ON housing."member_place" IS '장소를 내부 BIGINT place_id로 식별한다. API placeId는 이 값의 문자열이다.';

COMMENT ON CONSTRAINT fk_member_place__member ON housing."member_place" IS '장소를 저장한 회원. 회원을 지우면 장소도 지운다.';

COMMENT ON CONSTRAINT uq_member_place__member_label ON housing."member_place" IS '한 회원 안에서 칩 이름(label)은 겹치지 않는다.';

COMMENT ON CONSTRAINT ck_member_place__label_nonblank ON housing."member_place" IS '칩 이름은 비울 수 없다.';

COMMENT ON CONSTRAINT ck_member_place__name_nonblank ON housing."member_place" IS '장소 이름은 비울 수 없다.';

COMMENT ON CONSTRAINT ck_member_place__coordinates_range ON housing."member_place" IS '국내 범위(위도 33~39, 경도 124~132)의 WGS84 좌표만 받는다. 경로 제공사(TMAP)가 국내만 지원한다.';

COMMENT ON COLUMN housing."member_place"."place_id" IS '장소의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."member_place"."member_id" IS '장소를 저장한 회원의 내부 키. housing.member를 참조한다.';

COMMENT ON COLUMN housing."member_place"."label" IS '칩 이름(1~10자). 「직장」·「학교」 또는 회원이 쓴 이름.';

COMMENT ON COLUMN housing."member_place"."name" IS '장소 이름(1~50자). 장소 검색 결과의 이름.';

COMMENT ON COLUMN housing."member_place"."address" IS '도로명주소(없으면 지번). 표시용이며 경로 제공사에 보내지 않는다. 없으면 NULL.';

COMMENT ON COLUMN housing."member_place"."latitude" IS 'WGS84 위도. 경로를 찾을 때 이 좌표만 TMAP에 보낸다.';

COMMENT ON COLUMN housing."member_place"."longitude" IS 'WGS84 경도. 경로를 찾을 때 이 좌표만 TMAP에 보낸다.';

COMMENT ON COLUMN housing."member_place"."created_at" IS '장소를 저장한 시각. 목록은 이 순서다.';

COMMENT ON COLUMN housing."member_place"."updated_at" IS '장소를 마지막으로 바꾼 시각. 트리거가 채운다.';

COMMENT ON TRIGGER tr_member_place_touch ON housing."member_place" IS '행을 바꾸면 updated_at을 지금 시각으로 바꾼다.';

GRANT SELECT, INSERT, UPDATE, DELETE ON housing."member_place" TO backend;
