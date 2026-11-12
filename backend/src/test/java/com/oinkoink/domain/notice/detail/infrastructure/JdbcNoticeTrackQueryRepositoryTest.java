package com.oinkoink.domain.notice.detail.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.JudgmentVersion;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.PointsRule;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 가점 증빙 서류 이름 읽기(-275)와 판정에 쓰는 버전 값 읽기를 샘플 추출 JSON의 실제 적재 결과로 본다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class JdbcNoticeTrackQueryRepositoryTest {

    @Autowired
    private NoticeTrackQueryRepository trackQuery;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void docRequirementLabelsAreSourceLabels() {
        long jeju = jdbcClient.sql("""
                select nv.notice_version_id
                from housing.notice_version nv
                join housing.notice n on n.notice_id = nv.notice_id
                where n.service_notice_id = 'N-M08'
                """)
            .query(Long.class)
            .single();

        // 서류 요건 name은 추출이 만든 코드(subscription_account_rank_certificate)라 원문 이름을 쓴다
        assertThat(trackQuery.findDocRequirementLabels(jeju, 0, List.of("DR-M08-04", "DR-NONE")))
            .containsExactly(Map.entry("DR-M08-04", "청약통장 순위(가입) 확인서"));
        assertThat(trackQuery.findDocRequirementLabels(jeju, 1, List.of("DR-M08-04"))).isEmpty();
        assertThat(trackQuery.findDocRequirementLabels(jeju, 0, List.of())).isEmpty();

        assertThat(trackQuery.findPointsRules(jeju, 0, List.of("R-M08-11", "R-NONE")))
            .containsExactly(new PointsRule("R-M08-11", "1순위 경합 신청자", 3, null));
        assertThat(trackQuery.findPointsRules(jeju, 1, List.of("R-M08-11"))).isEmpty();
        assertThat(trackQuery.findPointsRules(jeju, 0, List.of())).isEmpty();
    }

    /** 판정 개방은 공급 유형 매핑 값이고, 매핑이 없는 공고는 닫힌 것으로 본다(-236) */
    @Test
    void judgmentVersionsReadMappingAndKeepRequestOrder() {
        OffsetDateTime openedAt = OffsetDateTime.parse("2026-10-26T09:00:00+09:00");
        jdbcClient.sql("""
                update housing.supply_type_mapping set judgment_enabled = true, judgment_enabled_at = :openedAt
                where supply_type_mapping_id =
                    (select supply_type_mapping_id from housing.notice where notice_id = 900001)
                """)
            .param("openedAt", openedAt)
            .update();
        jdbcClient.sql("update housing.notice set supply_type_mapping_id = null where notice_id = 900002").update();

        JudgmentVersion jeju = trackQuery.findJudgmentVersion("NV-M08-1").orElseThrow();
        assertThat(jeju.noticeId()).isEqualTo(900001L);
        assertThat(jeju.sourceNoticeVersionId()).isEqualTo("NV-M08-1");
        assertThat(jeju.judgmentEnabled()).isTrue();
        assertThat(jeju.judgmentEnabledAt()).isNotNull().isAtSameInstantAs(openedAt);
        assertThat(trackQuery.findJudgmentVersion("NV-NONE-1")).isEmpty();

        List<JudgmentVersion> versions = trackQuery.findJudgmentVersions(
            List.of("NV-SH428-1", "NV-NONE-1", "NV-M08-1", "NV-SH428-1"));
        assertThat(versions).extracting(JudgmentVersion::sourceNoticeVersionId)
            .containsExactly("NV-SH428-1", "NV-M08-1");
        assertThat(versions.getFirst().judgmentEnabled()).isFalse();
        assertThat(versions.getFirst().judgmentEnabledAt()).isNull();
        assertThat(trackQuery.findJudgmentVersions(List.of())).isEmpty();
    }
}
