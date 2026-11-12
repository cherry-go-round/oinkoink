package com.oinkoink.domain.member.session.infrastructure.client;

/**
 * 카카오 인증 호출 실패. 원인을 구분해 application이 로그인 실패(사용자 탓)와 일시적 장애(카카오 탓)로 나눈다.
 */
public class KakaoApiException extends RuntimeException {

    /**
     * INVALID_GRANT: 인가 코드·액세스 토큰이 잘못됨·만료 또는 다른 앱의 토큰(사용자 재시도).
     * UNAVAILABLE: 카카오 응답 없음·오류(일시적)
     */
    public enum Reason {
        INVALID_GRANT,
        UNAVAILABLE
    }

    private final Reason reason;

    public KakaoApiException(Reason reason, String message) {
        super(message);
        this.reason = reason;
    }

    public Reason getReason() {
        return reason;
    }
}
