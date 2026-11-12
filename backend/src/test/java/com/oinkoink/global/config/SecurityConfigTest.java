package com.oinkoink.global.config;

import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.global.security.JwtProperties;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 인증 필터와 공개/보호 경로 정책을 전체 컨텍스트에서 확인한다(-166). 토큰 없음·유효·만료, 공개 문서 경로를 본다.
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class SecurityConfigTest {

    // 매핑된 컨트롤러가 없는 보호 경로. 인증을 통과하면 404, 못 하면 401이 된다
    private static final String PROTECTED_PATH = "/api/members/me";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtProvider jwtProvider;

    @Autowired
    private JwtProperties jwtProperties;

    @Test
    void jeonseRequiresAuthenticationAndValidTokenReachesController() throws Exception {
        String path = "/api/notices/N-absent/jeonse-estimate";
        mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtProvider.issueAccessToken(1L))
                .param("trackId", "AT-1").param("regionClass", "CAPITAL")
                .param("householdSize", "1").param("jeonseAmount", "50000000"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
    }

    @Test
    void conversionRequiresAuthenticationAndValidTokenReachesController() throws Exception {
        String path = "/api/notices/N-absent/rent-conditions/RC-1/conversion";
        mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtProvider.issueAccessToken(1L)))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
    }

    @Test
    void protectedPathWithoutTokenIsUnauthorized() throws Exception {
        mockMvc.perform(get(PROTECTED_PATH))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.success").value(false))
            .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"))
            .andExpect(jsonPath("$.data").doesNotExist());
    }

    @Test
    void assessmentPathWithoutTokenIsUnauthorized() throws Exception {
        // 공고 상세 내 판정(A1, -355)은 공개 경로(/api/notices/**)가 아니라 토큰이 필요하다
        mockMvc.perform(get("/api/me/notices/{noticeId}/assessment", "N-M08"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    @Test
    void validAccessTokenPassesAuthentication() throws Exception {
        String token = jwtProvider.issueAccessToken(1L);

        // 인증은 통과하고, 매핑된 컨트롤러가 없어 404(401이 아님)
        mockMvc.perform(get(PROTECTED_PATH).header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("RESOURCE_NOT_FOUND"));
    }

    @Test
    void expiredAccessTokenIsUnauthorizedWithExpiredCode() throws Exception {
        Clock past = Clock.fixed(Instant.now().minus(Duration.ofHours(1)), ZoneOffset.UTC);
        String expired = new JwtProvider(jwtProperties, past).issueAccessToken(1L);

        mockMvc.perform(get(PROTECTED_PATH).header(HttpHeaders.AUTHORIZATION, "Bearer " + expired))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error.code").value("TOKEN_EXPIRED"));
    }

    @Test
    void kakaoAuthorizeUrlIsPublic() throws Exception {
        mockMvc.perform(get("/api/auth/kakao/authorize-url"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.url").value(startsWith(
                "https://kauth.example.test/oauth/authorize?client_id=test-only-kakao-client-id")));
    }

    @Test
    void apiDocsIsPublic() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
            .andExpect(status().isOk());
    }
}
