package com.oinkoink.domain.member.session.application.dto.response;

/**
 * 카카오 로그인(인가) 주소 응답. FE는 이 주소를 열고, 카카오가 돌려준 인가 코드로 로그인 API를 호출한다.
 *
 * @param url 카카오 인가 주소(REST API 키·Redirect URI 포함)
 */
public record KakaoAuthorizeUrlResponse(String url) {
}
