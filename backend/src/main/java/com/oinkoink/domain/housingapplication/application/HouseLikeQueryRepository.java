package com.oinkoink.domain.housingapplication.application;

import java.time.OffsetDateTime;
import java.util.List;

import com.oinkoink.domain.housingapplication.domain.LikedHouse;

/**
 * 공고별 주택 찜({@code housing.notice_house_like}, -533·-534) 읽기 계약. 저장은
 * {@code infrastructure.HouseLikeRepository}가 한다.
 */
public interface HouseLikeQueryRepository {

    /**
     * 회원이 한 공고에서 찜한 주택. 찜한 순서(오래된 것부터)다. 지금 공고에 남아 있는지는 따지지 않는다.
     *
     * @param noticeId 공고 내부 id({@code notice.notice_id})
     */
    List<StoredLike> findLikes(long memberId, long noticeId);

    /**
     * @param saved 이 공고의 저장한 주택({@code saved_at}이 있음)이면 true
     */
    record StoredLike(LikedHouse likedHouse, OffsetDateTime likedAt, boolean saved) {
    }
}
