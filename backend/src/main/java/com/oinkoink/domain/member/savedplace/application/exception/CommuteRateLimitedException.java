package com.oinkoink.domain.member.savedplace.application.exception;

/**
 * 회원별 출퇴근 경로 요청 한도(분당 20회)를 넘었다(명세 A29 {@code COMMUTE_RATE_LIMITED}). presentation에서 429로 변환한다.
 */
public class CommuteRateLimitedException extends RuntimeException {

    public CommuteRateLimitedException() {
        super("출퇴근 경로 요청이 너무 많습니다.");
    }
}
