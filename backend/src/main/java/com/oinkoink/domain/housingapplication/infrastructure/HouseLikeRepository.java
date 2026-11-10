package com.oinkoink.domain.housingapplication.infrastructure;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.domain.LikedHouse;

/**
 * 공고별 주택 찜 저장(-534). 회원 × 공고 × 찜한 주택(이름표 × 주택형)에 한 행이다(표의 UNIQUE). 같은 주택을 다시 찜해도 행을
 * 바꾸지 않고, 없는 찜을 풀어도 아무 일이 없다(F2·F3 멱등). 찜을 풀면 그 행의 저장 표시({@code saved_at})도 함께 사라진다.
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
}
