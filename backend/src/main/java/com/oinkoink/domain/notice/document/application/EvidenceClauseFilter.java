package com.oinkoink.domain.notice.document.application;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.EvidenceClause;

/**
 * 근거 시트에 보여 줄 조항을 고른다(-464). 제목뿐인 조항, 쪽이 넘어가며 갈린 표 행, 다른 근거에 통째로 들어 있는 조항을 빼고
 * 문서·쪽 순서로 놓는다. 저장된 근거는 바꾸지 않고, 조항을 모두 빼는 일은 없다. 관계가 적어 보이는 조항은 판단하지 않는다.
 */
final class EvidenceClauseFilter {

    private static final String SHEET_ROW_KIND = "SHEET_ROW";
    /** 이보다 짧은 글은 우연히 겹칠 수 있어 포함으로 보지 않는다. */
    private static final int MIN_CONTAINED_LENGTH = 20;
    /** 갈린 표 행은 앞 행 마지막 칸의 첫 부분이 뒤 행에 다시 나온다. */
    private static final int SPLIT_ROW_PREFIX_LENGTH = 30;
    private static final Pattern HTML_TAG = Pattern.compile("<[^>]+>");
    private static final Pattern IGNORED_MARKS = Pattern.compile("[\\s|*■□○●▪•·]+|-{2,}");
    private static final Pattern TABLE_ROW_ID = Pattern.compile("^(.+)-r(\\d+)$");

    private EvidenceClauseFilter() {
    }

    static List<EvidenceClause> findDisplayClauses(List<EvidenceClause> clauses) {
        List<EvidenceClause> sorted = sortByDocumentAndPage(clauses);
        List<EvidenceClause> withoutTitles = sorted.stream()
            .filter(clause -> !isTitleOnly(clause))
            .toList();
        if (withoutTitles.isEmpty()) {
            return sorted;
        }
        return removeContainedClauses(removeSplitRows(withoutTitles));
    }

    private static List<EvidenceClause> sortByDocumentAndPage(List<EvidenceClause> clauses) {
        Map<String, Integer> documentOrder = new HashMap<>();
        clauses.forEach(clause -> documentOrder.putIfAbsent(clause.document().fileId(), documentOrder.size()));
        return clauses.stream()
            .sorted(Comparator
                .comparing((EvidenceClause clause) -> documentOrder.get(clause.document().fileId()))
                .thenComparing(clause -> clause.locator().pageIndex(),
                    Comparator.nullsLast(Comparator.naturalOrder())))
            .toList();
    }

    private static boolean isTitleOnly(EvidenceClause clause) {
        if (isSheetRow(clause) || clause.sectionPath().isEmpty()) {
            return false;
        }
        String text = normalize(clause.quote());
        return !text.isEmpty() && text.equals(normalize(clause.sectionPath().getLast()));
    }

    /** 쪽이 넘어가며 갈린 같은 행은 내용이 많은 쪽만 남긴다. 같은 쪽의 이웃한 행은 서로 다른 행이라 그대로 둔다. */
    private static List<EvidenceClause> removeSplitRows(List<EvidenceClause> clauses) {
        List<EvidenceClause> kept = new ArrayList<>();
        for (EvidenceClause clause : clauses) {
            EvidenceClause previous = kept.isEmpty() ? null : kept.getLast();
            if (previous == null || !isSplitRow(previous, clause)) {
                kept.add(clause);
            } else if (normalize(clause.quote()).length() > normalize(previous.quote()).length()) {
                kept.set(kept.size() - 1, clause);
            }
        }
        return kept;
    }

    private static boolean isSplitRow(EvidenceClause first, EvidenceClause second) {
        Matcher firstId = TABLE_ROW_ID.matcher(first.clauseId());
        Matcher secondId = TABLE_ROW_ID.matcher(second.clauseId());
        if (!firstId.matches() || !secondId.matches() || !firstId.group(1).equals(secondId.group(1))
            || Integer.parseInt(secondId.group(2)) != Integer.parseInt(firstId.group(2)) + 1) {
            return false;
        }
        Integer firstPage = first.locator().pageIndex();
        Integer secondPage = second.locator().pageIndex();
        if (firstPage == null || secondPage == null || firstPage.equals(secondPage)) {
            return false;
        }
        String lastCell = normalize(first.quote().substring(first.quote().lastIndexOf('|') + 1));
        if (lastCell.length() < MIN_CONTAINED_LENGTH) {
            return false;
        }
        String prefix = lastCell.substring(0, Math.min(lastCell.length(), SPLIT_ROW_PREFIX_LENGTH));
        return normalize(second.quote()).contains(prefix);
    }

    private static List<EvidenceClause> removeContainedClauses(List<EvidenceClause> clauses) {
        List<String> texts = clauses.stream().map(clause -> normalize(clause.quote())).toList();
        List<EvidenceClause> kept = new ArrayList<>();
        for (int index = 0; index < clauses.size(); index++) {
            if (isSheetRow(clauses.get(index)) || !isContainedInOther(texts, index)) {
                kept.add(clauses.get(index));
            }
        }
        return kept;
    }

    private static boolean isContainedInOther(List<String> texts, int index) {
        String text = texts.get(index);
        if (text.length() < MIN_CONTAINED_LENGTH) {
            return false;
        }
        for (int other = 0; other < texts.size(); other++) {
            String otherText = texts.get(other);
            // 완전히 같은 글은 먼저 나온 조항만 남긴다
            boolean coveredByOther = otherText.equals(text) ? other < index
                : otherText.contains(text);
            if (other != index && coveredByOther) {
                return true;
            }
        }
        return false;
    }

    private static boolean isSheetRow(EvidenceClause clause) {
        return SHEET_ROW_KIND.equals(clause.locator().kind());
    }

    /** 비교할 때만 표 태그·공백·글머리표·구분선을 지운다. 응답의 인용문은 원문 그대로다. */
    private static String normalize(String text) {
        String withoutTags = HTML_TAG.matcher(text).replaceAll("");
        return IGNORED_MARKS.matcher(withoutTags).replaceAll("");
    }
}
