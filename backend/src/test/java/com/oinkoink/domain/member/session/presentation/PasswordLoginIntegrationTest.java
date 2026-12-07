package com.oinkoink.domain.member.session.presentation;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class PasswordLoginIntegrationTest {

    private static final String LOGIN_ID = "passwordloginfixture";
    private static final String PASSWORD = "IntegrationTestOnly!42";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void createTestAccount() {
        jdbcClient.sql("""
            INSERT INTO housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at,
                login_id, password_hash)
            VALUES ('fixture:password-login', 'fixture', CURRENT_TIMESTAMP, :loginId, :passwordHash)
            """)
            .param("loginId", LOGIN_ID)
            .param("passwordHash", passwordEncoder.encode(PASSWORD))
            .update();
    }

    @Test
    void testAccountLogsInWithoutOnboarding() throws Exception {
        login(LOGIN_ID, PASSWORD)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("AUTHENTICATED"))
            .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
            .andExpect(jsonPath("$.data.refreshToken").isNotEmpty())
            .andExpect(jsonPath("$.data.onboardingCompleted").value(false));
    }

    @Test
    void wrongPasswordIsUnauthorized() throws Exception {
        login(LOGIN_ID, "incorrect-password")
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error.code").value("LOGIN_FAILED"));
    }

    private ResultActions login(String loginId, String password)
        throws Exception {
        return mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
            .content("{\"loginId\":\"" + loginId + "\",\"password\":\"" + password + "\"}"));
    }
}
