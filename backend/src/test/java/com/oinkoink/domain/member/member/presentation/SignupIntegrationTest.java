package com.oinkoink.domain.member.member.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 가입부터 동의 내역 조회까지 실제 DB·보안 필터로 확인한다(-167). 테스트끼리 DB를 공유하므로 카카오 회원 번호를 매번 새로 만든다.
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class SignupIntegrationTest {

    private static final String ALL_TERMS = "[\"service\",\"privacy\",\"sensitive\"]";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtProvider jwtProvider;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void signupSavesMemberAndAgreementsThenListsThem() throws Exception {
        String kakaoSubject = newKakaoSubject();

        String accessToken = accessTokenOf(signup(kakaoSubject, ALL_TERMS).andExpect(status().isOk()));

        assertThat(countMembers(kakaoSubject)).isEqualTo(1);
        assertThat(jdbcClient.sql("""
                select sensitive_consent_version from housing.member where kakao_subject = :subject
                    and profile_completed_at is null
                """)
            .param("subject", kakaoSubject).query(String.class).single())
            .as("민감정보 동의 버전을 남기고 온보딩 미완료로 시작").isEqualTo("2026-11-01");

        mockMvc.perform(get("/api/members/me/term-agreements")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.length()").value(3))
            .andExpect(jsonPath("$.data[0].termId").value("service"))
            .andExpect(jsonPath("$.data[1].termId").value("privacy"))
            .andExpect(jsonPath("$.data[2].termId").value("sensitive"))
            .andExpect(jsonPath("$.data[2].title").value("민감정보 수집·이용"))
            .andExpect(jsonPath("$.data[2].required").value(true))
            .andExpect(jsonPath("$.data[2].version").value("2026-11-01"))
            .andExpect(jsonPath("$.data[2].agreed").value(true))
            .andExpect(jsonPath("$.data[2].decidedAt").isNotEmpty());
    }

    @Test
    void repeatedSignupKeepsOneMemberAndOriginalAgreements() throws Exception {
        String kakaoSubject = newKakaoSubject();

        signup(kakaoSubject, ALL_TERMS).andExpect(status().isOk());
        signup(kakaoSubject, ALL_TERMS).andExpect(status().isOk());

        assertThat(countMembers(kakaoSubject)).isEqualTo(1);
        assertThat(jdbcClient.sql("""
                select count(*) from housing.member_term_agreement a
                join housing.member m on m.member_id = a.member_id
                where m.kakao_subject = :subject
                """)
            .param("subject", kakaoSubject).query(Integer.class).single()).isEqualTo(3);
    }

    @Test
    void missingRequiredTermCreatesNoMember() throws Exception {
        String kakaoSubject = newKakaoSubject();

        signup(kakaoSubject, "[\"service\",\"privacy\"]")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("REQUIRED_TERMS_NOT_AGREED"));

        assertThat(countMembers(kakaoSubject)).isZero();
    }

    @Test
    void accessTokenCannotBeUsedAsSignupToken() throws Exception {
        String accessToken = jwtProvider.issueAccessToken(1L);

        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"signupToken\":\"" + accessToken + "\",\"agreedTermIds\":" + ALL_TERMS + "}"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error.code").value("SIGNUP_TOKEN_INVALID"));
    }

    @Test
    void termAgreementsNeedAccessToken() throws Exception {
        mockMvc.perform(get("/api/members/me/term-agreements"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    private ResultActions signup(String kakaoSubject, String termIdsJson) throws Exception {
        String signupToken = jwtProvider.issueSignupToken(kakaoSubject);
        return mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
            .content("{\"signupToken\":\"" + signupToken + "\",\"agreedTermIds\":" + termIdsJson + "}"));
    }

    private static String accessTokenOf(ResultActions result) throws Exception {
        return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.data.accessToken");
    }

    private int countMembers(String kakaoSubject) {
        return jdbcClient.sql("select count(*) from housing.member where kakao_subject = :subject")
            .param("subject", kakaoSubject).query(Integer.class).single();
    }

    private static String newKakaoSubject() {
        return "kakao-" + UUID.randomUUID();
    }
}
