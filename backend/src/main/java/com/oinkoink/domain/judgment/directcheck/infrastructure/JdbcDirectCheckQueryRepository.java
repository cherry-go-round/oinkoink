package com.oinkoink.domain.judgment.directcheck.infrastructure;

import java.util.HashSet;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.judgment.directcheck.application.DirectCheckQueryRepository;

/** {@link DirectCheckQueryRepository}의 SQL. 직접 확인 체크 표({@code direct_check_confirmation})를 읽기만 한다. */
@Repository
public class JdbcDirectCheckQueryRepository implements DirectCheckQueryRepository {

    private final JdbcClient jdbcClient;

    public JdbcDirectCheckQueryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    @Override
    public Set<String> findCheckedRuleIds(long memberId, long noticeVersionId) {
        return new HashSet<>(jdbcClient.sql("""
                select source_rule_id
                from housing.direct_check_confirmation
                where member_id = :memberId and notice_version_id = :noticeVersionId
                """)
            .param("memberId", memberId)
            .param("noticeVersionId", noticeVersionId)
            .query(String.class)
            .list());
    }
}
