package com.oinkoink.domain.member.session.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.EnumSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

import org.jspecify.annotations.Nullable;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.member.application.MemberSignupWriter;
import com.oinkoink.domain.member.member.application.exception.RequiredTermsNotAgreedException;
import com.oinkoink.domain.member.member.application.exception.UnknownTermException;
import com.oinkoink.domain.member.member.domain.Member;
import com.oinkoink.domain.member.member.domain.TermType;
import com.oinkoink.domain.member.member.infrastructure.MemberRepository;
import com.oinkoink.domain.member.session.application.dto.response.KakaoAuthorizeUrlResponse;
import com.oinkoink.domain.member.session.application.dto.response.KakaoLoginResponse;
import com.oinkoink.domain.member.session.application.dto.response.LoginIdAvailabilityResponse;
import com.oinkoink.domain.member.session.application.dto.response.TokenResponse;
import com.oinkoink.domain.member.session.application.exception.AuthProviderUnavailableException;
import com.oinkoink.domain.member.session.application.exception.InvalidRefreshTokenException;
import com.oinkoink.domain.member.session.application.exception.InvalidSignupTokenException;
import com.oinkoink.domain.member.session.application.exception.KakaoLoginFailedException;
import com.oinkoink.domain.member.session.application.exception.LoginIdDuplicatedException;
import com.oinkoink.domain.member.session.application.exception.PasswordLoginFailedException;
import com.oinkoink.domain.member.session.domain.RefreshToken;
import com.oinkoink.domain.member.session.infrastructure.RefreshTokenRepository;
import com.oinkoink.domain.member.session.infrastructure.client.KakaoApiException;
import com.oinkoink.domain.member.session.infrastructure.client.KakaoAuthClient;
import com.oinkoink.global.security.JwtProperties;
import com.oinkoink.global.security.JwtProvider;

import io.jsonwebtoken.JwtException;

/**
 * 카카오 로그인·아이디 로그인·회원가입·토큰 재발급·로그아웃의 실행을 조율한다.
 *
 * <p>Refresh 토큰은 불투명 난수를 발급하고 SHA-256 해시만 저장한다. 기기마다 별도 행이라 다기기 동시 로그인을 허용하고,
 * 로그아웃은 해당 토큰 행을 폐기하며, 재발급은 이전 토큰을 폐기한 뒤 새 토큰으로 회전한다.
 */
@Service
public class AuthService {

    private static final int REFRESH_TOKEN_BYTES = 32;
    private static final String CREDENTIAL_SUBJECT_PREFIX = "credential:";

    private final MemberRepository memberRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final MemberSignupWriter memberSignupWriter;
    private final KakaoAuthClient kakaoAuthClient;
    private final JwtProvider jwtProvider;
    private final JwtProperties jwtProperties;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final PushDeviceLogoutPort pushDeviceLogoutPort;
    private final SecureRandom secureRandom = new SecureRandom();

    public AuthService(MemberRepository memberRepository, RefreshTokenRepository refreshTokenRepository,
        MemberSignupWriter memberSignupWriter, KakaoAuthClient kakaoAuthClient, JwtProvider jwtProvider,
        JwtProperties jwtProperties, PasswordEncoder passwordEncoder, Clock clock,
        PushDeviceLogoutPort pushDeviceLogoutPort) {
        this.memberRepository = memberRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.memberSignupWriter = memberSignupWriter;
        this.kakaoAuthClient = kakaoAuthClient;
        this.jwtProvider = jwtProvider;
        this.jwtProperties = jwtProperties;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.pushDeviceLogoutPort = pushDeviceLogoutPort;
    }

    /**
     * 카카오 로그인(인가) 주소를 돌려준다. 키와 Redirect URI는 서버 설정에서만 관리한다.
     */
    public KakaoAuthorizeUrlResponse getKakaoAuthorizeUrl() {
        return new KakaoAuthorizeUrlResponse(kakaoAuthClient.createAuthorizeUrl());
    }

