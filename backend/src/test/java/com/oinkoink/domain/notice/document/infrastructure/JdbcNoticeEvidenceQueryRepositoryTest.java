package com.oinkoink.domain.notice.document.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFile;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFloorPlan;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * A10 원문 파일 목록에서 평면도 이미지(-623)를 뺀다(-628). 픽스처 공고 버전 900001에는 공고문·Q&A 두 문서가 있다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class JdbcNoticeEvidenceQueryRepositoryTest {

    @Autowired
    private NoticeEvidenceQueryRepository query;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    @DisplayName("평면도 문서는 A10 목록에서 빠지고 문서 id·평면도 목록(A30)으로는 나온다")
    void floorPlanIsExcludedFromFileListButStillFound() {
        jdbcClient.sql("""
            insert into housing.notice_document (notice_version_id, document_kind, file_format, source_url,
                s3_key, content_hash, processing_status, source_document_id, payload_json)
            values (900001, 'OTHER', 'OTHER', 'https://apply.lh.or.kr/upload/Files/upload_dec/a.jpg',
                'raw/a.jpg', 'a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0', 'COLLECTED',
                'DOC-a0a0a0a0a0a0a0a0', '{"source_label": "31A.jpg", "source_category_label": "평면도",
                "house_type": "31A(청년)", "house_type_key": "31A",
                "collected_at": "2026-11-10T09:57:00+09:00"}'::jsonb)
            """).update();

        assertThat(query.findFiles(900001)).extracting(NoticeFile::fileId)
            .containsExactly("DOC-b40127b8ea0f0d07", "DOC-52279bd57fac9b00");
        assertThat(query.findFile("DOC-a0a0a0a0a0a0a0a0")).map(NoticeFile::objectKey).contains("raw/a.jpg");
        assertThat(query.findFloorPlans(900001)).containsExactly(new NoticeFloorPlan("DOC-a0a0a0a0a0a0a0a0", "31A.jpg",
            "raw/a.jpg", "https://apply.lh.or.kr/upload/Files/upload_dec/a.jpg", "31A(청년)", null, null, "31A"));
        assertThat(query.findFloorPlans(900002)).isEmpty();
    }

    @Test
    @DisplayName("표 조항마다 같은 공고 버전의 행 조항 수를 센다(-694)")
    void countTableRowsCountsRowClausesPerTable() {
        // 공개한 차수에는 조항을 더할 수 없어 공개하지 않은 차수 1에 넣는다
        jdbcClient.sql("""
            insert into housing.notice_revision (notice_version_id, rule_revision, processing_status, extracted_at,
                supporting_objects_json)
            values (900001, 1, 'COMPLETE', '2026-11-15T09:00:00+09:00', '{}'::jsonb)
            """).update();
        for (String clauseId : List.of("C-t-0031", "C-t-0031-r001", "C-t-0031-r002", "C-t-0031-r003",
            "C-t-0040-r001")) {
            jdbcClient.sql("""
                insert into housing.source_evidence (notice_version_id, document_id, source_clause_id,
                    clause_kind, source_text, text_hash, locator_json, payload_json, rule_revision)
                values (900001, 900001, :clauseId, 'DATA', '단지명: 창원 노산', 'hash',
                    '{"locator_kind": "PDF_TABLE_ROW", "page_index": 2}'::jsonb, '{}'::jsonb, 1)
                """).param("clauseId", clauseId).update();
        }

        assertThat(query.countTableRows(900001, List.of("C-t-0031", "C-t-0040", "C-b40127b8-0025")))
            .containsExactlyInAnyOrderEntriesOf(Map.of("C-t-0031", 3, "C-t-0040", 1));
        assertThat(query.countTableRows(900002, List.of("C-t-0031"))).isEmpty();
        assertThat(query.countTableRows(900001, List.of())).isEmpty();
    }
}
