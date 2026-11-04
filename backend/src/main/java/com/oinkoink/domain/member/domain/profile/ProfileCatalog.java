package com.oinkoink.domain.member.domain.profile;

import static com.oinkoink.domain.member.domain.profile.ProfileValueType.BOOLEAN;
import static com.oinkoink.domain.member.domain.profile.ProfileValueType.CODES;
import static com.oinkoink.domain.member.domain.profile.ProfileValueType.COUNTS;
import static com.oinkoink.domain.member.domain.profile.ProfileValueType.DATE;
import static com.oinkoink.domain.member.domain.profile.ProfileValueType.DECIMAL;
import static com.oinkoink.domain.member.domain.profile.ProfileValueType.INTEGER;
import static com.oinkoink.domain.member.domain.profile.ProfileValueType.LONG;
import static com.oinkoink.domain.member.domain.profile.ProfileValueType.TEXT;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 저장하는 컬럼 카탈로그 항목(11/04 확정본의 본인 항목 114개). 이름·타입은 마이그레이션
 * {@code V202611041638__create_member_profile_tables.sql}과 같아야 하며 테스트가 대조한다.
 *
 * <p>온보딩 항목은 단계·넘어가기·허용 코드까지 정의한다. 추가 정보·체크리스트는 이름·타입만 두고
 * 질문·노출 조건은 추가 질문(-309)에서 더한다. 카탈로그 데이터 파일(-413)이 생기면 이 클래스를 그 파일로 바꾼다.
 * 자녀·세대원(children[]·household_members)은 {@code member_household_person} 행이라 여기 없다.
 */
public final class ProfileCatalog {

    /** 1-4-1 함께 등록된 관계 */
    public static final List<String> RELATIONS = List.of(
        "SPOUSE", "CHILD", "PARENT", "GRANDPARENT", "SPOUSE_PARENT_OR_GRANDPARENT", "GRANDCHILD", "OTHER");

    /** 1-4-2 관계별 인원의 키와 DB 칼럼. 배우자는 항상 1명이라, 자녀는 자녀 목록에서 세므로 묻지 않는다 */
    public static final Map<String, String> COUNT_COLUMNS = orderedMap(
        "PARENT", "parent_count",
        "GRANDPARENT", "grandparent_count",
        "SPOUSE_PARENT_OR_GRANDPARENT", "spouse_parent_or_grandparent_count",
        "GRANDCHILD", "grandchild_count");

    /** 7-1 복지 자격. 「해당 없음」은 빈 목록 + NOT_APPLICABLE */
    public static final List<String> WELFARE_QUALIFICATIONS = List.of(
        "LIVELIHOOD", "MEDICAL", "HOUSING", "EDUCATION", "NEAR_POOR", "SINGLE_PARENT", "OTHER");

    /** 7-2 등록 장애인 관계. 「없음」은 빈 목록 + ANSWERED */
    public static final List<String> DISABLED_RELATIONS = List.of(
        "SELF", "SPOUSE", "CHILD", "PARENT", "GRANDPARENT", "SPOUSE_PARENT_OR_GRANDPARENT", "GRANDCHILD");

    /** 온보딩 단계 수(1/8~8/8) */
    public static final int ONBOARDING_STEPS = 8;

    private static final List<ProfileField> FIELDS = buildFields();

    private static final Map<String, ProfileField> BY_KEY = indexByKey(FIELDS);

    private ProfileCatalog() {
    }

    public static List<ProfileField> findFields() {
        return FIELDS;
    }

    public static List<ProfileField> findFields(ProfileSection section) {
        return FIELDS.stream().filter(field -> field.section() == section).toList();
    }

    /** 온보딩 한 단계(1~8)의 항목. 화면 순서다 */
    public static List<ProfileField> findOnboardingFields(int step) {
        return FIELDS.stream().filter(field -> field.step() == step).toList();
    }

    public static Optional<ProfileField> findField(String key) {
        return Optional.ofNullable(BY_KEY.get(key));
    }

    public static ProfileField getField(String key) {
        return findField(key).orElseThrow(() -> new IllegalArgumentException("카탈로그에 없는 키: " + key));
    }

