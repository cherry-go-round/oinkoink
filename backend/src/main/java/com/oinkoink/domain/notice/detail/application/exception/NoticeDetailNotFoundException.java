package com.oinkoink.domain.notice.detail.application.exception;


/**
 * 공고 상세(A14~A17)에서 없는 공고 id다(명세 Reference · 오류 코드 {@code NOTICE_NOT_FOUND}).
 * presentation에서 404로 변환한다.
 */
public class NoticeDetailNotFoundException extends RuntimeException {

    public NoticeDetailNotFoundException(String noticeId) {
        super("공고가 없습니다: " + noticeId);
    }

}
