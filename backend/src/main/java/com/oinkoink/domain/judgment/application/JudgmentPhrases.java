package com.oinkoink.domain.judgment.application;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * 02 경로 결과·공고 대표 값의 화면 문구 틀(-280). 사용자 요청 경로에서 LLM 없이 정해진 틀로만 만든다(-270 D18).
 *
 * <p>사유 문구는 U4 3절 「정보 입력 필요 / 확인 필요에 대한 사유」 표의 화면 표시값이다.
 */
final class JudgmentPhrases {

    private static final Map<String, String> REASONS = Map.ofEntries(
        Map.entry("FIELD_MISSING", "정보를 입력하면 확인할 수 있어요"),
        Map.entry("ANSWER_MISSING", "질문에 답하면 확인할 수 있어요"),
        Map.entry("HISTORY_NOT_SET", "신청 이력이 있는지 알려 주세요"),
        Map.entry("USER_UNKNOWN", "확인 후 입력해 주세요"),
        Map.entry("CLAUSE_CONFLICT", "공고문에 서로 다른 기준이 있어요"),
        Map.entry("CLAUSE_UNCERTAIN", "공고문 해석이 확실하지 않아 원문 확인이 필요해요"),
        Map.entry("REF_UNRESOLVED", "공고문의 별표·Q&A를 직접 확인해 주세요"),
        Map.entry("NO_EVIDENCE", "공고문에서 이 기준을 찾지 못했어요"),
        Map.entry("SCHEMA_INVALID", "이 조건은 자동으로 확인하지 못했어요"),
        Map.entry("UNSUPPORTED", "이 조건은 자동으로 확인하지 못했어요"),
        Map.entry("EXTERNAL_DEPENDENCY", "LH 심사 단계에서 확인되는 조건이에요"),
        Map.entry("BASE_DATE_UNKNOWN", "공고문에 기준일이 나와 있지 않아요"));

    private static final String UNKNOWN_REASON = "공고문 또는 기관 확인이 필요해요";

    private JudgmentPhrases() {
    }

    /** "지원 가능" 또는 "지원 가능 (3순위)" */
    static String eligible(Integer rank) {
        return rank == null ? "지원 가능" : "지원 가능 (" + rank + "순위)";
    }

    /** "추가 확인이 필요해요 (n)" */
    static String needsInput(int askCount) {
        return "추가 확인이 필요해요 (" + askCount + ")";
    }

    static String reviewReason(String reasonCode) {
        if (reasonCode == null) {
            return UNKNOWN_REASON;
        }
        return REASONS.getOrDefault(reasonCode, UNKNOWN_REASON);
    }

    /** 확정된 미충족 1줄. 사용자 값·기준값을 다 갖춘 재료가 드물어 공고 원문 표현(source_label)을 쓴다 */
    static String unmet(String conditionLabel) {
        return "충족하지 못한 조건: " + conditionLabel;
    }

    static String ineligible() {
        return "지원 불가";
    }

    /** "부모 소득을 입력하면 2순위 가능 여부 확인" */
    static String otherRankHint(List<String> fieldLabels, int rank) {
        String fields = String.join(", ", fieldLabels);
        return fields + objectParticle(fields) + " 입력하면 " + rank + "순위 가능 여부 확인";
    }

    /** 한 줄 요약과 다른 순위 안내를 잇는다 */
    static String headline(String summary, String otherRankHint) {
        return otherRankHint == null ? summary : summary + " · " + otherRankHint;
    }

    /** "10.20 공고 기준" */
    static String previousBasis(LocalDate noticeDate) {
        return String.format("%02d.%02d 공고 기준", noticeDate.getMonthValue(), noticeDate.getDayOfMonth());
    }

    /** 마지막 글자에 받침이 있으면 "을", 없으면 "를". 한글이 아니면 "을(를)" */
    static String objectParticle(String word) {
        if (word.isEmpty()) {
            return "을(를)";
        }
        char last = word.charAt(word.length() - 1);
        if (last < '가' || last > '힣') {
            return "을(를)";
        }
        return (last - '가') % 28 == 0 ? "를" : "을";
    }

}
