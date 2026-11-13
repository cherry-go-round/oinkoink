package com.oinkoink.domain.housingapplication.wishlist.infrastructure;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.infrastructure.JdbcApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.wishlist.application.HouseLikeQueryRepository;
import com.oinkoink.domain.housingapplication.wishlist.domain.LikedHouse;

/** {@link HouseLikeQueryRepository}의 SQL 구현(-534·-535). */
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

    @Override
    public Optional<LikedHouse> findSavedHouse(long memberId, long noticeId) {
        return jdbc.sql("""
                select recruit_unit_natural_key, house_type
                from housing.notice_house_like
                where member_id = :memberId and notice_id = :noticeId and saved_at is not null
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .query((rs, rowNum) -> new LikedHouse(rs.getString("recruit_unit_natural_key"), rs.getString("house_type")))
            .optional();
    }

    /** 공고 제목은 B2(`JdbcApplicationRecordQueryRepository`)와 같게 현재 버전 제목, 없으면 공고 제목이다. */
    @Override
    public List<StoredSavedHouse> findSavedHouses(long memberId) {
        return jdbc.sql("""
                select l.notice_id, n.service_notice_id, n.agency,
                       coalesce(v.payload_json ->> 'title', n.title) as title,
                       l.recruit_unit_natural_key, l.house_type, l.saved_at
                from housing.notice_house_like l
                join housing.notice n on n.notice_id = l.notice_id
                left join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
                where l.member_id = :memberId and l.saved_at is not null and n.hidden_at is null
                order by l.saved_at, l.notice_house_like_id
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> new StoredSavedHouse(
                rs.getLong("notice_id"),
                rs.getString("service_notice_id"),
                rs.getString("agency"),
                rs.getString("title"),
                new LikedHouse(rs.getString("recruit_unit_natural_key"), rs.getString("house_type")),
                rs.getObject("saved_at", OffsetDateTime.class)))
            .list();
    }
}
