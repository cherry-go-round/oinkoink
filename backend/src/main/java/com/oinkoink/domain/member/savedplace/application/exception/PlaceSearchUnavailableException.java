package com.oinkoink.domain.member.savedplace.application.exception;

/**
 * 장소 검색을 하지 못했다(명세 U10 {@code PLACE_SEARCH_UNAVAILABLE}, -627). 검색 키가 없거나 카카오가 실패했다.
 * presentation에서 503으로 변환한다.
 */
public class PlaceSearchUnavailableException extends RuntimeException {

    public PlaceSearchUnavailableException(Throwable cause) {
        super("장소를 검색할 수 없습니다.", cause);
    }
}
