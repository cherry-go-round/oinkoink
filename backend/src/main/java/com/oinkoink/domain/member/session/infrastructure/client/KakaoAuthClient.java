package com.oinkoink.domain.member.session.infrastructure.client;

import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

import com.oinkoink.domain.member.session.infrastructure.client.dto.KakaoTokenInfoResponse;
import com.oinkoink.domain.member.session.infrastructure.client.dto.KakaoTokenResponse;
import com.oinkoink.domain.member.session.infrastructure.client.dto.KakaoUserResponse;
import com.oinkoink.domain.member.session.infrastructure.config.KakaoProperties;

/**
 * 카카오 로그인 검증 클라이언트. 인가 코드를 액세스 토큰으로 교환한 뒤 사용자 정보에서 카카오 회원 번호를 읽는다.
 * 앱 SDK 로그인은 SDK가 준 액세스 토큰의 정보를 조회해 회원 번호를 읽는다.
 *
 * <p>인가 코드·액세스 토큰 오류(4xx·401·다른 앱의 토큰)는 {@link KakaoApiException.Reason#INVALID_GRANT}, 응답 없음·그 밖의 오류는
 * {@link KakaoApiException.Reason#UNAVAILABLE}로 구분한다. 비밀값은 설정으로만 주입한다.
 */
public class KakaoAuthClient {

    private final KakaoProperties properties;
    private final RestClient restClient;

    public KakaoAuthClient(KakaoProperties properties) {
        this.properties = properties;
        HttpClient httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(properties.connectTimeout())
            .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(properties.readTimeout());
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
    }

    /**
     * 카카오 로그인(인가) 화면 주소를 만든다. 사용자가 로그인하면 카카오가 설정의 Redirect URI로 인가 코드를 보낸다.
     *
     * @return 인가 주소(쿼리 값은 URL 인코딩)
     */
    public String createAuthorizeUrl() {
        return UriComponentsBuilder.fromUriString(properties.authorizeUri())
            .queryParam("client_id", encode(properties.clientId()))
            .queryParam("redirect_uri", encode(properties.redirectUri()))
            .queryParam("response_type", "code")
            .build(true)
            .toUriString();
    }

    /**
     * 인가 코드를 검증하고 카카오 회원 번호를 돌려준다.
     *
     * @param authorizationCode 카카오 인가 코드
     * @param redirectUri 인가 요청에 쓴 redirect URI. 카카오 앱 설정과 같아야 하며 없으면 설정값을 쓴다
     * @return 카카오 회원 번호(문자열)
     */
    public String fetchKakaoSubject(String authorizationCode, @Nullable String redirectUri) {
        String accessToken = exchangeToken(authorizationCode, redirectUri);
        return fetchSubject(accessToken);
    }

    /**
     * 앱 SDK가 준 카카오 액세스 토큰을 검증하고 카카오 회원 번호를 돌려준다(S15P31A303-575).
     *
     * <p>토큰 정보 조회로 토큰을 발급한 앱 ID를 확인한다. 다른 카카오 앱에서 받은 토큰도 사용자 조회는 되므로,
     * 앱 ID가 설정과 다르면 무효 토큰과 같이 {@link KakaoApiException.Reason#INVALID_GRANT}로 거부한다.
     * 회원 번호는 토큰 정보 응답에 있으므로 사용자 정보를 따로 조회하지 않는다.
     *
     * @param accessToken 카카오 SDK가 발급한 액세스 토큰
     * @return 카카오 회원 번호(문자열)
     */
    public String fetchKakaoSubjectByAccessToken(String accessToken) {
        KakaoTokenInfoResponse tokenInfo;
        try {
            tokenInfo = restClient.get()
                .uri(properties.tokenInfoUri())
                .header("Authorization", "Bearer " + accessToken)
                .exchange((request, response) -> {
                    HttpStatusCode status = response.getStatusCode();
                    // 만료·잘못된 토큰은 401(카카오 오류 코드 -401)이다
                    if (status.value() == HttpStatus.UNAUTHORIZED.value()) {
                        throw new KakaoApiException(KakaoApiException.Reason.INVALID_GRANT, "카카오 액세스 토큰 거부");
                    }
                    if (!status.is2xxSuccessful()) {
                        throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE,
                            "카카오 토큰 정보 조회 실패: " + status.value());
                    }
                    return response.bodyTo(KakaoTokenInfoResponse.class);
                });
        } catch (ResourceAccessException exception) {
            throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "카카오 토큰 정보 조회 연결 실패");
        } catch (RestClientException exception) {
            throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "카카오 토큰 정보 응답을 읽을 수 없습니다.");
        }
        if (tokenInfo == null || tokenInfo.id() == null || tokenInfo.appId() == null) {
            throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "카카오 토큰 정보가 비어 있습니다.");
        }
        if (tokenInfo.appId() != properties.appId()) {
            throw new KakaoApiException(KakaoApiException.Reason.INVALID_GRANT, "다른 카카오 앱의 액세스 토큰입니다.");
        }
        return String.valueOf(tokenInfo.id());
    }

    private String exchangeToken(String authorizationCode, @Nullable String redirectUri) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "authorization_code");
        form.add("client_id", properties.clientId());
        form.add("code", authorizationCode);
        form.add("redirect_uri", StringUtils.hasText(redirectUri) ? redirectUri : properties.redirectUri());
        if (StringUtils.hasText(properties.clientSecret())) {
            form.add("client_secret", properties.clientSecret());
        }
        KakaoTokenResponse token = post(properties.tokenUri(), form, KakaoTokenResponse.class);
        if (token == null || !StringUtils.hasText(token.accessToken())) {
            throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "카카오 토큰 응답이 비어 있습니다.");
        }
        return token.accessToken();
    }

    private String fetchSubject(String accessToken) {
        KakaoUserResponse user;
        try {
            user = restClient.get()
                .uri(properties.userInfoUri())
                .header("Authorization", "Bearer " + accessToken)
                .exchange((request, response) -> {
                    HttpStatusCode status = response.getStatusCode();
                    if (!status.is2xxSuccessful()) {
                        throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE,
                            "카카오 사용자 조회 실패: " + status.value());
                    }
                    return response.bodyTo(KakaoUserResponse.class);
                });
        } catch (ResourceAccessException exception) {
            throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "카카오 사용자 조회 연결 실패");
        } catch (RestClientException exception) {
            throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "카카오 사용자 응답을 읽을 수 없습니다.");
        }
        if (user == null || user.id() == null) {
            throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "카카오 회원 번호가 없습니다.");
        }
        return String.valueOf(user.id());
    }

    private <T> @Nullable T post(String uri, MultiValueMap<String, String> form, Class<T> type) {
        try {
            return restClient.post()
                .uri(uri)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .exchange((request, response) -> {
                    HttpStatusCode status = response.getStatusCode();
                    if (status.is4xxClientError()) {
                        throw new KakaoApiException(KakaoApiException.Reason.INVALID_GRANT,
                            "카카오 인가 코드 거부: " + status.value());
                    }
                    if (!status.is2xxSuccessful()) {
                        throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE,
                            "카카오 토큰 교환 실패: " + status.value());
                    }
                    return response.bodyTo(type);
                });
        } catch (ResourceAccessException exception) {
            throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "카카오 토큰 교환 연결 실패");
        } catch (RestClientException exception) {
            throw new KakaoApiException(KakaoApiException.Reason.UNAVAILABLE, "카카오 토큰 응답을 읽을 수 없습니다.");
        }
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
