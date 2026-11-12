package com.oinkoink.domain.housingapplication.wishlist.application;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.wishlist.domain.LikedHouse;

/**
 * 공고별 주택 찜({@code housing.notice_house_like}, -533·-534·-535) 읽기 계약. 저장은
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
     * 회원이 한 공고에서 저장한 주택(화면 「저장됨」). 지금 공고에 남아 있는지는 따지지 않는다.
     *
     * @param noticeId 공고 내부 id
     */
    Optional<LikedHouse> findSavedHouse(long memberId, long noticeId);

    /**
     * 회원이 저장한 주택 전체(공고마다 하나). 저장한 순서(오래된 것부터)다. 지금 공고에 남아 있는지, 신청 기록이 있는지는 따지지
     * 않는다.
     */
    List<StoredSavedHouse> findSavedHouses(long memberId);

    /**
     * @param saved 이 공고의 저장한 주택({@code saved_at}이 있음)이면 true
     */
    record StoredLike(LikedHouse likedHouse, OffsetDateTime likedAt, boolean saved) {
    }

    /**
     * 저장한 주택과 그 공고의 표시 값.
     *
     * @param noticeId 공고 내부 id
     * @param serviceNoticeId 추출 계약의 공고 id(API의 {@code noticeId})
     * @param agency 공급기관. 모르면 null
     * @param title 공고 현재 버전 제목(B2와 같은 기준)
     */
    record StoredSavedHouse(
        long noticeId,
        String serviceNoticeId,
        @Nullable String agency,
        String title,
        LikedHouse likedHouse,
        OffsetDateTime savedAt) {
    }
}
