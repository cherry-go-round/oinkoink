package com.oinkoink.domain.judgment.application;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

/**
 * DB에 없는 공고 버전 id로 판정 결과를 물었다(-236). 공통 오류 응답(-53)이 생기기 전까지 404 상태 코드만 준다.
 */
@ResponseStatus(HttpStatus.NOT_FOUND)
public class NoticeVersionNotFoundException extends RuntimeException {

    public NoticeVersionNotFoundException(String noticeVersionId) {
        super("공고 버전이 없습니다: " + noticeVersionId);
    }

}
