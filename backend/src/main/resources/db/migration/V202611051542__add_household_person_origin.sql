-- 세대원 행 출처·순서 (S15P31A303-455, ADR 0011) · PostgreSQL 18.x
-- 온보딩 1-4-2 관계별 인원만큼 서버가 세대원(MEMBER) 행을 맞춘다. 그 행은 출처 ONBOARDING과 관계 안의 순서를 갖고,
-- 추가 질문의 「따로 사는 가족 추가」(A24)로 만든 행은 출처 MANUAL이다. 자녀(CHILD) 행은 출처·순서가 없다.
-- 이미 온보딩 인원을 답한 회원은 이 파일에서 행을 한 번 채운다. 입력 버전은 올리지 않는다(판정 재사용 키에 요청 본문이 들어가 재판정된다).
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md).

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

ALTER TABLE housing."member_household_person" ADD COLUMN "origin" varchar(16);

ALTER TABLE housing."member_household_person" ADD COLUMN "ordinal" integer;

-- 이 파일 전에 만든 세대원 행은 인원 맞추기가 건드리지 않도록 MANUAL로 둔다(만드는 코드가 없어 보통 0행)
UPDATE housing."member_household_person" SET "origin" = 'MANUAL' WHERE "person_type" = 'MEMBER';

ALTER TABLE housing."member_household_person"
    ADD CONSTRAINT ck_mhp__origin_values CHECK ("origin" IN ('ONBOARDING','MANUAL')),
    ADD CONSTRAINT ck_mhp__origin_by_type CHECK (("person_type" = 'MEMBER') = ("origin" IS NOT NULL)),
    ADD CONSTRAINT ck_mhp__ordinal_by_origin CHECK ((coalesce("origin", '') = 'ONBOARDING') = ("ordinal" IS NOT NULL)),
    ADD CONSTRAINT ck_mhp__ordinal_range CHECK ("ordinal" >= 1);

CREATE UNIQUE INDEX uq_mhp__onboarding_slot ON housing."member_household_person" ("member_id", "relation", "ordinal")
    WHERE "origin" = 'ONBOARDING';

COMMENT ON COLUMN housing."member_household_person"."origin" IS 'MEMBER 행을 만든 곳. ONBOARDING 온보딩 1-4-2 관계별 인원으로 서버가 만듦(인원을 바꾸면 맞춰짐), MANUAL 추가 질문의 「따로 사는 가족 추가」(A24). CHILD 행은 NULL이다.';

COMMENT ON COLUMN housing."member_household_person"."ordinal" IS 'ONBOARDING 행의 관계 안 순서(부모 1·부모 2의 1·2). 1부터 빈틈없이 두고 인원을 줄이면 뒤 번호부터 지운다. MANUAL·CHILD 행은 NULL이다.';

COMMENT ON COLUMN housing."member_household_person"."person_type" IS '행 종류. CHILD 자녀(온보딩 4-1-1, 태아 포함), MEMBER 세대원(온보딩 인원으로 만든 행과 추가 질문에서 더한 따로 사는 가족, origin으로 구분). JPA @DiscriminatorColumn과 이름·값이 같다.';

COMMENT ON CONSTRAINT ck_mhp__origin_values ON housing."member_household_person" IS '세대원 행 출처는 ONBOARDING·MANUAL만 저장한다.';

COMMENT ON CONSTRAINT ck_mhp__origin_by_type ON housing."member_household_person" IS 'MEMBER 행만 출처가 있고 CHILD 행은 출처가 없다.';

COMMENT ON CONSTRAINT ck_mhp__ordinal_by_origin ON housing."member_household_person" IS 'ONBOARDING 행만 관계 안 순서가 있다.';

COMMENT ON CONSTRAINT ck_mhp__ordinal_range ON housing."member_household_person" IS '관계 안 순서는 1부터 센다.';

COMMENT ON INDEX housing.uq_mhp__onboarding_slot IS '한 회원의 같은 관계·같은 순서의 ONBOARDING 행은 하나다. 인원 맞추기가 같은 칸을 두 번 만들지 못하게 한다.';

-- 이미 인원을 답한 회원의 ONBOARDING 행을 채운다. 1-4가 「본인 등본에 함께 등록된 사람」을 물었으므로 같은 등본은 ANSWERED 예다
INSERT INTO housing."member_household_person"
    ("member_id", "person_type", "relation", "origin", "ordinal", "is_resident_together", "is_resident_together_state")
SELECT b."member_id", 'MEMBER', counts.relation, 'ONBOARDING', slot.ordinal, true, 'ANSWERED'
FROM housing."member_profile_basic" b
CROSS JOIN LATERAL (VALUES
    ('PARENT', b."parent_count"),
    ('GRANDPARENT', b."grandparent_count"),
    ('SPOUSE_PARENT_OR_GRANDPARENT', b."spouse_parent_or_grandparent_count"),
    ('GRANDCHILD', b."grandchild_count")) AS counts(relation, people)
CROSS JOIN LATERAL generate_series(1, coalesce(counts.people, 0)) AS slot(ordinal)
WHERE b."co_registered_counts_state" = 'ANSWERED'
ORDER BY b."member_id", counts.relation, slot.ordinal;
