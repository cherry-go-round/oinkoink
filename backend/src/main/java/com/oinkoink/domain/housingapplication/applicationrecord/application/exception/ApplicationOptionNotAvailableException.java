package com.oinkoink.domain.housingapplication.applicationrecord.application.exception;



/**
 * 고른 신청 구분·선정순위가 공고 현재 버전에 없다(명세 B10 {@code OPTION_NOT_AVAILABLE}). 정정공고로 선택지가 바뀐 경우다.
 * presentation에서 409로 변환한다.
 */
public class ApplicationOptionNotAvailableException extends RuntimeException {

    public ApplicationOptionNotAvailableException(String noticeId, String field) {
        super("공고 현재 버전에 없는 선택지입니다: " + noticeId + " " + field);
    }
}
