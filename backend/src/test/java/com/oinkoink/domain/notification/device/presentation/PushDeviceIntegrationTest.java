package com.oinkoink.domain.notification.device.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.member.session.application.AuthService;
import com.oinkoink.domain.member.session.application.dto.response.TokenResponse;
import com.oinkoink.domain.member.session.application.exception.InvalidRefreshTokenException;
import com.oinkoink.domain.notification.device.application.PushDeviceService;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PushDeviceIntegrationTest {
    @Autowired private MockMvc mvc;
    @Autowired private AuthService auth;
    @Autowired private JwtProvider jwt;
    @Autowired private JdbcClient jdbc;
    @Autowired private PushDeviceService devices;

    @Test
    void registrationTransferAndLogoutFollowSessionAcrossRefresh() throws Exception {
        TokenResponse first = signup();
        TokenResponse second = signup();
        UUID installation = UUID.randomUUID();
        String token = "ExponentPushToken[" + UUID.randomUUID() + "]";

        register(first, installation, token).andExpect(status().isOk());
        register(first, installation, token).andExpect(status().isOk());
        assertThat(count(token)).isEqualTo(1);

        mvc.perform(delete("/api/me/push-devices/{id}", installation)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + second.accessToken()))
            .andExpect(status().isOk());
        assertThat(count(token)).isEqualTo(1);

        register(second, installation, token).andExpect(status().isOk());
        assertThat(owner(token)).isEqualTo(jwt.parseMemberId(second.accessToken()));
        auth.logout(first.refreshToken());
        assertThat(count(token)).isEqualTo(1);

        TokenResponse rotated = auth.refresh(second.refreshToken());
        assertThatThrownBy(() -> auth.logout(second.refreshToken())).isInstanceOf(InvalidRefreshTokenException.class);
        assertThat(count(token)).isEqualTo(1);
        auth.logout(rotated.refreshToken());
        auth.logout(rotated.refreshToken());
        assertThat(count(token)).isZero();
    }

    @Test
    void validatesAuthenticationInputOwnershipAndMemberDeletion() throws Exception {
        TokenResponse first = signup();
        TokenResponse second = signup();
        UUID installation = UUID.randomUUID();
        String token = "ExpoPushToken[" + UUID.randomUUID() + "]";
        register(first, installation, token).andExpect(status().isOk());
        register(second, installation, "ExpoPushToken[other]").andExpect(status().isForbidden());
        register(first, UUID.randomUUID(), "invalid").andExpect(status().isBadRequest());
        mvc.perform(put("/api/me/push-devices/not-a-uuid")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + first.accessToken())
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());
        mvc.perform(delete("/api/me/push-devices/{id}", installation)).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/me/push-devices/{id}", installation).contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
            .andExpect(status().isUnauthorized());
        TokenResponse mismatched = new TokenResponse(first.accessToken(), second.refreshToken());
        register(mismatched, UUID.randomUUID(), "ExpoPushToken[other]").andExpect(status().isUnauthorized());
        long memberId = jwt.parseMemberId(first.accessToken());
        jdbc.sql("delete from housing.member where member_id = :id").param("id", memberId).update();
        assertThat(count(token)).isZero();
    }

    @Test
    void concurrentRegistrationsKeepOneOwner() throws Exception {
        TokenResponse first = signup();
        TokenResponse second = signup();
        String token = "ExpoPushToken[" + UUID.randomUUID() + "]";
        try (var executor = Executors.newFixedThreadPool(2)) {
            var firstCall = executor.submit(() -> devices.registerDevice(jwt.parseMemberId(first.accessToken()),
                UUID.randomUUID(), token, "ANDROID", first.refreshToken()));
            var secondCall = executor.submit(() -> devices.registerDevice(jwt.parseMemberId(second.accessToken()),
                UUID.randomUUID(), token, "IOS", second.refreshToken()));
            firstCall.get();
            secondCall.get();
        }
        assertThat(count(token)).isEqualTo(1);
    }

    private TokenResponse signup() {
        return auth.signup(jwt.issueSignupToken("push-test-" + UUID.randomUUID()),
            List.of("service", "privacy", "sensitive"), null);
    }

    private org.springframework.test.web.servlet.ResultActions register(TokenResponse tokens, UUID installation,
        String token) throws Exception {
        String body = "{\"pushToken\":\"" + token + "\",\"platform\":\"ANDROID\",\"refreshToken\":\""
            + tokens.refreshToken() + "\"}";
        return mvc.perform(put("/api/me/push-devices/{id}", installation)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.accessToken())
            .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private int count(String token) {
        return jdbc.sql("select count(*) from housing.push_device where push_token = :token")
            .param("token", token).query(Integer.class).single();
    }

    private long owner(String token) {
        return jdbc.sql("select member_id from housing.push_device where push_token = :token")
            .param("token", token).query(Long.class).single();
    }
}
