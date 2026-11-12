package com.oinkoink.domain.judgment.assessment.infrastructure.client;

/**
 * 판정 API 응답을 받지 못한 까닭.
 */
public enum RequestFailureReason {
    /** 연결하지 못했거나 연결이 끊겼다 */
    CONNECTION,
    /** 판정 API가 바빠 503으로 거절했다(재시도 후에도) */
    OVERLOADED,
    /** 응답 시간 상한을 넘었다(Java 쪽 시간 초과 또는 판정 API의 504) */
    TIMEOUT,
    /** 그 밖의 상태 코드이거나 응답 본문을 읽지 못했다 */
    BAD_RESPONSE
}
