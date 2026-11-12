package com.oinkoink.domain.judgment.assessment.application.exception;



/**
 * 없는 공고 id로 판정을 물었다(-355, 명세 Reference · 오류 코드 {@code NOTICE_NOT_FOUND}). presentation에서 404로 변환한다.
 */
public class NoticeNotFoundException extends RuntimeException {

    public NoticeNotFoundException(String noticeId) {
        super("공고가 없습니다: " + noticeId);
    }

}