    /**
     * 카카오 인가 코드로 로그인한다. 계정이 없으면 가입이 필요한 상태와 가입용 임시 토큰을, 있으면 토큰과 온보딩 완료 여부를 돌려준다.
     *
     * <p>메서드에 트랜잭션을 두지 않는다. 첫 동작인 카카오 서버 호출(토큰 교환·사용자 조회)은 DB를 쓰지 않는데,
     * 메서드 트랜잭션이 있으면 그 호출을 기다리는 동안 커넥션을 선점한다. 기존 회원의 Refresh 토큰 저장은 단일 쓰기라
     * repository 트랜잭션으로 짧게 끝낸다({@link #signup}과 같은 방식).
     */
    public KakaoLoginResponse kakaoLogin(String authorizationCode, @Nullable String redirectUri,
        @Nullable String deviceId) {
        String kakaoSubject = fetchKakaoSubject(authorizationCode, redirectUri);
        return loginByKakaoSubject(kakaoSubject, deviceId);
    }

    /**
     * 카카오 앱 SDK가 준 액세스 토큰으로 로그인한다(S15P31A303-575). 결과는 {@link #kakaoLogin}과 같다.
     *
     * <p>토큰이 우리 앱의 것인지 카카오에서 확인한 뒤 회원 번호를 얻는다. 트랜잭션 경계도 {@link #kakaoLogin}과 같이
     * 메서드에 두지 않아 카카오 호출 중에 커넥션을 잡지 않는다.
     */
    public KakaoLoginResponse kakaoTokenLogin(String accessToken, @Nullable String deviceId) {
        String kakaoSubject = callKakao(() -> kakaoAuthClient.fetchKakaoSubjectByAccessToken(accessToken));
        return loginByKakaoSubject(kakaoSubject, deviceId);
    }

    private KakaoLoginResponse loginByKakaoSubject(String kakaoSubject, @Nullable String deviceId) {
        return memberRepository.findByKakaoSubject(kakaoSubject)
            .map(member -> authenticatedResponse(member, deviceId))
            .orElseGet(() -> KakaoLoginResponse.signupRequired(jwtProvider.issueSignupToken(kakaoSubject)));
    }

    /**
     * 아이디·비밀번호로 로그인한다(시연용 테스트 계정, -399). 카카오 로그인의 기존 회원과 같은 응답을 돌려준다.
     *
     * @throws PasswordLoginFailedException 아이디가 없거나 비밀번호가 틀렸다(어느 쪽인지 구분하지 않는다)
     */
    @Transactional
    public KakaoLoginResponse passwordLogin(String loginId, String password, @Nullable String deviceId) {
        Member member = memberRepository.findByLoginId(loginId)
            .filter(found -> passwordEncoder.matches(password, found.getPasswordHash()))
            .orElseThrow(PasswordLoginFailedException::new);
        return authenticatedResponse(member, deviceId);
    }

    /**
     * 가입용 임시 토큰과 약관 동의로 회원을 만들고 Access·Refresh 토큰을 발급한다. 회원은 온보딩 미완료로 시작한다.
     *
     * <p>필수 약관이 빠지면 아무것도 저장하지 않는다. 같은 카카오 계정의 회원이 이미 있으면(요청 재시도·동시 요청)
     * 새로 만들지 않고 기존 회원으로 토큰을 발급하며, 이미 남긴 동의 내역은 바꾸지 않는다.
     * 회원 저장은 {@link MemberSignupWriter}의 트랜잭션이고 Refresh 토큰 저장은 그 뒤에 따로 한다.
     */
    public TokenResponse signup(String signupToken, List<String> agreedTermIds, @Nullable String deviceId) {
        String kakaoSubject = parseKakaoSubject(signupToken);
        Set<TermType> agreedTerms = toTermTypes(agreedTermIds);
        List<TermType> missingTerms = TermType.findMissingRequiredTerms(agreedTerms);
        if (!missingTerms.isEmpty()) {
            throw new RequiredTermsNotAgreedException(missingTerms);
        }
        Member member = memberRepository.findByKakaoSubject(kakaoSubject)
            .orElseGet(() -> createMember(kakaoSubject, agreedTerms));
        String refreshToken = issueRefreshToken(member.getMemberId(), deviceId);
        return new TokenResponse(jwtProvider.issueAccessToken(member.getMemberId()), refreshToken);
    }

