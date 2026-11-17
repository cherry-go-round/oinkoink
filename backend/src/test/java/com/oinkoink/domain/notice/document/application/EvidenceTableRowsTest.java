package com.oinkoink.domain.notice.document.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class EvidenceTableRowsTest {

    private static final Map<String, Integer> ROW_COUNTS = Map.of("C-0027", 5, "C-0030", 2);

    @Test
    void tableWithSomeRowsShowsOnlyThoseRows() {
        // 평가용 LH 공고: 표 5행 중 1행이 같은 규칙의 근거로 함께 걸렸다
        List<String> ids = List.of("C-0010", "C-0027", "C-0027-r003");

        assertThat(EvidenceTableRows.findDisplayClauseIds(ids, ROW_COUNTS))
            .containsExactly("C-0010", "C-0027-r003");
    }

    @Test
    void tableWithAllRowsShowsOnlyTable() {
        List<String> ids = List.of("C-0030-r001", "C-0030", "C-0030-r002");

        assertThat(EvidenceTableRows.findDisplayClauseIds(ids, ROW_COUNTS)).containsExactly("C-0030");
    }

    @Test
    void allRowsWithoutTableBecomeTableAtFirstRowPosition() {
        List<String> ids = List.of("C-0010", "C-0030-r001", "C-0011", "C-0030-r002");

        assertThat(EvidenceTableRows.findDisplayClauseIds(ids, ROW_COUNTS))
            .containsExactly("C-0010", "C-0030", "C-0011");
    }

    @Test
    void someRowsWithoutTableStayAndTablesAreJudgedSeparately() {
        List<String> ids = List.of("C-0027-r001", "C-0027-r002", "C-0030", "C-0030-r001", "C-0030-r002");

        assertThat(EvidenceTableRows.findDisplayClauseIds(ids, ROW_COUNTS))
            .containsExactly("C-0027-r001", "C-0027-r002", "C-0030");
    }

    @Test
    void tableAloneAndUnknownRowCountStay() {
        // 행 수를 모르면 바꾸지 않는다
        List<String> ids = List.of("C-0027", "C-0099-r001", "C-0099");

        assertThat(EvidenceTableRows.findDisplayClauseIds(ids, ROW_COUNTS))
            .containsExactly("C-0027", "C-0099-r001", "C-0099");
    }

    @Test
    void repeatedIdsAreCountedOnce() {
        List<String> ids = List.of("C-0030-r001", "C-0030-r001", "C-0030");

        assertThat(EvidenceTableRows.findDisplayClauseIds(ids, ROW_COUNTS)).containsExactly("C-0030-r001");
    }

    @Test
    void tableClauseIdsComeFromRowIds() {
        List<String> ids = List.of("C-0010", "C-0030-r002", "C-0027-r001", "C-0030-r001");

        assertThat(EvidenceTableRows.findTableClauseIds(ids)).containsExactly("C-0030", "C-0027");
    }
}
