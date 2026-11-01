package com.oinkoink.global.security;

import java.io.IOException;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * {@code Authorization: Bearer <access-token>}를 검증해 인증을 설정한다. 없거나 무효면 인증 없이 다음 필터로 넘긴다.
 *
 * <p>인증이 필요한 경로의 최종 거절은 {@link RestAuthenticationEntryPoint}가 공통 오류로 응답한다. 만료 토큰은
 * {@link #EXPIRED_ATTRIBUTE} 요청 속성으로 표시해 만료 전용 코드를 내려 FE가 재발급하도록 한다.
 */
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    /** 만료된 Access 토큰이 제시되었음을 EntryPoint에 알리는 요청 속성 */
    public static final String EXPIRED_ATTRIBUTE = JwtAuthenticationFilter.class.getName() + ".EXPIRED";

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtProvider jwtProvider;

    public JwtAuthenticationFilter(JwtProvider jwtProvider) {
        this.jwtProvider = jwtProvider;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
        throws ServletException, IOException {
        String token = resolveToken(request);
        if (token != null) {
            try {
                Long memberId = jwtProvider.parseMemberId(token);
                UsernamePasswordAuthenticationToken authentication =
                    new UsernamePasswordAuthenticationToken(memberId, null, List.of());
                SecurityContextHolder.getContext().setAuthentication(authentication);
            } catch (ExpiredJwtException exception) {
                request.setAttribute(EXPIRED_ATTRIBUTE, Boolean.TRUE);
            } catch (JwtException exception) {
                // 위조·형식 오류 등 무효 토큰: 인증을 설정하지 않고 넘긴다. 보호 경로면 EntryPoint가 401로 응답한다
                SecurityContextHolder.clearContext();
            }
        }
        filterChain.doFilter(request, response);
    }

    private @Nullable String resolveToken(HttpServletRequest request) {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith(BEARER_PREFIX)) {
            String token = header.substring(BEARER_PREFIX.length()).trim();
            return token.isEmpty() ? null : token;
        }
        return null;
    }
}
