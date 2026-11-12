package com.oinkoink.domain.member.session.application.dto.response;

/**
 * 카카오 로그인 결과 상태. FE가 다음 화면으로 분기한다.
 */
public enum LoginStatus {
    /** 기존 회원. Access·Refresh 토큰과 온보딩 완료 여부를 함께 내린다 */
    AUTHENTICATED,
    /** 신규 사용자. 가입이 필요하며 가입용 임시 토큰을 내린다(-167) */
    SIGNUP_REQUIRED
}
