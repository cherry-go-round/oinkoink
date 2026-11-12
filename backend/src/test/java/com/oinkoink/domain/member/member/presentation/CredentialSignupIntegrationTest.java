package com.oinkoink.domain.member.member.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 아이디·비밀번호 회원가입과 아이디 중복확인을 실제 DB·보안 필터로 확인한다(-470).
 * 테스트끼리 DB를 공유하므로 아이디를 매번 새로 만든다.
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class CredentialSignupIntegrationTest {

    private static final String ALL_TERMS = "[\"service\",\"privacy\",\"sensitive\"]";
    private static final String PASSWORD = "oink1234";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void registerCreatesMemberWithCredentialsAndReturnsTokens() throws Exception {
        String loginId = newLoginId();

        register(loginId, PASSWORD, ALL_TERMS)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
            .andExpect(jsonPath("$.data.refreshToken").isNotEmpty());

        assertThat(countMembers(loginId)).isEqualTo(1);
        assertThat(jdbcClient.sql("""
                select kakao_subject from housing.member where login_id = :loginId
                    and password_hash is not null and profile_completed_at is null
                """)
            .param("loginId", loginId).query(String.class).single())
            .as("합성 식별자를 쓰고 비밀번호 해시를 남기며 온보딩 미완료로 시작").startsWith("credential:");
        assertThat(jdbcClient.sql("""
                select count(*) from housing.member_term_agreement a
                join housing.member m on m.member_id = a.member_id where m.login_id = :loginId
                """)
            .param("loginId", loginId).query(Integer.class).single()).isEqualTo(3);
    }

    @Test
    void registeredAccountCanLogInWithPassword() throws Exception {
        String loginId = newLoginId();
        register(loginId, PASSWORD, ALL_TERMS).andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"loginId\":\"" + loginId + "\",\"password\":\"" + PASSWORD + "\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.status").value("AUTHENTICATED"))
            .andExpect(jsonPath("$.data.onboardingCompleted").value(false));
    }

    @Test
    void duplicateLoginIdIsConflictAndKeepsOneMember() throws Exception {
        String loginId = newLoginId();
        register(loginId, PASSWORD, ALL_TERMS).andExpect(status().isOk());

        register(loginId, PASSWORD, ALL_TERMS)
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("LOGIN_ID_DUPLICATED"));

        assertThat(countMembers(loginId)).isEqualTo(1);
    }

    @Test
    void missingRequiredTermCreatesNoMember() throws Exception {
        String loginId = newLoginId();

        register(loginId, PASSWORD, "[\"service\",\"privacy\"]")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("REQUIRED_TERMS_NOT_AGREED"));

        assertThat(countMembers(loginId)).isZero();
    }

    @Test
    void invalidLoginIdFormatIsRejected() throws Exception {
        register("AB", PASSWORD, ALL_TERMS)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void passwordSameAsLoginIdIsRejected() throws Exception {
        // 아이디·비밀번호 형식을 모두 만족하면서 서로 같은 값
        register("abcd1234", "abcd1234", ALL_TERMS)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void availabilityIsTrueForUnusedIdAndFalseAfterRegister() throws Exception {
        String loginId = newLoginId();

        available(loginId).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.loginId").value(loginId))
            .andExpect(jsonPath("$.data.available").value(true));

        register(loginId, PASSWORD, ALL_TERMS).andExpect(status().isOk());

        available(loginId).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.available").value(false));
    }

    @Test
    void availabilityRejectsInvalidFormat() throws Exception {
        available("AB")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    private ResultActions register(String loginId, String password, String termIdsJson) throws Exception {
        return mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
            .content("{\"loginId\":\"" + loginId + "\",\"password\":\"" + password
                + "\",\"agreedTermIds\":" + termIdsJson + "}"));
    }

    private ResultActions available(String loginId) throws Exception {
        return mockMvc.perform(get("/api/auth/login-id/available").param("loginId", loginId));
    }

    private int countMembers(String loginId) {
        return jdbcClient.sql("select count(*) from housing.member where login_id = :loginId")
            .param("loginId", loginId).query(Integer.class).single();
    }

    private static String newLoginId() {
        return "u" + Long.toUnsignedString(ThreadLocalRandom.current().nextLong(), 36);
    }
}
