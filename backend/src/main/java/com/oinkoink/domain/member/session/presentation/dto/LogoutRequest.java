package com.oinkoink.domain.member.session.presentation.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * 로그아웃 요청. 제시한 Refresh 토큰(해당 기기)을 폐기한다.
 *
 * @param refreshToken 폐기할 Refresh 토큰(필수)
 */
public record LogoutRequest(@NotBlank String refreshToken) {
}
