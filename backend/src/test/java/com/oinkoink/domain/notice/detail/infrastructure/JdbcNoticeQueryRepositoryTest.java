package com.oinkoink.domain.notice.detail.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RankRule;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.WaitlistValidity;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * A14 {@code noticeFileId}(-552): 원래 PDF 공고문이 먼저이고, 없으면 보기용 PDF가 있는 HWP·HWPX 공고문이다.
 * 예비자 유지기간 영구(-497)는 {@code noLimit}으로 읽는다. 샘플 SH 행복주택 버전의 행을 테스트 안에서 바꿔 본다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class JdbcNoticeQueryRepositoryTest {

    private static final String CONVERTED = """
        {"converted_s3_key": "converted/SH/428/notice.pdf"}""";

    @Autowired
    private NoticeQueryRepository noticeQuery;

    @Autowired
    private JdbcClient jdbcClient;

    private long versionId;
    private String noticeDocumentId = "";

    @BeforeEach
    void findSampleNotice() {
        versionId = jdbcClient.sql("""
                select nv.notice_version_id
                from housing.notice_version nv
                join housing.notice n on n.notice_id = nv.notice_id
                where n.service_notice_id = 'N-SH428'
                """)
            .query(Long.class)
            .single();
        noticeDocumentId = jdbcClient.sql("""
                select source_document_id
                from housing.notice_document
                where notice_version_id = :versionId and document_kind = 'NOTICE'
                """)
            .param("versionId", versionId)
            .query(String.class)
            .single();
    }

    @Test
    void originalPdfComesBeforeConvertedHwp() {
        // 문서 id가 더 앞선 바꾼 HWP를 넣어도 원래 PDF가 먼저다
        // PostgreSQL은 OVERRIDING SYSTEM VALUE로 IDENTITY 값을 직접 지정할 수 있다.
        //noinspection SqlInsertIntoGeneratedColumn
        jdbcClient.sql("""
                insert into housing.notice_document (document_id, notice_version_id, document_kind, file_format,
                    source_url, s3_key, processing_status, source_document_id, payload_json)
                overriding system value
                values (1, :versionId, 'NOTICE', 'HWP', 'https://example.test/notice.hwp',
                    'raw/SH/428/notice.hwp', 'PARSED', 'DOC-converted-hwp', cast(:payload as jsonb))
                """)
            .param("versionId", versionId)
            .param("payload", CONVERTED)
            .update();

        assertThat(noticeQuery.findNoticeFileId(versionId)).contains(noticeDocumentId);
    }

    @Test
    void convertedHwpxIsUsedWhenNoOriginalPdf() {
        changeNoticeFormat("HWPX", CONVERTED);

        assertThat(noticeQuery.findNoticeFileId(versionId)).contains(noticeDocumentId);
    }

    @Test
    void hwpWithoutViewerPdfIsEmpty() {
        changeNoticeFormat("HWP", "{}");

        assertThat(noticeQuery.findNoticeFileId(versionId)).isEmpty();
    }

    @Test
    void waitlistWithoutPeriodIsReadAsNoLimit() {
        // -497 SH 행복 「예비입주자 유효기간은 영구」 → {"no_limit": true}
        int revision = jdbcClient.sql("""
                select rule_revision from housing.notice_version where notice_version_id = :versionId
                """)
            .param("versionId", versionId)
            .query(Integer.class)
            .single();
        // 차수 행은 추가만 된다(DB 트리거). 다음 차수를 하나 더해 본다
        jdbcClient.sql("""
                insert into housing.notice_revision (notice_version_id, rule_revision, processing_status,
                    extracted_at, supporting_objects_json)
                select notice_version_id, rule_revision + 1, processing_status, extracted_at,
                    jsonb_set(supporting_objects_json, '{selection_method,0,waitlist_validity}',
                        '{"no_limit": true}'::jsonb)
                from housing.notice_revision
                where notice_version_id = :versionId and rule_revision = :revision
                """)
            .param("versionId", versionId)
            .param("revision", revision)
            .update();

        assertThat(noticeQuery.findSelectionMethods(versionId, revision + 1).getFirst().waitlistValidity())
            .isEqualTo(new WaitlistValidity(null, null, null, true));
    }

    @Test
    void rankRulesCarryTheResidenceRegionsOfTheCondition() {
        // -672 SH 행복 1순위(R-SH428-17)는 서울·인천과 경기 시군구, 3순위(R-SH428-19)는 not 안에만 거주지 조건이 있다
        List<RankRule> rules = noticeQuery.findRankRules(versionId, 0);

        RankRule first = findRule(rules, "R-SH428-17");
        RankRule remainder = findRule(rules, "R-SH428-19");
        assertThat(first.residenceRegions()).startsWith("서울특별시", "인천광역시", "경기도 의정부시").doesNotHaveDuplicates();
        assertThat(first.residenceExcluded()).isFalse();
        assertThat(remainder.residenceRegions()).isEmpty();
        assertThat(remainder.residenceExcluded()).isTrue();
    }

    private static RankRule findRule(List<RankRule> rules, String conditionId) {
        return rules.stream().filter(rule -> rule.conditionId().equals(conditionId)).findFirst().orElseThrow();
    }

    private void changeNoticeFormat(String format, String payload) {
        jdbcClient.sql("""
                update housing.notice_document
                set file_format = :format, payload_json = cast(:payload as jsonb)
                where notice_version_id = :versionId and document_kind = 'NOTICE'
                """)
            .param("format", format)
            .param("payload", payload)
            .param("versionId", versionId)
            .update();
    }
}
