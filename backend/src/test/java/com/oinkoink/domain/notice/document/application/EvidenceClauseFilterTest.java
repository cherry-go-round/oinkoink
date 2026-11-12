package com.oinkoink.domain.notice.document.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.EvidenceClause;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.Locator;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFile;

class EvidenceClauseFilterTest {

    private static final String SECTION = "■ 무주택세대구성원(세대에 속하는 사람 전체가 무주택인 세대의 구성원)";
    private static final String OWNERSHIP = "주택 또는 분양권등*을 소유하고 있지 아니할 것 * 분양권등이라 함은 주택을 공급받는 자로 선정된 지위";
    private static final NoticeFile NOTICE = file("DOC-1");

    @Test
    void gongjuHomelessRuleKeepsOneCardPerContent() {
        List<EvidenceClause> clauses = List.of(
            block("C-0028", 2, SECTION),
            row("C-0029-r001", 2, "무주택: 세대구성원 | " + OWNERSHIP + ": ▪ 세대구성원의 범위"),
            row("C-0029-r002", 3, OWNERSHIP + ": 세대구성원(자격검증대상) 비고 • 신청자 • 신청자의 배우자 포함되는 사람"),
            block("C-0031", 3, "|  | <table><tr><td>세대구성원(자격검증대상)</td><td>비고</td></tr>"
                + "<tr><td>• 신청자</td></tr><tr><td>• 신청자의 배우자</td><td>포함되는 사람</td></tr></table>\n------"),
            block("C-0032", 3, "※ 단, 세대구성원 중 시행령에 해당하는 자는 해당 세대구성원에서 제외되며, 입증서류를 제출합니다."));

        assertThat(clauseIds(EvidenceClauseFilter.findDisplayClauses(clauses)))
            .containsExactly("C-0029-r002", "C-0032");
    }

    @Test
    void titleOnlyClauseStaysWhenNothingElseRemains() {
        List<EvidenceClause> clauses = List.of(block("C-1", 2, SECTION));

        assertThat(clauseIds(EvidenceClauseFilter.findDisplayClauses(clauses))).containsExactly("C-1");
    }

    @Test
    void partlyOverlappingClausesBothStay() {
        List<EvidenceClause> clauses = List.of(
            block("C-1", 2, "주택 또는 분양권을 소유하고 있지 아니할 것 그리고 첫 번째 조건을 만족할 것"),
            block("C-2", 3, "주택 또는 분양권을 소유하고 있지 아니할 것 그리고 두 번째 조건을 만족할 것"));

        assertThat(clauseIds(EvidenceClauseFilter.findDisplayClauses(clauses))).containsExactly("C-1", "C-2");
    }

    @Test
    void identicalClausesKeepFirstOnly() {
        List<EvidenceClause> clauses = List.of(
            block("C-1", 2, "세대구성원 전원이 주택 또는 분양권을 소유하고 있지 아니할 것"),
            block("C-2", 3, "세대구성원 전원이 주택 또는 분양권을  소유하고 있지 아니할 것"));

        assertThat(clauseIds(EvidenceClauseFilter.findDisplayClauses(clauses))).containsExactly("C-1");
    }

    @Test
    void neighborRowsOnSamePageStaySeparate() {
        String shared = "해당 세대의 월평균 소득이 전년도 도시근로자 가구당 월평균 소득의 70퍼센트 이하인 사람";
        List<EvidenceClause> clauses = List.of(
            row("C-5-r001", 2, "3인 가구 | " + shared),
            row("C-5-r002", 2, "4인 가구 | " + shared + " 그리고 추가 기준"));

        assertThat(clauseIds(EvidenceClauseFilter.findDisplayClauses(clauses)))
            .containsExactly("C-5-r001", "C-5-r002");
    }

    @Test
    void clausesSortByDocumentThenPageAndKeepOrderWithinPage() {
        NoticeFile appendix = file("DOC-2");
        EvidenceClause sheetRow = new EvidenceClause("C-sheet", appendix,
            new Locator("SHEET_ROW", null, null, null, null, 3, null, "공급단지"), List.of(), "단지: 화성동탄 A4");
        List<EvidenceClause> clauses = List.of(
            block("C-page-5", 5, "다섯 번째 쪽의 내용이다"),
            sheetRow,
            block("C-page-2-b", 2, "두 번째 쪽의 나중 내용"),
            block("C-page-2-a", 2, "두 번째 쪽의 다른 내용"));

        assertThat(clauseIds(EvidenceClauseFilter.findDisplayClauses(clauses)))
            .containsExactly("C-page-2-b", "C-page-2-a", "C-page-5", "C-sheet");
    }

    @Test
    void sheetRowIsNeverRemoved() {
        EvidenceClause sheetRow = new EvidenceClause("C-sheet", NOTICE,
            new Locator("SHEET_ROW", null, null, null, null, 3, null, "공급단지"), List.of("단지: 화성동탄 A4 공급단지 목록"),
            "단지: 화성동탄 A4 공급단지 목록");
        List<EvidenceClause> clauses = List.of(
            block("C-1", 1, "단지: 화성동탄 A4 공급단지 목록과 호수 안내"),
            sheetRow);

        assertThat(clauseIds(EvidenceClauseFilter.findDisplayClauses(clauses))).containsExactly("C-1", "C-sheet");
    }

    private static List<String> clauseIds(List<EvidenceClause> clauses) {
        return clauses.stream().map(EvidenceClause::clauseId).toList();
    }

    private static EvidenceClause block(String clauseId, int pageIndex, String quote) {
        return new EvidenceClause(clauseId, NOTICE,
            new Locator("PDF_BLOCK", pageIndex, null, null, null, null, null, null), List.of("4. 신청자격", SECTION),
            quote);
    }

    private static EvidenceClause row(String clauseId, int pageIndex, String quote) {
        return new EvidenceClause(clauseId, NOTICE,
            new Locator("PDF_TABLE_ROW", pageIndex, null, null, 1, 1, "WORDS", null), List.of("4. 신청자격", SECTION),
            quote);
    }

    private static NoticeFile file(String fileId) {
        return new NoticeFile(fileId, "NOTICE", "PDF", null, fileId + ".pdf", "raw/a.pdf", null,
            "https://example.test");
    }
}
