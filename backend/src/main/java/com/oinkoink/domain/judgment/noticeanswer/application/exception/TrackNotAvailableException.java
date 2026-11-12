package com.oinkoink.domain.judgment.noticeanswer.application.exception;



/**
 * 고른 신청 구분이 공고의 이전 버전에는 있었지만 지금 버전에는 없다(A6 -358, 명세 Reference · 오류 코드 {@code TRACK_NOT_AVAILABLE}).
 * presentation에서 409로 변환한다.
 */
public class TrackNotAvailableException extends RuntimeException {

    public TrackNotAvailableException(String noticeId, String trackId) {
        super("정정으로 없어진 신청 구분입니다: " + noticeId + " " + trackId);
    }

}
