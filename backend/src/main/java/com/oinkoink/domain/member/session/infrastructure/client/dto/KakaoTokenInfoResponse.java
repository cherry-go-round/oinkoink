package com.oinkoink.domain.member.session.infrastructure.client.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * 카카오 액세스 토큰 정보 응답(계약 모양 그대로). 회원 번호와 토큰을 발급한 앱 ID만 읽는다.
 *
 * @param id 카카오 회원 번호
 * @param appId 토큰을 발급한 카카오 앱 ID. 우리 앱의 토큰인지 확인하는 데 쓴다
 */
public record KakaoTokenInfoResponse(Long id, @JsonProperty("app_id") Long appId) {
}
