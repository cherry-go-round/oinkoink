package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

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

import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 공고별 주택 찜 표(-533, ADR 0021)의 DB 제약. 같은 주택은 한 번만 찜하고, 공고마다 저장한 주택({@code saved_at})은 하나다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class NoticeHouseLikeMigrationTest {

    private static final String BANGHWA = "방화스카이포레|강서구";

    private static final String GANGDONG = "강동리엔파크 14단지|강동구";

    @Autowired
    private JdbcClient jdbcClient;

    private long memberId;

    private long noticeId;

    @BeforeEach
    void createMemberAndNotice() {
        memberId = createMember();
        noticeId = createNotice();
    }

    @Test
    void sameHouseIsLikedOnlyOnce() {
        like(memberId, noticeId, BANGHWA, "29");
        like(memberId, noticeId, BANGHWA, "36");

        assertThatThrownBy(() -> like(memberId, noticeId, BANGHWA, "29"))
            .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void otherMemberCanLikeSameHouse() {
        like(memberId, noticeId, BANGHWA, "29");

        like(createMember(), noticeId, BANGHWA, "29");

        assertThat(countLikes(noticeId)).isEqualTo(2);
    }

    @Test
    void onlyOneSavedHousePerNotice() {
        long saved = like(memberId, noticeId, BANGHWA, "29");
        long other = like(memberId, noticeId, GANGDONG, "36");
        save(saved);

        assertThatThrownBy(() -> save(other)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void savedHouseMovesWhenPreviousIsCleared() {
        long first = like(memberId, noticeId, BANGHWA, "29");
        long second = like(memberId, noticeId, GANGDONG, "36");
        save(first);

        jdbcClient.sql("update housing.notice_house_like set saved_at = null where notice_house_like_id = :id")
            .param("id", first).update();
        save(second);

        assertThat(countSaved(noticeId)).isEqualTo(1);
    }

    @Test
    void eachNoticeKeepsItsOwnSavedHouse() {
        long otherNoticeId = createNotice();
        save(like(memberId, noticeId, BANGHWA, "29"));

        save(like(memberId, otherNoticeId, BANGHWA, "29"));

        assertThat(countSaved(noticeId) + countSaved(otherNoticeId)).isEqualTo(2);
    }

    @Test
    void blankHouseKeysAreRejected() {
        assertThatThrownBy(() -> like(memberId, noticeId, " ", "29"))
            .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> like(memberId, noticeId, BANGHWA, ""))
            .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void likesAreDeletedWithMember() {
        save(like(memberId, noticeId, BANGHWA, "29"));
        like(memberId, noticeId, GANGDONG, "36");

        jdbcClient.sql("delete from housing.member where member_id = :id").param("id", memberId).update();

        assertThat(countLikes(noticeId)).isZero();
    }

    private long createMember() {
        return jdbcClient.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "house-like-" + UUID.randomUUID())
            .query(Long.class).single();
    }

    private long createNotice() {
        String sourceId = "house-like-" + UUID.randomUUID();
        return jdbcClient.sql("""
                insert into housing.notice (agency, original_source_notice_id, title, source_url, service_notice_id)
                values ('SH', :sourceId, '2026년 2차 행복주택', 'https://example.test', :sourceId)
                returning notice_id
                """)
            .param("sourceId", sourceId)
            .query(Long.class).single();
    }

    /** @return 새 찜 행 id */
    private long like(long likerId, long likedNoticeId, String unitKey, String houseType) {
        return jdbcClient.sql("""
                insert into housing.notice_house_like (member_id, notice_id, recruit_unit_natural_key, house_type)
                values (:memberId, :noticeId, :unitKey, :houseType) returning notice_house_like_id
                """)
            .param("memberId", likerId)
            .param("noticeId", likedNoticeId)
            .param("unitKey", unitKey)
            .param("houseType", houseType)
            .query(Long.class).single();
    }

    private void save(long likeId) {
        jdbcClient.sql("""
                update housing.notice_house_like set saved_at = clock_timestamp() where notice_house_like_id = :id
                """)
            .param("id", likeId).update();
    }

    private long countLikes(long likedNoticeId) {
        return jdbcClient.sql("select count(*) from housing.notice_house_like where notice_id = :id")
            .param("id", likedNoticeId).query(Long.class).single();
    }

    private long countSaved(long likedNoticeId) {
        return jdbcClient.sql("""
                select count(*) from housing.notice_house_like where notice_id = :id and saved_at is not null
                """)
            .param("id", likedNoticeId).query(Long.class).single();
    }
}
