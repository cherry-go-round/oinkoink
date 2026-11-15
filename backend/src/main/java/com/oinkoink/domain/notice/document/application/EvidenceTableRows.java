package com.oinkoink.domain.notice.document.application;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 같은 표의 표 전체와 그 표의 행이 근거 시트에 함께 나오지 않게 조항 id를 고른다(-694).
 *
 * <p>표는 표 조항({@code C-…-0031})과 행 조항({@code C-…-0031-r001})으로 저장된다. 표마다 표+일부 행이면 그 행만,
 * 표+모든 행이면 표만, 모든 행만이면 표 하나로 바꾼다. 일부 행만이면 그대로 둔다. 저장된 근거는 바꾸지 않는다.
 */
final class EvidenceTableRows {

    private static final Pattern TABLE_ROW_ID = Pattern.compile("^(.+)-r\\d+$");

    private EvidenceTableRows() {
    }

    /** 근거 조항 중 행 조항이 속한 표 조항 id. 처음 나온 순서다. */
    static Set<String> findTableClauseIds(List<String> clauseIds) {
        Set<String> tableIds = new LinkedHashSet<>();
        clauseIds.forEach(clauseId -> findTableClauseId(clauseId).ifPresent(tableIds::add));
        return tableIds;
    }

    /**
     * @param tableRowCounts 표 조항 id → 그 공고 버전의 행 조항 수
     * @return 바꾼 조항 id. 표로 바꿀 때는 그 표의 첫 행 자리에 둔다
     */
    static List<String> findDisplayClauseIds(List<String> clauseIds, Map<String, Integer> tableRowCounts) {
        List<String> distinctIds = clauseIds.stream().distinct().toList();
        Map<String, Integer> linkedRowCounts = new LinkedHashMap<>();
        distinctIds.forEach(clauseId -> findTableClauseId(clauseId)
            .ifPresent(tableId -> linkedRowCounts.merge(tableId, 1, Integer::sum)));

        Set<String> selected = new LinkedHashSet<>();
        for (String clauseId : distinctIds) {
            // 일부 행만 걸린 표는 표를 빼고 행만 남긴다. 행 수를 모르면 바꾸지 않는다
            boolean tableWithSomeRows = linkedRowCounts.containsKey(clauseId)
                && tableRowCounts.containsKey(clauseId)
                && !hasAllRows(clauseId, linkedRowCounts, tableRowCounts);
            // 모든 행이 걸린 표의 행은 표 하나로 바꾼다
            String shownId = findTableClauseId(clauseId)
                .filter(tableId -> hasAllRows(tableId, linkedRowCounts, tableRowCounts))
                .orElse(clauseId);
            if (!tableWithSomeRows) {
                selected.add(shownId);
            }
        }
        return List.copyOf(selected);
    }

    private static boolean hasAllRows(String tableId, Map<String, Integer> linkedRowCounts,
        Map<String, Integer> tableRowCounts) {
        Integer total = tableRowCounts.get(tableId);
        return total != null && total > 0 && linkedRowCounts.getOrDefault(tableId, 0) >= total;
    }

    private static Optional<String> findTableClauseId(String clauseId) {
        Matcher matcher = TABLE_ROW_ID.matcher(clauseId);
        return matcher.matches() ? Optional.of(matcher.group(1)) : Optional.empty();
    }
}
