package com.oinkoink.domain.member.session.application.dto.response;

/**
 * 토큰 재발급 응답. Refresh 토큰은 재발급 시 회전하므로 새 값을 함께 내린다.
 *
 * @param accessToken 새 Access 토큰
 * @param refreshToken 새 Refresh 토큰(이전 토큰은 폐기됨)
 */
public record TokenResponse(String accessToken, String refreshToken) {
}
