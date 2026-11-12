package com.oinkoink.domain.housingapplication.wishlist.domain;

/**
 * 찜하지 않은 주택을 저장하려 했다(명세 F4 {@code HOUSE_NOT_LIKED}). 저장한 주택은 늘 찜한 주택 중 하나다({@link NoticeHouseLikes}).
 * presentation에서 409로 변환한다.
 */
public class HouseNotLikedException extends RuntimeException {

    public HouseNotLikedException() {
        super("찜한 주택만 저장할 수 있습니다.");
    }
}
