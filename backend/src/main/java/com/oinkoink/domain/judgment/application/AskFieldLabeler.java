package com.oinkoink.domain.judgment.application;

import java.util.Map;

import com.oinkoink.domain.judgment.infrastructure.client.dto.AskField;

/**
 * 물을 칸의 화면 이름(-280). 예: 부모(M1·M2)의 {@code monthly_income} → "부모 소득".
 *
 * <p>칸 이름은 AI 쪽 임시 칸 목록({@code ai/src/oinkoink_ai/extract/columns.py})의 뜻을 짧게 줄였다.
 * 사용자·프로필 칸 정의(U1)가 정해지면 그 이름으로 바꾼다. 목록에 없는 칸은 질문 문구, 그것도 없으면 칸 키를 쓴다.
 */
final class AskFieldLabeler {

    private static final Map<String, String> FIELDS = Map.ofEntries(
        Map.entry("birth_date", "생년월일"),
        Map.entry("residence_sido", "거주지"),
        Map.entry("residence_sigungu", "거주지"),
        Map.entry("residence_start_date", "전입일"),
        Map.entry("income_base_sido", "소득 근거지"),
        Map.entry("income_base_sigungu", "소득 근거지"),
        Map.entry("family_type", "가족 형태"),
        Map.entry("is_married", "혼인 여부"),
        Map.entry("marriage_date", "혼인신고일"),
        Map.entry("dual_income", "맞벌이 여부"),
        Map.entry("study_work_status", "학업·취업 상태"),
        Map.entry("school_sido", "학교 소재지"),
        Map.entry("school_sigungu", "학교 소재지"),
        Map.entry("graduation_or_dropout_date", "졸업·중퇴일"),
        Map.entry("has_children", "자녀 유무"),
        Map.entry("is_householder", "세대주 여부"),
        Map.entry("owns_house_self", "주택 소유 여부"),
        Map.entry("owns_house", "주택 소유 여부"),
        Map.entry("monthly_income", "소득"),
        Map.entry("total_asset", "자산"),
        Map.entry("car_value", "자동차가액"),
        Map.entry("is_basic_livelihood", "수급자 여부"),
        Map.entry("is_housing_benefit", "주거급여 수급자 여부"),
        Map.entry("is_education_benefit", "교육급여 수급자 여부"),
        Map.entry("is_near_poverty", "차상위계층 여부"),
        Map.entry("single_parent_certified", "한부모가족 증명"),
        Map.entry("is_disabled", "장애인 등록 여부"),
        Map.entry("subscription_payment_count", "청약통장 납입 회차"),
        Map.entry("alive", "생존 여부"),
        Map.entry("same_registry", "같은 등본 등재 여부"),
        Map.entry("parents_divorced", "부모 이혼 여부"),
        Map.entry("lived_with_before_split", "세대 분리 전 동거 여부"));

    private static final Map<String, String> RELATIONS = Map.of(
        "SELF", "본인",
        "SPOUSE", "배우자",
        "PARENT", "부모",
        "STEP_PARENT", "계부모",
        "CHILD", "자녀",
        "HOUSEHOLD_MEMBER", "세대원",
        "OTHER", "세대원");

    private AskFieldLabeler() {
    }

    /**
     * @param relations 판정 요청 세대원의 member_id → relation
     */
    static String label(AskField field, Map<String, String> relations) {
        String fieldLabel = field.field() == null ? null : FIELDS.get(field.field());
        if (fieldLabel == null) {
            if (field.question() != null && !field.question().isBlank()) {
                return field.question();
            }
            return field.field() == null ? field.kind() : field.field();
        }
        if (!"MEMBER_FIELD".equals(field.kind()) || field.memberId() == null) {
            return fieldLabel;
        }
        // 요청에 없는 세대원 id면 관계를 모른다. Map.of는 null 키 조회를 허용하지 않아 먼저 거른다
        String relation = relations.get(field.memberId());
        String relationLabel = relation == null ? "세대원" : RELATIONS.getOrDefault(relation, "세대원");
        return relationLabel + " " + fieldLabel;
    }

}
