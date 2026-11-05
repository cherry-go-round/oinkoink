-- 부모·배우자·세대원 소득·자산·자동차·주택 칸 (S15P31A303-456, 카탈로그 1.2.0) · PostgreSQL 18.x
-- 추가 질문 Q22의 답을 저장한다. 따로 사는 가족(같은 등본 「아니요」)은 세대원 행에 한 사람씩,
-- 같은 등본 부모·세대원(부모 제외)은 몇 분이든 합친 값을 회원 한 칸(co_registered_*)에 둔다.
-- 배우자는 행이 없어 본인 표 spouse_* 칸이다. 금액에는 온보딩 금액처럼 입력일(_as_of)을 둔다.
-- 새 칼럼만 더하고 기존 값은 바꾸지 않는다. 입력 버전도 올리지 않는다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md).

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

ALTER TABLE housing."member_household_person"
    ADD COLUMN "monthly_income" bigint,
    ADD COLUMN "monthly_income_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__monthly_income_state NOT NULL,
    ADD COLUMN "monthly_income_as_of" date,
    ADD COLUMN "total_assets" bigint,
    ADD COLUMN "total_assets_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__total_assets_state NOT NULL,
    ADD COLUMN "total_assets_as_of" date,
    ADD COLUMN "car_value" bigint,
    ADD COLUMN "car_value_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__car_value_state NOT NULL,
    ADD COLUMN "car_value_as_of" date,
    ADD COLUMN "owns_house" boolean,
    ADD COLUMN "owns_house_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mhp__owns_house_state NOT NULL;

