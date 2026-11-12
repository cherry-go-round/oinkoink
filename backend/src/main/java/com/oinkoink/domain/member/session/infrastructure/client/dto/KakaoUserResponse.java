package com.oinkoink.domain.member.session.infrastructure.client.dto;

/**
 * 카카오 사용자 정보 응답(계약 모양 그대로). 회원 번호만 읽는다.
 *
 * @param id 카카오 회원 번호. 계정 식별값으로 쓰며 비밀번호·토큰이 아니다
 */
public record KakaoUserResponse(Long id) {
}
