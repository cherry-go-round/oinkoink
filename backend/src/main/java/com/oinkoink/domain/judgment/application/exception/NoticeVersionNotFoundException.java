package com.oinkoink.domain.judgment.application.exception;




/**
 * DB에 없는 공고 버전 id로 판정 결과를 물었다(-236). presentation에서 공통 오류 응답(-53)으로 변환한다.
 */
public class NoticeVersionNotFoundException extends RuntimeException {

    public NoticeVersionNotFoundException(String noticeVersionId) {
        super("공고 버전이 없습니다: " + noticeVersionId);
    }

}
