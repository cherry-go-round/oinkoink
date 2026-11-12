package com.oinkoink.domain.member.session.application.dto.response;

/**
 * 아이디 중복확인 응답(-470).
 *
 * @param loginId 확인한 아이디(요청 값 그대로)
 * @param available 사용 가능 여부. true면 가입에 쓸 수 있고, false면 이미 쓰이는 아이디다
 */
public record LoginIdAvailabilityResponse(String loginId, boolean available) {
}
