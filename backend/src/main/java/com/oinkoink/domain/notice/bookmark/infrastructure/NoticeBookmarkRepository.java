package com.oinkoink.domain.notice.bookmark.infrastructure;

import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.notice.bookmark.domain.NoticeBookmark;

/** 북마크 저장 경계. 유일 제약과 ON CONFLICT가 동시 저장의 멱등성을 보장한다. */
@Repository
public class NoticeBookmarkRepository {
    private final JdbcClient jdbcClient;

    public NoticeBookmarkRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 숨긴 공고(-762)는 없는 공고와 같게 본다. */
    public boolean existsNotice(String noticeId) {
        return jdbcClient.sql("""
            select exists(select 1 from housing.notice where service_notice_id = :noticeId and hidden_at is null)
            """).param("noticeId", noticeId).query(Boolean.class).single();
    }

    public void save(NoticeBookmark bookmark) {
        jdbcClient.sql("""
            insert into housing.notice_bookmark(member_id, notice_id, created_at)
            select :memberId, n.notice_id, :createdAt from housing.notice n
            where n.service_notice_id = :noticeId and n.hidden_at is null
            on conflict (member_id, notice_id) do nothing
            """).param("memberId", bookmark.memberId()).param("noticeId", bookmark.noticeId())
            .param("createdAt", bookmark.createdAt()).update();
    }

    public Optional<NoticeBookmark> findByMemberAndNotice(long memberId, String noticeId) {
        return jdbcClient.sql("""
            select b.created_at from housing.notice_bookmark b
            join housing.notice n on n.notice_id = b.notice_id
            where b.member_id = :memberId and n.service_notice_id = :noticeId
            """).param("memberId", memberId).param("noticeId", noticeId)
            .query((rs, _) -> new NoticeBookmark(memberId, noticeId,
                Objects.requireNonNull(rs.getObject("created_at", OffsetDateTime.class)))).optional();
    }

    public void delete(NoticeBookmark bookmark) {
        jdbcClient.sql("""
            delete from housing.notice_bookmark b using housing.notice n
            where b.notice_id = n.notice_id and b.member_id = :memberId and n.service_notice_id = :noticeId
            """).param("memberId", bookmark.memberId()).param("noticeId", bookmark.noticeId()).update();
    }

    public Set<String> findBookmarkedNoticeIds(long memberId, List<String> noticeIds) {
        if (noticeIds.isEmpty()) {
            return Set.of();
        }
        return new HashSet<>(jdbcClient.sql("""
            select n.service_notice_id from housing.notice_bookmark b
            join housing.notice n on n.notice_id = b.notice_id
            where b.member_id = :memberId and n.service_notice_id in (:noticeIds)
            """).param("memberId", memberId).param("noticeIds", noticeIds)
            .query((rs, _) -> Objects.requireNonNull(rs.getString("service_notice_id"))).list());
    }

    public List<String> findNoticeIds(long memberId, int page, int size) {
        return jdbcClient.sql("""
            select n.service_notice_id from housing.notice_bookmark b
            join housing.notice n on n.notice_id = b.notice_id
            where b.member_id = :memberId and n.hidden_at is null
            order by b.created_at desc, b.notice_id desc
            limit :size offset :offset
            """).param("memberId", memberId).param("size", size).param("offset", (long) page * size)
            .query((rs, _) -> Objects.requireNonNull(rs.getString("service_notice_id"))).list();
    }

    public long count(long memberId) {
        return jdbcClient.sql("""
            select count(*) from housing.notice_bookmark b
            join housing.notice n on n.notice_id = b.notice_id
            where b.member_id = :memberId and n.hidden_at is null
            """).param("memberId", memberId).query(Long.class).single();
    }
}
