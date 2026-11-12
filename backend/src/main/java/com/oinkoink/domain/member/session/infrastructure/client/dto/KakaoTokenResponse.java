package com.oinkoink.domain.member.session.infrastructure.client.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * 카카오 토큰 교환 응답(계약 모양 그대로). 필요한 액세스 토큰만 읽고 나머지는 무시한다.
 *
 * @param accessToken 카카오 사용자 정보 조회에 쓰는 액세스 토큰
 */
public record KakaoTokenResponse(@JsonProperty("access_token") String accessToken) {
}
