package com.oinkoink.domain.preparation.domain;

import java.util.Collection;
import java.util.List;
import java.util.regex.Pattern;

import org.jspecify.annotations.Nullable;

/**
 * 서류 목록(10)의 출처별 묶음·결정·필요 이유 규칙(-187).
 *
 * <p>출처는 추출 계약의 {@code acquire_types} 6종이다. 공고의 「주민센터·정부24 발급」과 「학교 발급」은 추출에서
 * 구분되지 않아 {@code EXTERNAL_ISSUE} 한 묶음이다. 표시 이름은 FE가 정한다.
 */
public final class DocumentListRule {

    /** 판정 기록이 없거나 그 신청 구분의 서류 결과가 없어 모두 확인 필요로 내릴 때의 사유. */
    public static final String NOT_JUDGED = "NOT_JUDGED";

    /** 묶음 순서. 목록에 없는 코드는 맨 뒤다. */
    public static final List<String> ACQUIRE_TYPE_ORDER =
        List.of("NOTICE_FORM", "POST_FORM", "EXTERNAL_ISSUE", "MYMY", "ONLINE_SIGN", "SELF");

    private static final String MYMY = "MYMY";
    private static final String SPOUSE = "SPOUSE";
    private static final Pattern PERSON_ID = Pattern.compile("[1-9][0-9]{0,17}");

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

    /** 대상 한 명이라도 필요하면 필요, 아니면 한 명이라도 확인 필요면 확인 필요다(엔진의 {@code doc_state}와 같다). */
    public static DocumentDecision mergeDecisions(Collection<DocumentDecision> decisions) {
        if (decisions.contains(DocumentDecision.REQUIRED)) {
            return DocumentDecision.REQUIRED;
        }
        if (decisions.contains(DocumentDecision.CHECK_NEEDED)) {
            return DocumentDecision.CHECK_NEEDED;
        }
        return DocumentDecision.NOT_REQUIRED;
    }

    /**
     * 필요 이유 한 줄. 공고 원문의 조건 문구가 있으면 그대로 쓰고, 없으면 결정·사유별 안내 문구다.
     *
     * @param sourceText 추출한 원문 조건 문구({@code reason_text})
     * @param reason 판정 사유 코드. 필요·불필요는 보통 null이다
     */
    public static String describeReason(@Nullable String sourceText, DocumentDecision decision,
        @Nullable String reason) {
        if (sourceText != null && !sourceText.isBlank()) {
            return sourceText;
        }
        return switch (decision) {
            case REQUIRED -> "공고에서 제출하도록 한 서류예요.";
            case NOT_REQUIRED -> "내 정보로는 제출하지 않아도 되는 서류예요.";
            case CHECK_NEEDED -> switch (reason == null ? "" : reason) {
                case "INFO_MISSING" -> "필요한지 판단할 내 정보가 부족해요.";
                case "SELF_CHECK" -> "공고 조건에 해당하는지 직접 확인해 주세요.";
                case NOT_JUDGED -> "판정 결과가 없어 필요한지 확인해야 해요.";
                default -> "필요한지 공고문에서 확인해 주세요.";
            };
        };
    }

    /**
     * 판정 엔진의 {@code member_id}를 체크 대상 키로 바꾼다. null은 본인, {@code SPOUSE}는 배우자, 숫자는 세대원 행 id다.
     * 그 밖의 값(행이 없는 사람 {@code UNLISTED-…})은 「세대원 수만큼」 한 항목으로 묶는다.
     */
    public static DocumentTargetKey toTargetKey(@Nullable String judgedMemberId) {
        if (judgedMemberId == null) {
            return new DocumentTargetKey("SELF");
        }
        if (SPOUSE.equals(judgedMemberId)) {
            return new DocumentTargetKey(SPOUSE);
        }
        if (PERSON_ID.matcher(judgedMemberId).matches()) {
            return new DocumentTargetKey("PERSON:" + judgedMemberId);
        }
        return new DocumentTargetKey("HOUSEHOLD");
    }
}
