package com.oinkoink.domain.housingapplication.wishlist.infrastructure;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.wishlist.domain.LikedHouse;

/**
 * 공고별 주택 찜·저장한 주택 저장(-534·-535). 회원 × 공고 × 찜한 주택(이름표 × 주택형)에 한 행이다(표의 UNIQUE). 같은 주택을
 * 다시 찜해도 행을 바꾸지 않고, 없는 찜을 풀어도 아무 일이 없다(F2·F3 멱등). 찜을 풀면 그 행의 저장 표시({@code saved_at})도 함께
 * 사라진다.
 */
@Repository
public class HouseLikeRepository {
    private final JdbcClient jdbc;

    public HouseLikeRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * @param noticeId 공고 내부 id
     */
    public void saveLike(long memberId, long noticeId, LikedHouse likedHouse) {
        jdbc.sql("""
                insert into housing.notice_house_like (member_id, notice_id, recruit_unit_natural_key, house_type)
                values (:memberId, :noticeId, :naturalKey, :houseType)
                on conflict (member_id, notice_id, recruit_unit_natural_key, house_type) do nothing
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .param("naturalKey", likedHouse.naturalKey())
            .param("houseType", likedHouse.houseType())
            .update();
    }

    /**
     * @param noticeId 공고 내부 id
     */
    public void deleteLike(long memberId, long noticeId, LikedHouse likedHouse) {
        jdbc.sql("""
                delete from housing.notice_house_like
                where member_id = :memberId and notice_id = :noticeId
                  and recruit_unit_natural_key = :naturalKey and house_type = :houseType
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .param("naturalKey", likedHouse.naturalKey())
            .param("houseType", likedHouse.houseType())
            .update();
    }

    /**
     * 공고의 저장한 주택을 이 찜한 주택으로 옮긴다(F4, -535). 공고마다 저장한 주택은 하나라(부분 유일 인덱스) 이전 저장을 먼저
     * 비우고 새 행에 저장 시각을 넣는다. 호출하는 쪽 트랜잭션 안에서 두 문장이 함께 반영된다.
     *
     * @param likedHouse 찜한 주택. 찜 행이 없으면 아무것도 저장하지 않는다(호출 전에 {@code NoticeHouseLikes}가 확인한다)
     */
    public void moveSavedHouse(long memberId, long noticeId, LikedHouse likedHouse) {
        clearSavedHouse(memberId, noticeId);
        jdbc.sql("""
                update housing.notice_house_like set saved_at = clock_timestamp()
                where member_id = :memberId and notice_id = :noticeId
                  and recruit_unit_natural_key = :naturalKey and house_type = :houseType
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .param("naturalKey", likedHouse.naturalKey())
            .param("houseType", likedHouse.houseType())
            .update();
    }

    /** 공고의 저장한 주택을 비운다(F5). 찜은 남는다. 저장한 주택이 없으면 아무 일이 없다 */
    public void clearSavedHouse(long memberId, long noticeId) {
        jdbc.sql("""
                update housing.notice_house_like set saved_at = null
                where member_id = :memberId and notice_id = :noticeId and saved_at is not null
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .update();
    }
}
