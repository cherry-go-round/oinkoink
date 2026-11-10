package com.oinkoink.domain.housingapplication.infrastructure;

import java.time.OffsetDateTime;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.HouseLikeQueryRepository;
import com.oinkoink.domain.housingapplication.domain.LikedHouse;

/** {@link HouseLikeQueryRepository}의 SQL 구현(-534). */
@Repository
@Transactional(readOnly = true)
public class JdbcHouseLikeQueryRepository implements HouseLikeQueryRepository {
    private final JdbcClient jdbc;

    public JdbcHouseLikeQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<StoredLike> findLikes(long memberId, long noticeId) {
        return jdbc.sql("""
                select recruit_unit_natural_key, house_type, created_at, saved_at is not null as saved
                from housing.notice_house_like
                where member_id = :memberId and notice_id = :noticeId
                order by created_at, notice_house_like_id
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .query((rs, rowNum) -> new StoredLike(
                new LikedHouse(rs.getString("recruit_unit_natural_key"), rs.getString("house_type")),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getBoolean("saved")))
            .list();
    }
}
