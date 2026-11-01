/**
 * 전체 애플리케이션의 인증 메커니즘: JWT 발급·검증, 인증 필터, 인증·인가 실패의 공통 오류 응답.
 *
 * <p>업무(회원)에 의존하지 않는다. 토큰 발급은 회원 모듈이 이 패키지의 {@code JwtProvider}를 사용한다.
 */
@NullMarked
package com.oinkoink.global.security;

import org.jspecify.annotations.NullMarked;