    private static List<ProfileField> buildFields() {
        List<ProfileField> fields = new ArrayList<>();
        // 넘어가기 ✕ = 「잘 모르겠어요」 링크가 없는 질문(온보딩 UX 최종안 기본 원칙)
        onboarding(fields, 1, "birth_date", DATE, false);
        onboarding(fields, 1, "residence_sido", TEXT, false);
        onboarding(fields, 1, "residence_sigungu", TEXT, false);
        onboarding(fields, 1, "residence_move_in_date", DATE, true);
        onboarding(fields, 1, "has_co_registered_members", BOOLEAN, true);
        fields.add(new ProfileField("co_registered_relations", ProfileSection.BASIC, CODES, 1, true, RELATIONS, false));
        onboarding(fields, 1, "co_registered_counts", COUNTS, true);
        onboarding(fields, 1, "is_household_head", BOOLEAN, true);
        onboarding(fields, 2, "is_university_student", BOOLEAN, false);
        onboarding(fields, 2, "is_job_seeker", BOOLEAN, false);
        onboarding(fields, 2, "graduation_date", DATE, true);
        onboarding(fields, 3, "is_married_or_engaged", BOOLEAN, false);
        onboarding(fields, 3, "marriage_date", DATE, true);
        onboarding(fields, 3, "is_engaged", BOOLEAN, true);
        onboarding(fields, 3, "spouse_has_income", BOOLEAN, true);
        amount(fields, 3, "spouse_monthly_income");
        onboarding(fields, 4, "has_children", BOOLEAN, false);
        onboarding(fields, 5, "owns_house", BOOLEAN, false);
        onboarding(fields, 5, "household_member_owns_house", BOOLEAN, true);
        amount(fields, 6, "applicant_monthly_income");
        amount(fields, 6, "applicant_total_assets");
        onboarding(fields, 6, "owns_car", BOOLEAN, false);
        amount(fields, 6, "applicant_car_value");
        fields.add(new ProfileField("welfare_qualifications", ProfileSection.BASIC, CODES, 7, true,
            WELFARE_QUALIFICATIONS, false));
        fields.add(new ProfileField("registered_disabled_relations", ProfileSection.BASIC, CODES, 7, true,
            DISABLED_RELATIONS, false));
        onboarding(fields, 8, "has_subscription_account", BOOLEAN, false);
        // 8-1-1은 칸별로 비울 수 있다(비운 칸만 UNKNOWN)
        onboarding(fields, 8, "subscription_join_date", DATE, true);
        onboarding(fields, 8, "subscription_payment_count", INTEGER, true);
        onboarding(fields, 8, "subscription_payment_amount", LONG, true);

        later(fields, ProfileSection.EXTRA,
            "residence_start_date", DATE, "sido_residence_start_date", DATE, "spouse_owns_house", BOOLEAN,
            "last_house_disposal_date", DATE, "senior_parent_support_start_date", DATE,
            "disability_severity", TEXT, "spouse_disability_type", TEXT,
            "university_location_sido", TEXT, "university_location_sigungu", TEXT,
            "parents_recipient_status", CODES, "parents_recipient_benefit_types", CODES,
            "parents_residence_sido", TEXT, "parents_residence_sigungu", TEXT,
            "spouse_subscription_payment_count", INTEGER, "spouse_residence_sigungu", TEXT,
            "spouse_workplace_sigungu", TEXT, "spouse_residence_start_date", DATE,
            "workplace_sido", TEXT, "workplace_sigungu", TEXT, "subscription_account_type", TEXT,
            "existing_same_type_contract_sigungu", TEXT, "last_national_rental_contract_date", DATE,
            "last_long_jeonse_contract_date", DATE, "last_gh_integrated_rental_contract_date", DATE,
            "rental_move_reason", TEXT, "long_jeonse_minus_exception", TEXT, "university_school_type", TEXT,
            "last_school_type", TEXT, "subscription_account_used_for_winning", BOOLEAN,
            // 2-4 원문·범위 검토 후 확정한 7개(11/04)
            "rent_to_income_ratio", DECIMAL, "dependent_siblings", INTEGER,
            "household_income_recognized_amount", LONG, "income_work_period", INTEGER,
            "parents_family_status", TEXT, "is_private_rental_lessee", BOOLEAN,
            "household_real_estate_value", LONG);

        later(fields, ProfileSection.CHECKLIST,
            "is_national_merit", BOOLEAN, "national_merit_category", TEXT, "national_merit_injury_grade", TEXT,
            "national_merit_mpva_rank", TEXT, "is_independence_merit", BOOLEAN, "is_returned_pow", BOOLEAN,
            "is_long_term_discharged_veteran", BOOLEAN, "is_injured_discharged_veteran", BOOLEAN,
            "is_comfort_woman_victim", BOOLEAN, "is_abductee_victim", BOOLEAN, "is_crime_victim", BOOLEAN,
            "is_sexual_violence_victim", BOOLEAN, "is_domestic_violence_victim", BOOLEAN,
            "is_child_welfare_facility_leaver", BOOLEAN, "child_welfare_facility_leave_date", DATE,
            "is_youth_welfare_facility_leaver", BOOLEAN, "youth_welfare_facility_stay_months", INTEGER,
            "is_child_headed_household", BOOLEAN, "is_foster_care_family", BOOLEAN,
            "is_grandparent_headed_family", BOOLEAN, "minor_head_exception_type", TEXT,
            "has_housing_vulnerable_certificate", BOOLEAN, "is_vinyl_house_resident", BOOLEAN,
            "non_housing_residence_type", TEXT, "vulnerable_housing_type", TEXT,
            "vulnerable_housing_start_date", DATE, "is_demolition_or_disaster_relocatee", BOOLEAN,
            "is_unlicensed_building_tenant_compensated", BOOLEAN, "is_permanent_rental_disqualified_leaver", BOOLEAN,
            "is_permanent_rental_need_recognized", BOOLEAN, "is_sme_worker", BOOLEAN,
            "is_sme_manufacturing_worker", BOOLEAN, "sme_employment_months", INTEGER,
            "has_sme_long_tenure_certificate", BOOLEAN, "is_non_regular_worker", BOOLEAN,
            "is_construction_worker_1yr", BOOLEAN, "construction_mutual_aid_period", INTEGER,
            "construction_daily_worker_insured_period", INTEGER, "is_artist", BOOLEAN,
            "is_germany_dispatched_worker", BOOLEAN, "is_coal_miner", BOOLEAN,
            "is_unemployment_benefit_eligible", BOOLEAN, "retirement_date", DATE,
            "is_severely_disabled_employment_act", BOOLEAN, "household_has_wheelchair_user", BOOLEAN,
            "resides_in_disability_facility", BOOLEAN, "long_term_care_grade", TEXT,
            "is_north_korean_defector", BOOLEAN, "is_long_term_overseas_korean_returnee", BOOLEAN);
        return List.copyOf(fields);
    }

