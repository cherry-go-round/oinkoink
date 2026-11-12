package com.oinkoink.domain.judgment.noticeanswer.application.exception;



/**
 * 고른 신청 구분 id가 공고의 어느 버전에도 없다(A6 -358). 명세 오류 코드를 늘리지 않으려고
 * presentation에서 {@code NOTICE_NOT_FOUND}(404)로 변환하고 메시지로만 구별한다.
 */
public class TrackNotFoundException extends RuntimeException {

    public TrackNotFoundException(String noticeId, String trackId) {
        super("공고에 없는 신청 구분입니다: " + noticeId + " " + trackId);
    }

}