    /**
     * 아이디·비밀번호로 회원을 만들고 Access·Refresh 토큰을 발급한다. 회원은 온보딩 미완료로 시작한다(-470).
     *
     * <p>카카오 회원 번호가 없으므로 합성 식별자({@code credential:<UUID>})를 kakao_subject에 넣는다.
     * 필수 약관이 빠지면 아무것도 저장하지 않는다. 아이디가 이미 쓰이면(사전 확인 또는 UNIQUE 제약)
     * {@link LoginIdDuplicatedException}이다. 아이디·비밀번호 형식은 presentation에서 검증한다.
     */
    public TokenResponse register(String loginId, String password, List<String> agreedTermIds,
        @Nullable String deviceId) {
        Set<TermType> agreedTerms = toTermTypes(agreedTermIds);
        List<TermType> missingTerms = TermType.findMissingRequiredTerms(agreedTerms);
        if (!missingTerms.isEmpty()) {
            throw new RequiredTermsNotAgreedException(missingTerms);
        }
        if (memberRepository.existsByLoginId(loginId)) {
            throw new LoginIdDuplicatedException();
        }
        Member member = createCredentialMember(loginId, password, agreedTerms);
        String refreshToken = issueRefreshToken(member.getMemberId(), deviceId);
        return new TokenResponse(jwtProvider.issueAccessToken(member.getMemberId()), refreshToken);
    }

    /**
     * 아이디를 가입에 쓸 수 있는지 확인한다(-470). 입력 중 안내용이며, 가입 시 다시 검사한다. 형식은 presentation에서 검증한다.
     */
    @Transactional(readOnly = true)
    public LoginIdAvailabilityResponse checkLoginIdAvailability(String loginId) {
        return new LoginIdAvailabilityResponse(loginId, !memberRepository.existsByLoginId(loginId));
    }

    /**
     * Refresh 토큰으로 Access·Refresh 토큰을 재발급한다. 이전 Refresh 토큰은 폐기한다(회전).
     */
    @Transactional
    public TokenResponse refresh(String refreshToken) {
        OffsetDateTime now = OffsetDateTime.now(clock);
        RefreshToken current = refreshTokenRepository.findByTokenHash(hash(refreshToken))
            .filter(token -> token.isActive(now))
            .orElseThrow(InvalidRefreshTokenException::new);
        current.revoke(now);
        String newRefreshToken = issueRefreshToken(
            current.getMemberId(), current.getDeviceId(), current.getSessionId());
        return new TokenResponse(jwtProvider.issueAccessToken(current.getMemberId()), newRefreshToken);
    }

    /**
     * 로그아웃. 제시한 Refresh 토큰(해당 기기)을 폐기한다. 이미 없거나 폐기된 토큰이어도 성공으로 둔다(멱등).
     */
    @Transactional
    public void logout(String refreshToken) {
        refreshTokenRepository.findByTokenHash(hash(refreshToken))
            .ifPresent(token -> {
                if (token.getRevokedAt() != null) {
                    if (refreshTokenRepository.existsBySessionIdAndRevokedAtIsNull(token.getSessionId())) {
                        throw new InvalidRefreshTokenException();
                    }
                    return;
                }
                token.revoke(OffsetDateTime.now(clock));
                pushDeviceLogoutPort.deleteBySessionId(token.getSessionId());
            });
    }

