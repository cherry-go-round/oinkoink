package com.oinkoink.domain.notice.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.application.NoticeTrackQueryRepository.PointsRule;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 가점 증빙 서류 이름 읽기(-275)를 샘플 추출 JSON의 실제 적재 결과로 본다.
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
}
