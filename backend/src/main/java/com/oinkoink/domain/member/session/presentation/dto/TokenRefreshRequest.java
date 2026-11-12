package com.oinkoink.domain.member.session.presentation.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * 토큰 재발급 요청.
 *
 * @param refreshToken 발급받은 Refresh 토큰(필수)
 */
public record TokenRefreshRequest(@NotBlank String refreshToken) {
}
