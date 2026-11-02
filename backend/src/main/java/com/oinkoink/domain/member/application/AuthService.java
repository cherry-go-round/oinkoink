package com.oinkoink.domain.member.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.HexFormat;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.application.dto.request.KakaoLoginRequest;
import com.oinkoink.domain.member.application.dto.request.LogoutRequest;
import com.oinkoink.domain.member.application.dto.request.TokenRefreshRequest;
import com.oinkoink.domain.member.application.dto.response.KakaoAuthorizeUrlResponse;
import com.oinkoink.domain.member.application.dto.response.KakaoLoginResponse;
import com.oinkoink.domain.member.application.dto.response.TokenResponse;
import com.oinkoink.domain.member.domain.entity.Member;
import com.oinkoink.domain.member.domain.entity.RefreshToken;
import com.oinkoink.domain.member.infrastructure.client.KakaoApiException;
import com.oinkoink.domain.member.infrastructure.client.KakaoAuthClient;
import com.oinkoink.domain.member.infrastructure.persistence.MemberRepository;
import com.oinkoink.domain.member.infrastructure.persistence.RefreshTokenRepository;
import com.oinkoink.global.security.JwtProperties;
import com.oinkoink.global.security.JwtProvider;

/**
 * 카카오 로그인·토큰 재발급·로그아웃의 실행을 조율한다.
 *
 * <p>Refresh 토큰은 불투명 난수를 발급하고 SHA-256 해시만 저장한다. 기기마다 별도 행이라 다기기 동시 로그인을 허용하고,
 * 로그아웃은 해당 토큰 행을 폐기하며, 재발급은 이전 토큰을 폐기한 뒤 새 토큰으로 회전한다.
 */
@Service
public class AuthService {

    private static final int REFRESH_TOKEN_BYTES = 32;

    private final MemberRepository memberRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final KakaoAuthClient kakaoAuthClient;
    private final JwtProvider jwtProvider;
    private final JwtProperties jwtProperties;
    private final SecureRandom secureRandom = new SecureRandom();

    public AuthService(MemberRepository memberRepository, RefreshTokenRepository refreshTokenRepository,
        KakaoAuthClient kakaoAuthClient, JwtProvider jwtProvider, JwtProperties jwtProperties) {
        this.memberRepository = memberRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.kakaoAuthClient = kakaoAuthClient;
        this.jwtProvider = jwtProvider;
        this.jwtProperties = jwtProperties;
    }

    /**
     * 카카오 로그인(인가) 주소를 돌려준다. 키와 Redirect URI는 서버 설정에서만 관리한다.
     */
    public KakaoAuthorizeUrlResponse getKakaoAuthorizeUrl() {
        return new KakaoAuthorizeUrlResponse(kakaoAuthClient.createAuthorizeUrl());
    }

    /**
     * 카카오 인가 코드로 로그인한다. 계정이 없으면 가입이 필요한 상태와 가입용 임시 토큰을, 있으면 토큰과 온보딩 완료 여부를 돌려준다.
     */
    @Transactional
    public KakaoLoginResponse kakaoLogin(KakaoLoginRequest request) {
        String kakaoSubject = fetchKakaoSubject(request);
        return memberRepository.findByKakaoSubject(kakaoSubject)
            .map(member -> authenticatedResponse(member, request.deviceId()))
            .orElseGet(() -> KakaoLoginResponse.signupRequired(jwtProvider.issueSignupToken(kakaoSubject)));
    }

    /**
     * Refresh 토큰으로 Access·Refresh 토큰을 재발급한다. 이전 Refresh 토큰은 폐기한다(회전).
     */
    @Transactional
    public TokenResponse refresh(TokenRefreshRequest request) {
        OffsetDateTime now = OffsetDateTime.now();
        RefreshToken current = refreshTokenRepository.findByTokenHash(hash(request.refreshToken()))
            .filter(token -> token.isActive(now))
            .orElseThrow(InvalidRefreshTokenException::new);
        current.revoke(now);
        String refreshToken = issueRefreshToken(current.getMemberId(), current.getDeviceId());
        return new TokenResponse(jwtProvider.issueAccessToken(current.getMemberId()), refreshToken);
    }

    /**
     * 로그아웃. 제시한 Refresh 토큰(해당 기기)을 폐기한다. 이미 없거나 폐기된 토큰이어도 성공으로 둔다(멱등).
     */
    @Transactional
    public void logout(LogoutRequest request) {
        refreshTokenRepository.findByTokenHash(hash(request.refreshToken()))
            .ifPresent(token -> token.revoke(OffsetDateTime.now()));
    }

    private String fetchKakaoSubject(KakaoLoginRequest request) {
        try {
            return kakaoAuthClient.fetchKakaoSubject(request.authorizationCode(), request.redirectUri());
        } catch (KakaoApiException exception) {
            if (exception.getReason() == KakaoApiException.Reason.INVALID_GRANT) {
                throw new KakaoLoginFailedException();
            }
            throw new AuthProviderUnavailableException();
        }
    }

    private KakaoLoginResponse authenticatedResponse(Member member, @Nullable String deviceId) {
        String refreshToken = issueRefreshToken(member.getMemberId(), deviceId);
        String accessToken = jwtProvider.issueAccessToken(member.getMemberId());
        return KakaoLoginResponse.authenticated(accessToken, refreshToken, member.isOnboardingCompleted());
    }

    private String issueRefreshToken(Long memberId, @Nullable String deviceId) {
        byte[] raw = new byte[REFRESH_TOKEN_BYTES];
        secureRandom.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        OffsetDateTime expiresAt = OffsetDateTime.now().plus(jwtProperties.refreshTokenTtl());
        refreshTokenRepository.save(new RefreshToken(memberId, hash(token), deviceId, expiresAt));
        return token;
    }

    private static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            // SHA-256은 모든 JVM이 제공한다. 없으면 설정 오류이므로 그대로 드러낸다
            throw new IllegalStateException("SHA-256 알고리즘을 찾을 수 없습니다.", exception);
        }
    }
}
