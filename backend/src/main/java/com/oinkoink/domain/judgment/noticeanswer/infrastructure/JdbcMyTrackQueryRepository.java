package com.oinkoink.domain.judgment.noticeanswer.infrastructure;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackQueryRepository;

/** {@link MyTrackQueryRepository}의 SQL. 공고별 응답({@code notice_specific_response})을 읽기만 한다. */
@Repository
public class JdbcMyTrackQueryRepository implements MyTrackQueryRepository {

    private final JdbcClient jdbcClient;

    public JdbcMyTrackQueryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    @Override
    public Optional<String> findMyTrackId(long memberId, long noticeId) {
        return jdbcClient.sql("""
                select c.source_apply_track_id
                from housing.notice_specific_response r
                join housing.housing_application_category c on c.apply_track_id = r.apply_track_id
                where r.member_id = :memberId and r.notice_id = :noticeId
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .query(String.class)
            .optional();
    }

    @Override
    public Map<Long, String> findMyTrackIds(long memberId, List<Long> noticeIds) {
        if (noticeIds.isEmpty()) {
            return Map.of();
        }
        return jdbcClient.sql("""
                select r.notice_id, c.source_apply_track_id
                from housing.notice_specific_response r
                join housing.housing_application_category c on c.apply_track_id = r.apply_track_id
                where r.member_id = :memberId and r.notice_id in (:noticeIds)
                """)
            .param("memberId", memberId)
            .param("noticeIds", noticeIds)
            .query((rs, rowNum) -> Map.entry(rs.getLong("notice_id"), rs.getString("source_apply_track_id")))
            .list()
            .stream()
            .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }
}
