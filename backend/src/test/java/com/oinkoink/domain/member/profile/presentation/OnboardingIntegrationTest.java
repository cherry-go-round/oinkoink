package com.oinkoink.domain.member.profile.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.OffsetDateTime;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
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

import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 온보딩 단계 저장·완료·프로필 조회(U1~U3)를 실제 DB·보안 필터로 확인한다(-281). 예시 회원은 인계서 6절의 민수다.
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class OnboardingIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtProvider jwtProvider;

    @Autowired
    private JdbcClient jdbcClient;

    private long memberId;

    private String accessToken;

    @BeforeEach
    void createMember() {
        memberId = jdbcClient.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "onboarding-" + UUID.randomUUID())
            .query(Long.class).single();
        accessToken = jwtProvider.issueAccessToken(memberId);
    }

    @Test
    void minsuCompletesOnboardingAndSeesProfile() throws Exception {
        saveMinsuSteps();

        mockMvc.perform(post("/api/members/me/onboarding/complete").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.onboardingCompleted").value(true))
            .andExpect(jsonPath("$.data.resumeStep").doesNotExist());

        mockMvc.perform(get("/api/members/me/profile").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.categories.length()").value(8))
            .andExpect(jsonPath(item(1, "residence_move_in_date") + ".state").value("UNKNOWN"))
            .andExpect(jsonPath(item(1, "co_registered_counts") + ".value.PARENT").value(1))
            .andExpect(jsonPath(item(3, "marriage_date") + ".state").value("NOT_APPLICABLE"))
            .andExpect(jsonPath(item(6, "applicant_monthly_income") + ".value").value(2800000))
            .andExpect(jsonPath(item(6, "applicant_monthly_income") + ".source").value("ONBOARDING"))
            .andExpect(jsonPath(item(7, "welfare_qualifications") + ".state").value("NOT_APPLICABLE"))
            .andExpect(jsonPath(item(7, "registered_disabled_relations") + ".state").value("ANSWERED"))
            .andExpect(jsonPath(item(8, "subscription_payment_count") + ".state").value("UNKNOWN"))
            .andExpect(jsonPath("$.data.children.length()").value(0))
            .andExpect(jsonPath("$.data.noticeAnswers.length()").value(0));

        assertThat(jdbcClient.sql("select profile_completed_at from housing.member where member_id = :id")
            .param("id", memberId).query(OffsetDateTime.class).optional()).isPresent();
    }

    @Test
    void inputVersionRisesOnceAndOnlyOnRealChange() throws Exception {
        long start = inputVersion();

        saveStep(1, minsuStepOne()).andExpect(status().isOk());
        assertThat(inputVersion()).as("한 단계 여러 항목 저장은 +1 한 번").isEqualTo(start + 1);

        saveStep(1, minsuStepOne()).andExpect(status().isOk());
        assertThat(inputVersion()).as("같은 값 다시 저장은 그대로").isEqualTo(start + 1);

        saveStep(4, """
            {"answers": [{"key": "has_children", "state": "ANSWERED", "value": true}],
             "children": [{"birthDate": "2020-03-12", "residentTogether": true}, {"birthDate": "2099-01-01"}]}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.children.length()").value(2))
            .andExpect(jsonPath("$.data.children[1].fetus").value(true))
            .andExpect(jsonPath("$.data.children[1].residentTogetherState").value("NOT_APPLICABLE"));
        assertThat(inputVersion()).isEqualTo(start + 2);
    }

    @Test
    void rejectsBadAnswersAndEarlyCompletion() throws Exception {
        saveStep(2, """
            {"answers": [{"key": "is_job_seeker", "state": "UNKNOWN"}]}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("PROFILE_ANSWER_NOT_SKIPPABLE"));
        saveStep(2, """
            {"answers": [{"key": "owns_house", "state": "ANSWERED", "value": true}]}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("PROFILE_ANSWER_INVALID"));
        saveStep(6, """
            {"answers": [{"key": "applicant_monthly_income", "state": "ANSWERED", "value": "많음"}]}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("PROFILE_ANSWER_INVALID"));
        saveStep(9, "{\"answers\": []}")
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("ONBOARDING_STEP_NOT_FOUND"));

        saveStep(1, minsuStepOne()).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.resumeStep").value(2));
        mockMvc.perform(post("/api/members/me/onboarding/complete").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("ONBOARDING_INCOMPLETE"));
    }

    @Test
    void requiresAccessToken() throws Exception {
        mockMvc.perform(get("/api/members/me/profile")).andExpect(status().isUnauthorized());
    }

    private void saveMinsuSteps() throws Exception {
        saveStep(1, minsuStepOne()).andExpect(status().isOk());
        saveStep(2, """
            {"answers": [{"key": "is_university_student", "state": "ANSWERED", "value": false},
                         {"key": "is_job_seeker", "state": "ANSWERED", "value": false}]}
            """).andExpect(status().isOk());
        saveStep(3, """
            {"answers": [{"key": "is_married_or_engaged", "state": "ANSWERED", "value": false}]}
            """).andExpect(status().isOk());
        saveStep(4, """
            {"answers": [{"key": "has_children", "state": "ANSWERED", "value": false}]}
            """).andExpect(status().isOk());
        saveStep(5, """
            {"answers": [{"key": "owns_house", "state": "ANSWERED", "value": false},
                         {"key": "household_member_owns_house", "state": "ANSWERED", "value": false}]}
            """).andExpect(status().isOk());
        saveStep(6, """
            {"answers": [{"key": "applicant_monthly_income", "state": "ANSWERED", "value": 2800000},
                         {"key": "applicant_total_assets", "state": "ANSWERED", "value": 30000000},
                         {"key": "owns_car", "state": "ANSWERED", "value": false}]}
            """).andExpect(status().isOk());
        saveStep(7, """
            {"answers": [{"key": "welfare_qualifications", "state": "ANSWERED", "value": []},
                         {"key": "registered_disabled_relations", "state": "ANSWERED", "value": []}]}
            """).andExpect(status().isOk());
        saveStep(8, """
            {"answers": [{"key": "has_subscription_account", "state": "ANSWERED", "value": true},
                         {"key": "subscription_join_date", "state": "ANSWERED", "value": "2020-01-10"},
                         {"key": "subscription_payment_count", "state": "UNKNOWN"},
                         {"key": "subscription_payment_amount", "state": "ANSWERED", "value": 3000000}]}
            """).andExpect(status().isOk());
    }

    // 민수: 어머니와 같은 등본, 전입일은 넘어감
    private static String minsuStepOne() {
        return """
            {"answers": [{"key": "birth_date", "state": "ANSWERED", "value": "1999-03-02"},
                         {"key": "residence_sido", "state": "ANSWERED", "value": "경기도"},
                         {"key": "residence_sigungu", "state": "ANSWERED", "value": "경기도 의정부시"},
                         {"key": "residence_move_in_date", "state": "UNKNOWN"},
                         {"key": "has_co_registered_members", "state": "ANSWERED", "value": true},
                         {"key": "co_registered_relations", "state": "ANSWERED", "value": ["PARENT"]},
                         {"key": "co_registered_counts", "state": "ANSWERED", "value": {"PARENT": 1}},
                         {"key": "is_household_head", "state": "ANSWERED", "value": false}]}
            """;
    }

    private ResultActions saveStep(int step, String body) throws Exception {
        return mockMvc.perform(put("/api/members/me/onboarding/steps/" + step)
            .header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
    }

    private static String item(int step, String key) {
        return "$.data.categories[" + (step - 1) + "].items[?(@.key == '" + key + "')]";
    }

    private long inputVersion() {
        return jdbcClient.sql("select input_version from housing.member where member_id = :id")
            .param("id", memberId).query(Long.class).single();
    }

    private String bearer() {
        return "Bearer " + accessToken;
    }
}