    /** 등록 요청이 현재 회원의 유효한 로그인 세션에서 왔는지 확인하고 행을 잠근다. */
    @Transactional
    public UUID getActiveSessionId(Long memberId, String refreshToken) {
        RefreshToken token = refreshTokenRepository.findByTokenHash(hash(refreshToken))
            .filter(found -> found.isActive(OffsetDateTime.now(clock)))
            .filter(found -> found.getMemberId().equals(memberId))
            .orElseThrow(InvalidRefreshTokenException::new);
        return token.getSessionId();
    }

    private String fetchKakaoSubject(String authorizationCode, @Nullable String redirectUri) {
        return callKakao(() -> kakaoAuthClient.fetchKakaoSubject(authorizationCode, redirectUri));
    }

    /** 카카오 호출 실패를 로그인 실패(사용자 탓, 401)와 일시적 장애(카카오 탓, 503)로 바꾼다 */
    private static String callKakao(Supplier<String> kakaoCall) {
        try {
            return kakaoCall.get();
        } catch (KakaoApiException exception) {
            if (exception.getReason() == KakaoApiException.Reason.INVALID_GRANT) {
                throw new KakaoLoginFailedException();
            }
            throw new AuthProviderUnavailableException();
        }
    }

    private String parseKakaoSubject(String signupToken) {
        try {
            return jwtProvider.parseKakaoSubject(signupToken);
        } catch (JwtException exception) {
            throw new InvalidSignupTokenException(exception);
        }
    }

    private static Set<TermType> toTermTypes(List<String> termIds) {
        Set<TermType> terms = EnumSet.noneOf(TermType.class);
        for (String termId : termIds) {
            terms.add(TermType.findById(termId).orElseThrow(() -> new UnknownTermException(termId)));
        }
        return terms;
    }

    private Member createMember(String kakaoSubject, Set<TermType> agreedTerms) {
        try {
            return memberSignupWriter.createMember(kakaoSubject, agreedTerms, OffsetDateTime.now(clock));
        } catch (DataIntegrityViolationException exception) {
            // 같은 카카오 계정의 다른 가입 요청이 먼저 저장했다. 그 회원으로 이어 간다
            return memberRepository.findByKakaoSubject(kakaoSubject).orElseThrow(() -> exception);
        }
    }

    private Member createCredentialMember(String loginId, String password, Set<TermType> agreedTerms) {
        String kakaoSubject = CREDENTIAL_SUBJECT_PREFIX + UUID.randomUUID();
        String passwordHash = passwordEncoder.encode(password);
        try {
            return memberSignupWriter.createCredentialMember(
                kakaoSubject, loginId, passwordHash, agreedTerms, OffsetDateTime.now(clock));
        } catch (DataIntegrityViolationException exception) {
            // 같은 아이디의 다른 가입 요청이 먼저 저장했다(UNIQUE 제약). 중복으로 알린다
            throw new LoginIdDuplicatedException();
        }
    }

    private KakaoLoginResponse authenticatedResponse(Member member, @Nullable String deviceId) {
        String refreshToken = issueRefreshToken(member.getMemberId(), deviceId);
        String accessToken = jwtProvider.issueAccessToken(member.getMemberId());
        return KakaoLoginResponse.authenticated(accessToken, refreshToken, member.isOnboardingCompleted());
    }

    private String issueRefreshToken(Long memberId, @Nullable String deviceId) {
        return issueRefreshToken(memberId, deviceId, UUID.randomUUID());
    }

    private String issueRefreshToken(Long memberId, @Nullable String deviceId, UUID sessionId) {
        byte[] raw = new byte[REFRESH_TOKEN_BYTES];
        secureRandom.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        OffsetDateTime expiresAt = OffsetDateTime.now(clock).plus(jwtProperties.refreshTokenTtl());
        refreshTokenRepository.save(new RefreshToken(memberId, hash(token), deviceId, expiresAt, sessionId));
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
