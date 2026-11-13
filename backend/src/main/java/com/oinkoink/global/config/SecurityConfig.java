package com.oinkoink.global.config;

import java.time.Clock;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import com.oinkoink.global.security.JwtAuthenticationFilter;
import com.oinkoink.global.security.JwtProperties;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.global.security.RestAccessDeniedHandler;
import com.oinkoink.global.security.RestAuthenticationEntryPoint;
import com.oinkoink.global.security.SecurityErrorWriter;

import tools.jackson.databind.ObjectMapper;

/**
 * 전체 애플리케이션의 보안 설정(S15P31A303-166). 토큰 기반 STATELESS 인증을 적용한다.
 *
 * <p>공개 경로: 로그인·가입·토큰 재발급({@code /api/auth/**}), Swagger·API 문서, actuator. 그 밖의 {@code /api/**}는 인증 필요.
 * A11 공고 목록과 A14 공고 요약은 공개하고, 그 밖의 공고·판정 API는 로그인이 필요하다(-738).
 * 인증·인가 실패는 {@link RestAuthenticationEntryPoint}·{@link RestAccessDeniedHandler}가 공통 응답(-53)으로 내린다.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(JwtProperties.class)
public class SecurityConfig {

    private static final String[] PUBLIC_PATHS = {
        "/api/auth/**",
        "/v3/api-docs/**",
        "/swagger-ui/**",
        "/swagger-ui.html"
    };

    @Bean
    JwtProvider jwtProvider(JwtProperties properties, Clock clock) {
        return new JwtProvider(properties, clock);
    }

    /** 아이디·비밀번호 로그인(-399)의 비밀번호 해시 확인. 테스트 계정 해시는 BCrypt로 넣었다 */
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    JwtAuthenticationFilter jwtAuthenticationFilter(JwtProvider jwtProvider) {
        return new JwtAuthenticationFilter(jwtProvider);
    }

    @Bean
    SecurityErrorWriter securityErrorWriter(ObjectMapper objectMapper) {
        return new SecurityErrorWriter(objectMapper);
    }

    @Bean
    RestAuthenticationEntryPoint restAuthenticationEntryPoint(SecurityErrorWriter errorWriter) {
        return new RestAuthenticationEntryPoint(errorWriter);
    }

    @Bean
    RestAccessDeniedHandler restAccessDeniedHandler(SecurityErrorWriter errorWriter) {
        return new RestAccessDeniedHandler(errorWriter);
    }

    /**
     * actuator 엔드포인트는 그대로 공개한다(상태 확인·Prometheus 지표, -289). 관리 포트는 서버 안에서만 열린다.
     */
    @Bean
    @Order(1)
    SecurityFilterChain actuatorSecurityFilterChain(HttpSecurity http) {
        http.securityMatcher(EndpointRequest.toAnyEndpoint())
            .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
            .csrf(AbstractHttpConfigurer::disable);
        return http.build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain apiSecurityFilterChain(HttpSecurity http, JwtAuthenticationFilter jwtAuthenticationFilter,
        RestAuthenticationEntryPoint authenticationEntryPoint, RestAccessDeniedHandler accessDeniedHandler) {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .formLogin(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(PUBLIC_PATHS).permitAll()
                .requestMatchers(HttpMethod.GET, "/api/notices/count").authenticated()
                .requestMatchers(HttpMethod.GET, "/api/notices", "/api/notices/{noticeId}").permitAll()
                .anyRequest().authenticated())
            .exceptionHandling(handling -> handling
                .authenticationEntryPoint(authenticationEntryPoint)
                .accessDeniedHandler(accessDeniedHandler))
            .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
}