    private static void onboarding(List<ProfileField> fields, int step, String key, ProfileValueType type,
        boolean skippable) {
        fields.add(new ProfileField(key, ProfileSection.BASIC, type, step, skippable, List.of(), false));
    }

    // 소득·자산·자동차가액: 넘어가기 가능, 입력일 칼럼이 있다
    private static void amount(List<ProfileField> fields, int step, String key) {
        fields.add(new ProfileField(key, ProfileSection.BASIC, LONG, step, true, List.of(), true));
    }

    // 키·타입 쌍을 차례로 받는다. 질문·노출 조건은 -309에서 정한다
    private static void later(List<ProfileField> fields, ProfileSection section, Object... keyTypePairs) {
        for (int i = 0; i < keyTypePairs.length; i += 2) {
            fields.add(new ProfileField((String) keyTypePairs[i], section, (ProfileValueType) keyTypePairs[i + 1],
                0, true, List.of(), false));
        }
    }

    private static Map<String, ProfileField> indexByKey(List<ProfileField> fields) {
        Map<String, ProfileField> byKey = new LinkedHashMap<>();
        fields.forEach(field -> byKey.put(field.key(), field));
        return Map.copyOf(byKey);
    }

    private static Map<String, String> orderedMap(String... keyValuePairs) {
        Map<String, String> map = new LinkedHashMap<>();
        for (int i = 0; i < keyValuePairs.length; i += 2) {
            map.put(keyValuePairs[i], keyValuePairs[i + 1]);
        }
        return Collections.unmodifiableMap(map);
    }
}
