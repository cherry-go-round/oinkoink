package com.oinkoink.domain.judgment.assessment.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 직접 확인 조건 「해당 없음」 체크 표(-665, ADR 0026)의 DB 제약. 같은 회원·공고 버전·규칙은 한 줄이고, 회원을 지우면 함께 지워진다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class DirectCheckConfirmationMigrationTest {

    private static final String FOREIGNER_RULE = "R-b4fd83a5-B13-03";

    @Autowired
    private JdbcClient jdbcClient;

    private long memberId;

    private long noticeVersionId;

    @BeforeEach
    void createMemberAndNoticeVersion() {
        memberId = createMember();
        noticeVersionId = createNoticeVersion();
    }

    @Test
    void sameRuleIsCheckedOnlyOnce() {
        check(memberId, noticeVersionId, FOREIGNER_RULE);

        assertThatThrownBy(() -> check(memberId, noticeVersionId, FOREIGNER_RULE))
            .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void otherMemberOrVersionKeepsItsOwnCheck() {
        check(memberId, noticeVersionId, FOREIGNER_RULE);

        check(createMember(), noticeVersionId, FOREIGNER_RULE);
        check(memberId, createNoticeVersion(), FOREIGNER_RULE);

        assertThat(countChecks(FOREIGNER_RULE)).isEqualTo(3);
    }

    @Test
    void blankRuleIdIsRejected() {
        assertThatThrownBy(() -> check(memberId, noticeVersionId, " "))
            .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void checksAreDeletedWithMember() {
        check(memberId, noticeVersionId, FOREIGNER_RULE);

        jdbcClient.sql("delete from housing.member where member_id = :id").param("id", memberId).update();

        assertThat(countChecks(FOREIGNER_RULE)).isZero();
    }

    private long createMember() {
        return jdbcClient.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "direct-check-" + UUID.randomUUID())
            .query(Long.class).single();
    }

    private long createNoticeVersion() {
        String sourceId = "direct-check-" + UUID.randomUUID();
        long noticeId = jdbcClient.sql("""
                insert into housing.notice (agency, original_source_notice_id, title, source_url, service_notice_id)
                values ('LH', :sourceId, '2026년 청년 매입임대', 'https://example.test', :sourceId)
                returning notice_id
                """)
            .param("sourceId", sourceId)
            .query(Long.class).single();
        return jdbcClient.sql("""
                insert into housing.notice_version
                    (notice_id, version_no, source_notice_id, notice_date, notice_date_certainty, schema_version,
                     source_notice_version_id, collect_status, post_status)
                values (:noticeId, 1, :sourceId, date '2026-11-01', 'CONFIRMED', '1.5', :sourceId, 'COMPLETE', 'ACTIVE')
                returning notice_version_id
                """)
            .param("noticeId", noticeId)
            .param("sourceId", sourceId)
            .query(Long.class).single();
    }

    private void check(long checkerId, long versionId, String ruleId) {
        jdbcClient.sql("""
                insert into housing.direct_check_confirmation (member_id, notice_version_id, source_rule_id)
                values (:memberId, :noticeVersionId, :ruleId)
                """)
            .param("memberId", checkerId)
            .param("noticeVersionId", versionId)
            .param("ruleId", ruleId)
            .update();
    }

    private long countChecks(String ruleId) {
        return jdbcClient.sql("select count(*) from housing.direct_check_confirmation where source_rule_id = :ruleId")
            .param("ruleId", ruleId)
            .query(Long.class).single();
    }
}
