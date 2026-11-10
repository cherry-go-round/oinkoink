package com.oinkoink.domain.housingapplication.domain;

import java.util.List;
import java.util.Set;

import org.jspecify.annotations.Nullable;

/**
 * 서류 목록(10)의 출처별 묶음·결정·필요 이유 규칙(-187, -638).
 *
 * <p>출처는 추출 계약의 {@code acquire_types} 6종이다. 공고의 「주민센터·정부24 발급」과 「학교 발급」은 추출에서
 * 구분되지 않아 {@code EXTERNAL_ISSUE} 한 묶음이다. 표시 이름은 FE가 정한다.
 *
 * <p>필요 여부는 판정 기록이 아니라 추출의 서류 묶음({@code requirement_group})으로 정한다. 그래서 판정을 언제 했는지,
 * 했는지와 상관없이 같은 공고·신청 구분이면 같은 목록이다.
 */
public final class DocumentListRule {

    /** 묶음 순서. 목록에 없는 코드는 맨 뒤다. */
    public static final List<String> ACQUIRE_TYPE_ORDER =
        List.of("NOTICE_FORM", "POST_FORM", "EXTERNAL_ISSUE", "MYMY", "ONLINE_SIGN", "SELF");

    /**
     * 신청 구분의 신청자 모두가 내는 서류 묶음. 공통({@code COMMON}), 자격 증빙({@code ELIGIBILITY}, 신청 구분으로 이미 걸렀다),
     * 당첨 뒤({@code POST_SELECTION}, 단계로 이미 걸렀다). 나머지({@code EXTRA}·없음)는 해당자만 낸다.
     */
    private static final Set<String> REQUIRED_GROUPS = Set.of("COMMON", "ELIGIBILITY", "POST_SELECTION");

    private static final String MYMY = "MYMY";

    private DocumentListRule() {
    }

    /**
     * 서류 하나가 들어갈 묶음. MyMy는 대체 수단이라 다른 출처가 있으면 그 첫 출처에 넣고 MyMy 가능만 표시한다.
     * 출처가 비어 있으면(추출 계약상 없어야 한다) 본인 준비로 둔다.
     */
    public static String findGroup(List<String> acquireTypes) {
        return acquireTypes.stream()
            .filter(type -> !MYMY.equals(type))
            .findFirst()
            .orElse(acquireTypes.isEmpty() ? "SELF" : MYMY);
    }

    public static int findGroupOrder(String acquireType) {
        int index = ACQUIRE_TYPE_ORDER.indexOf(acquireType);
        return index < 0 ? ACQUIRE_TYPE_ORDER.size() : index;
    }

    /**
     * 서류 묶음으로 필수인지 해당자 서류인지 정한다.
     *
     * @param requirementGroup 추출의 서류 묶음({@code requirement_group}). 없으면 null이고 해당자 서류로 본다
     */
    public static DocumentDecision decide(@Nullable String requirementGroup) {
        return requirementGroup != null && REQUIRED_GROUPS.contains(requirementGroup)
            ? DocumentDecision.REQUIRED : DocumentDecision.CONDITIONAL;
    }

    /**
     * 필요 이유 한 줄. 공고 원문의 조건 문구가 있으면 그대로 쓰고, 없으면 결정별 안내 문구다.
     *
     * @param sourceText 추출한 원문 조건 문구({@code reason_text})
     */
    public static String describeReason(@Nullable String sourceText, DocumentDecision decision) {
        if (sourceText != null && !sourceText.isBlank()) {
            return sourceText;
        }
        return switch (decision) {
            case REQUIRED -> "공고에서 제출하도록 한 서류예요.";
            case CONDITIONAL -> "해당하는 경우에만 내는 서류예요. 공고문에서 조건을 확인해 주세요.";
        };
    }
}
