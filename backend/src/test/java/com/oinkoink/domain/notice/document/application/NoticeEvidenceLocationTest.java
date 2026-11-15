package com.oinkoink.domain.notice.document.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.EvidenceClause;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.Locator;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFile;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse.Item;

/**
 * 샘플에 없는 근거 위치·역할·이전 버전(-301): 표 행, 엑셀 행, 좌표 없는 쪽, 별표 문서, 인쇄 쪽 번호, 받지 않은 파일.
 */
class NoticeEvidenceLocationTest {

    private static final long OLD_VERSION = 10L;

    private final NoticeQueryRepository noticeQuery = mock(NoticeQueryRepository.class);
    private final NoticeEvidenceQueryRepository evidenceQuery = mock(NoticeEvidenceQueryRepository.class);
    private final NoticeEvidenceService service = new NoticeEvidenceService(noticeQuery,
        mock(NoticeTrackQueryRepository.class), evidenceQuery);

    @Test
    void locatorKindsBecomeSpecLocationsAndOldVersionIsPrevious() {
        when(noticeQuery.findVersion(OLD_VERSION)).thenReturn(Optional.of(version(OLD_VERSION)));
        when(noticeQuery.findCurrentVersion("N-1")).thenReturn(Optional.of(version(11L)));
        NoticeFile pdf = new NoticeFile("DOC-1", "APPENDIX", "PDF", null, "별표.pdf", "raw/a.pdf", null, "https://x");
        NoticeFile sheet = new NoticeFile("DOC-2", "HOUSE_LIST", "XLSX", "주택목록", "목록.xlsx", null, null,
            "https://y");
        List<String> ids = List.of("C-row", "C-sheet", "C-page");
        when(evidenceQuery.findClauses(OLD_VERSION, ids)).thenReturn(List.of(
            new EvidenceClause("C-row", pdf,
                new Locator("PDF_TABLE_ROW", 4, "22-23", List.of(0.1, 0.2, 0.9, 0.3), 1, 2, "WORDS", null),
                List.of("1 공급 대상", "가. 주택형"), "26A | 30호"),
            new EvidenceClause("C-sheet", sheet,
                new Locator("SHEET_ROW", null, null, null, null, 14, null, "공급단지"),
                List.of(), "단지: 화성동탄2 A4"),
            new EvidenceClause("C-page", pdf,
                new Locator("PDF_BLOCK", 7, null, null, null, null, null, null),
                List.of(), "쪽 전체")));

        EvidencesResponse response = service.createEvidences(OLD_VERSION, ids);
        Item row = response.items().getFirst();
        Item page = response.items().get(1);
        Item excel = response.items().getLast();

        assertThat(response.isPreviousNotice()).isTrue();
        assertThat(row.role()).isEqualTo("ANNEX");
        assertThat(row.pageLabel()).isEqualTo("22-23");
        assertThat(row.sectionLabel()).isEqualTo("가. 주택형");
        assertThat(row.location()).isEqualTo(new EvidencesResponse.Location("TABLE_ROW", 4, null,
            new EvidencesResponse.Table(1, 2, List.of(0.1, 0.2, 0.9, 0.3), "WORDS"), null));
        assertThat(excel.pageLabel()).isNull();
        assertThat(excel.location()).isEqualTo(new EvidencesResponse.Location("SHEET_ROW", null, null, null,
            new EvidencesResponse.Sheet("공급단지", 14, "단지: 화성동탄2 A4")));
        // 받지 않은 파일은 기관 원문으로 연다
        assertThat(excel.openAction()).isEqualTo("EXTERNAL_LINK");
        assertThat(page.pageLabel()).isEqualTo("8");
        assertThat(page.location().precision()).isEqualTo("PAGE");
    }

    @Test
    void tableWithSomeRowsShowsOnlyThoseRows() {
        // -694: 표 5행 중 1행이 같은 근거로 함께 걸리면 그 행만 보인다
        when(noticeQuery.findVersion(OLD_VERSION)).thenReturn(Optional.of(version(OLD_VERSION)));
        when(noticeQuery.findCurrentVersion("N-1")).thenReturn(Optional.of(version(OLD_VERSION)));
        when(evidenceQuery.countTableRows(OLD_VERSION, Set.of("C-0027")))
            .thenReturn(Map.of("C-0027", 5));
        NoticeFile pdf = new NoticeFile("DOC-1", "NOTICE", "PDF", null, "공고.pdf", "raw/a.pdf", null, "https://x");
        when(evidenceQuery.findClauses(OLD_VERSION, List.of("C-0027-r003"))).thenReturn(List.of(
            new EvidenceClause("C-0027-r003", pdf,
                new Locator("PDF_TABLE_ROW", 4, null, null, 1, 3, "WORDS", null), List.of(), "주택형: 26A | 30호")));

        EvidencesResponse response = service.createEvidences(OLD_VERSION, List.of("C-0027", "C-0027-r003"));

        assertThat(response.items()).extracting(Item::evidenceId).containsExactly("C-0027-r003");
    }

    private static NoticeVersion version(long id) {
        return new NoticeVersion(1L, "N-1", "https://example.test", id, "NV-" + id, 1, LocalDate.of(2026, 10, 2),
            0, "COMPLETE", "ACTIVE", "COMPLETE", "COMPLEX");
    }
}
