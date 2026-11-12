package com.oinkoink.domain.member.session.presentation;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 마이그레이션이 넣은 시연용·QA용 테스트 계정(-399, db/migration/README.md)으로 실제 DB·보안 필터를 거쳐 로그인되는지 본다.
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PasswordLoginIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void seededTestAccountLogsInWithoutOnboarding() throws Exception {
        login("qx001", "REDACTED_PASSWORD")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("AUTHENTICATED"))
            .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
            .andExpect(jsonPath("$.data.refreshToken").isNotEmpty())
            .andExpect(jsonPath("$.data.onboardingCompleted").value(false));
    }

    @Test
    void seededQaAccountsLogIn() throws Exception {
        login("qx15", "REDACTED_PASSWORD").andExpect(status().isOk())
            .andExpect(jsonPath("$.data.onboardingCompleted").value(false));
        login("qx12", "REDACTED_PASSWORD").andExpect(status().isOk())
            .andExpect(jsonPath("$.data.onboardingCompleted").value(false));
    }

    @Test
    void wrongPasswordIsUnauthorized() throws Exception {
        login("qx001", "wrong-password")
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error.code").value("LOGIN_FAILED"));
    }

    private ResultActions login(String loginId, String password)
        throws Exception {
        return mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content("{\"loginId\":\"" + loginId + "\",\"password\":\"" + password + "\"}"));
    }
}
