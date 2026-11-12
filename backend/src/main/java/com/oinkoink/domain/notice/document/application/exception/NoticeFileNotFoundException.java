package com.oinkoink.domain.notice.document.application.exception;


/**
 * 없는 문서 id다(A9 -301). presentation에서 404 {@code FILE_NOT_FOUND}로 변환한다.
 */
public class NoticeFileNotFoundException extends RuntimeException {

    public NoticeFileNotFoundException(String fileId) {
        super("파일이 없습니다: " + fileId);
    }

}