ALTER TABLE housing."member_household_person"
    ADD CONSTRAINT ck_mhp__monthly_income_state CHECK (("monthly_income_state" = 'ANSWERED') = ("monthly_income" IS NOT NULL)),
    ADD CONSTRAINT ck_mhp__monthly_income_range CHECK ("monthly_income" >= 0),
    ADD CONSTRAINT ck_mhp__monthly_income_as_of CHECK (("monthly_income" IS NOT NULL) = ("monthly_income_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mhp__total_assets_state CHECK (("total_assets_state" = 'ANSWERED') = ("total_assets" IS NOT NULL)),
    ADD CONSTRAINT ck_mhp__total_assets_range CHECK ("total_assets" >= 0),
    ADD CONSTRAINT ck_mhp__total_assets_as_of CHECK (("total_assets" IS NOT NULL) = ("total_assets_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mhp__car_value_state CHECK (("car_value_state" = 'ANSWERED') = ("car_value" IS NOT NULL)),
    ADD CONSTRAINT ck_mhp__car_value_range CHECK ("car_value" >= 0),
    ADD CONSTRAINT ck_mhp__car_value_as_of CHECK (("car_value" IS NOT NULL) = ("car_value_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mhp__owns_house_state CHECK (("owns_house_state" = 'ANSWERED') = ("owns_house" IS NOT NULL)),
    ADD CONSTRAINT ck_mhp__member_only CHECK ("person_type" = 'MEMBER' OR ("monthly_income" IS NULL AND "total_assets" IS NULL AND "car_value" IS NULL AND "owns_house" IS NULL));

COMMENT ON COLUMN housing."member_household_person"."monthly_income" IS '세대원 세전 월평균 소득(원). 따로 사는 가족(같은 등본 「아니요」) 한 사람의 값. 추가 질문 Q22-1·Q22-8(household_members[].monthly_income). 같은 등본 행은 member_profile_extra의 co_registered_* 묶음 칸에 합쳐 받는다';

COMMENT ON COLUMN housing."member_household_person"."monthly_income_state" IS '세대원 세전 월평균 소득(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_household_person"."monthly_income_as_of" IS '세대원 세전 월평균 소득(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_household_person"."total_assets" IS '세대원 총자산(원). 따로 사는 가족(같은 등본 「아니요」) 한 사람의 값. 추가 질문 Q22-2·Q22-9(household_members[].total_assets)';

COMMENT ON COLUMN housing."member_household_person"."total_assets_state" IS '세대원 총자산(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_household_person"."total_assets_as_of" IS '세대원 총자산(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_household_person"."car_value" IS '세대원 자동차가액(원). 따로 사는 가족(같은 등본 「아니요」) 한 사람의 값. 추가 질문 Q22-3·Q22-10(household_members[].car_value). 여러 대면 가장 비싼 차 기준';

COMMENT ON COLUMN housing."member_household_person"."car_value_state" IS '세대원 자동차가액(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_household_person"."car_value_as_of" IS '세대원 자동차가액(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_household_person"."owns_house" IS '세대원 주택 소유 여부. 따로 사는 가족(같은 등본 「아니요」) 한 사람의 값. 추가 질문 Q22-4·Q22-11(household_members[].owns_house)';

COMMENT ON COLUMN housing."member_household_person"."owns_house_state" IS '세대원 주택 소유 여부의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mhp__monthly_income_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mhp__monthly_income_range ON housing."member_household_person" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mhp__monthly_income_as_of ON housing."member_household_person" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mhp__total_assets_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mhp__total_assets_range ON housing."member_household_person" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mhp__total_assets_as_of ON housing."member_household_person" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mhp__car_value_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mhp__car_value_range ON housing."member_household_person" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mhp__car_value_as_of ON housing."member_household_person" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mhp__owns_house_state ON housing."member_household_person" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mhp__member_only ON housing."member_household_person" IS '소득·자산·자동차·주택은 세대원(MEMBER) 행에만 저장한다. 자녀 행은 엔진이 태아 값을 채운다.';

ALTER TABLE housing."member_profile_extra"
    ADD COLUMN "spouse_total_assets" bigint,
    ADD COLUMN "spouse_total_assets_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__spouse_total_assets_state NOT NULL,
    ADD COLUMN "spouse_total_assets_as_of" date,
    ADD COLUMN "spouse_car_value" bigint,
    ADD COLUMN "spouse_car_value_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__spouse_car_value_state NOT NULL,
    ADD COLUMN "spouse_car_value_as_of" date,
    ADD COLUMN "co_registered_parents_monthly_income" bigint,
    ADD COLUMN "co_registered_parents_monthly_income_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__co_registered_parents_monthly_income_state NOT NULL,
    ADD COLUMN "co_registered_parents_monthly_income_as_of" date,
    ADD COLUMN "co_registered_parents_total_assets" bigint,
    ADD COLUMN "co_registered_parents_total_assets_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__co_registered_parents_total_assets_state NOT NULL,
    ADD COLUMN "co_registered_parents_total_assets_as_of" date,
    ADD COLUMN "co_registered_parents_car_value" bigint,
    ADD COLUMN "co_registered_parents_car_value_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__co_registered_parents_car_value_state NOT NULL,
    ADD COLUMN "co_registered_parents_car_value_as_of" date,
    ADD COLUMN "co_registered_parents_owns_house" boolean,
    ADD COLUMN "co_registered_parents_owns_house_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__co_registered_parents_owns_house_state NOT NULL,
    ADD COLUMN "co_registered_members_monthly_income" bigint,
    ADD COLUMN "co_registered_members_monthly_income_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__co_registered_members_monthly_income_state NOT NULL,
    ADD COLUMN "co_registered_members_monthly_income_as_of" date,
    ADD COLUMN "co_registered_members_total_assets" bigint,
    ADD COLUMN "co_registered_members_total_assets_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__co_registered_members_total_assets_state NOT NULL,
    ADD COLUMN "co_registered_members_total_assets_as_of" date,
    ADD COLUMN "co_registered_members_car_value" bigint,
    ADD COLUMN "co_registered_members_car_value_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__co_registered_members_car_value_state NOT NULL,
    ADD COLUMN "co_registered_members_car_value_as_of" date,
    ADD COLUMN "co_registered_members_owns_house" boolean,
    ADD COLUMN "co_registered_members_owns_house_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__co_registered_members_owns_house_state NOT NULL,
    ADD COLUMN "supported_ascendant_owns_house" boolean,
    ADD COLUMN "supported_ascendant_owns_house_state" housing.answer_state DEFAULT 'NOT_ANSWERED' CONSTRAINT nn_mpe__supported_ascendant_owns_house_state NOT NULL;

ALTER TABLE housing."member_profile_extra"
    ADD CONSTRAINT ck_mpe__spouse_total_assets_state CHECK (("spouse_total_assets_state" = 'ANSWERED') = ("spouse_total_assets" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__spouse_total_assets_range CHECK ("spouse_total_assets" >= 0),
    ADD CONSTRAINT ck_mpe__spouse_total_assets_as_of CHECK (("spouse_total_assets" IS NOT NULL) = ("spouse_total_assets_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__spouse_car_value_state CHECK (("spouse_car_value_state" = 'ANSWERED') = ("spouse_car_value" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__spouse_car_value_range CHECK ("spouse_car_value" >= 0),
    ADD CONSTRAINT ck_mpe__spouse_car_value_as_of CHECK (("spouse_car_value" IS NOT NULL) = ("spouse_car_value_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_parents_monthly_income_state CHECK (("co_registered_parents_monthly_income_state" = 'ANSWERED') = ("co_registered_parents_monthly_income" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_parents_monthly_income_range CHECK ("co_registered_parents_monthly_income" >= 0),
    ADD CONSTRAINT ck_mpe__co_registered_parents_monthly_income_as_of CHECK (("co_registered_parents_monthly_income" IS NOT NULL) = ("co_registered_parents_monthly_income_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_parents_total_assets_state CHECK (("co_registered_parents_total_assets_state" = 'ANSWERED') = ("co_registered_parents_total_assets" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_parents_total_assets_range CHECK ("co_registered_parents_total_assets" >= 0),
    ADD CONSTRAINT ck_mpe__co_registered_parents_total_assets_as_of CHECK (("co_registered_parents_total_assets" IS NOT NULL) = ("co_registered_parents_total_assets_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_parents_car_value_state CHECK (("co_registered_parents_car_value_state" = 'ANSWERED') = ("co_registered_parents_car_value" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_parents_car_value_range CHECK ("co_registered_parents_car_value" >= 0),
    ADD CONSTRAINT ck_mpe__co_registered_parents_car_value_as_of CHECK (("co_registered_parents_car_value" IS NOT NULL) = ("co_registered_parents_car_value_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_parents_owns_house_state CHECK (("co_registered_parents_owns_house_state" = 'ANSWERED') = ("co_registered_parents_owns_house" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_members_monthly_income_state CHECK (("co_registered_members_monthly_income_state" = 'ANSWERED') = ("co_registered_members_monthly_income" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_members_monthly_income_range CHECK ("co_registered_members_monthly_income" >= 0),
    ADD CONSTRAINT ck_mpe__co_registered_members_monthly_income_as_of CHECK (("co_registered_members_monthly_income" IS NOT NULL) = ("co_registered_members_monthly_income_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_members_total_assets_state CHECK (("co_registered_members_total_assets_state" = 'ANSWERED') = ("co_registered_members_total_assets" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_members_total_assets_range CHECK ("co_registered_members_total_assets" >= 0),
    ADD CONSTRAINT ck_mpe__co_registered_members_total_assets_as_of CHECK (("co_registered_members_total_assets" IS NOT NULL) = ("co_registered_members_total_assets_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_members_car_value_state CHECK (("co_registered_members_car_value_state" = 'ANSWERED') = ("co_registered_members_car_value" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_members_car_value_range CHECK ("co_registered_members_car_value" >= 0),
    ADD CONSTRAINT ck_mpe__co_registered_members_car_value_as_of CHECK (("co_registered_members_car_value" IS NOT NULL) = ("co_registered_members_car_value_as_of" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__co_registered_members_owns_house_state CHECK (("co_registered_members_owns_house_state" = 'ANSWERED') = ("co_registered_members_owns_house" IS NOT NULL)),
    ADD CONSTRAINT ck_mpe__supported_ascendant_owns_house_state CHECK (("supported_ascendant_owns_house_state" = 'ANSWERED') = ("supported_ascendant_owns_house" IS NOT NULL));

COMMENT ON COLUMN housing."member_profile_extra"."spouse_total_assets" IS '배우자 총자산(원). 추가 질문 Q22-6';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_total_assets_state" IS '배우자 총자산(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_total_assets_as_of" IS '배우자 총자산(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_car_value" IS '배우자 자동차가액(원). 추가 질문 Q22-7. Q22-7p 「배우자 자동차 유무」가 「아니요」면 NOT_APPLICABLE';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_car_value_state" IS '배우자 자동차가액(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."spouse_car_value_as_of" IS '배우자 자동차가액(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_monthly_income" IS '같은 등본 부모 세전 월평균 소득 합계(원). 같은 등본 부모(같은 등본 「예」인 PARENT 행) 몇 분이든 합친 값. 추가 질문 Q22-1';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_monthly_income_state" IS '같은 등본 부모 세전 월평균 소득 합계(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_monthly_income_as_of" IS '같은 등본 부모 세전 월평균 소득 합계(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_total_assets" IS '같은 등본 부모 총자산 합계(원). 같은 등본 부모(같은 등본 「예」인 PARENT 행) 몇 분이든 합친 값. 추가 질문 Q22-2';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_total_assets_state" IS '같은 등본 부모 총자산 합계(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_total_assets_as_of" IS '같은 등본 부모 총자산 합계(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_car_value" IS '같은 등본 부모 자동차가액(원). 같은 등본 부모(같은 등본 「예」인 PARENT 행) 몇 분이든 합친 값. 추가 질문 Q22-3. 여러 대면 가장 비싼 차 기준';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_car_value_state" IS '같은 등본 부모 자동차가액(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_car_value_as_of" IS '같은 등본 부모 자동차가액(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_owns_house" IS '같은 등본 부모 중 주택 소유자 있음. 같은 등본 부모(같은 등본 「예」인 PARENT 행) 몇 분이든 합친 값. 추가 질문 Q22-4. 온보딩 5-2가 「예」일 때만 묻는다';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_parents_owns_house_state" IS '같은 등본 부모 중 주택 소유자 있음의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_monthly_income" IS '같은 등본 세대원(부모 제외) 세전 월평균 소득 합계(원). 같은 등본 세대원 중 부모·배우자·자녀를 뺀 사람(조부모·배우자의 부모·조부모·손자녀) 몇 분이든 합친 값. 추가 질문 Q22-8';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_monthly_income_state" IS '같은 등본 세대원(부모 제외) 세전 월평균 소득 합계(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_monthly_income_as_of" IS '같은 등본 세대원(부모 제외) 세전 월평균 소득 합계(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_total_assets" IS '같은 등본 세대원(부모 제외) 총자산 합계(원). 같은 등본 세대원 중 부모·배우자·자녀를 뺀 사람(조부모·배우자의 부모·조부모·손자녀) 몇 분이든 합친 값. 추가 질문 Q22-9';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_total_assets_state" IS '같은 등본 세대원(부모 제외) 총자산 합계(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_total_assets_as_of" IS '같은 등본 세대원(부모 제외) 총자산 합계(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_car_value" IS '같은 등본 세대원(부모 제외) 자동차가액(원). 같은 등본 세대원 중 부모·배우자·자녀를 뺀 사람(조부모·배우자의 부모·조부모·손자녀) 몇 분이든 합친 값. 추가 질문 Q22-10. 여러 대면 가장 비싼 차 기준';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_car_value_state" IS '같은 등본 세대원(부모 제외) 자동차가액(원)의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_car_value_as_of" IS '같은 등본 세대원(부모 제외) 자동차가액(원)을(를) 입력한 날(한국 날짜). 판정 기준일 비교용';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_owns_house" IS '같은 등본 세대원(부모 제외) 중 주택 소유자 있음. 같은 등본 세대원 중 부모·배우자·자녀를 뺀 사람(조부모·배우자의 부모·조부모·손자녀) 몇 분이든 합친 값. 추가 질문 Q22-11. 온보딩 5-2가 「예」일 때만 묻는다';

COMMENT ON COLUMN housing."member_profile_extra"."co_registered_members_owns_house_state" IS '같은 등본 세대원(부모 제외) 중 주택 소유자 있음의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON COLUMN housing."member_profile_extra"."supported_ascendant_owns_house" IS '부양하는 직계존속과 그 배우자의 주택 소유 여부. 추가 질문 Q22-12. 한 분이라도 주택이 있으면 true. 직계존속의 배우자가 등본에 없어도 이 칸으로 받는다';

COMMENT ON COLUMN housing."member_profile_extra"."supported_ascendant_owns_house_state" IS '부양하는 직계존속과 그 배우자의 주택 소유 여부의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpe__spouse_total_assets_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__spouse_total_assets_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mpe__spouse_total_assets_as_of ON housing."member_profile_extra" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mpe__spouse_car_value_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__spouse_car_value_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mpe__spouse_car_value_as_of ON housing."member_profile_extra" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_monthly_income_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_monthly_income_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_monthly_income_as_of ON housing."member_profile_extra" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_total_assets_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_total_assets_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_total_assets_as_of ON housing."member_profile_extra" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_car_value_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_car_value_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_car_value_as_of ON housing."member_profile_extra" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_parents_owns_house_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_monthly_income_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_monthly_income_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_monthly_income_as_of ON housing."member_profile_extra" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_total_assets_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_total_assets_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_total_assets_as_of ON housing."member_profile_extra" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_car_value_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_car_value_range ON housing."member_profile_extra" IS '금액·횟수·기간에 음수를 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_car_value_as_of ON housing."member_profile_extra" IS '금액이 있을 때만 입력일이 있다.';

COMMENT ON CONSTRAINT ck_mpe__co_registered_members_owns_house_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';

COMMENT ON CONSTRAINT ck_mpe__supported_ascendant_owns_house_state ON housing."member_profile_extra" IS '값이 있으면 반드시 ANSWERED이고, ANSWERED이면 반드시 값이 있다.';
