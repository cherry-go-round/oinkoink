package com.oinkoink.domain.member.profile.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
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
 * 내 정보 단계 수정·저장 전 확인(CHG -244)을 실제 DB·보안 필터로 확인한다. 수정은 온보딩 칸에 온보딩 단계 저장과 같은
 * 규칙을 쓰고, 고친 추가 질문 칸도 함께 저장한다(-517). 확인은 저장하지 않고 바뀔 항목과 영향 공고 수만 돌려준다.
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ProfileEditIntegrationTest {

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
            .param("subject", "profile-edit-" + UUID.randomUUID())
            .query(Long.class).single();
        accessToken = jwtProvider.issueAccessToken(memberId);
    }

    @Test
    @DisplayName("단계 수정은 값이 바뀔 때만 입력 버전을 한 번 올리고 금액 입력일을 찍으며 전체 프로필을 돌려준다")
    void savesStepBumpsVersionOnceAndReturnsProfile() throws Exception {
        long start = inputVersion();

        saveStep(6, """
            {"answers": [{"key": "applicant_monthly_income", "state": "ANSWERED", "value": 2800000},
                         {"key": "applicant_total_assets", "state": "ANSWERED", "value": 30000000},
                         {"key": "owns_car", "state": "ANSWERED", "value": false}]}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.categories.length()").value(8))
            .andExpect(jsonPath(item(6, "applicant_monthly_income") + ".value").value(2800000))
            .andExpect(jsonPath(item(6, "applicant_monthly_income") + ".asOf").exists());
        assertThat(inputVersion()).as("한 단계 여러 항목 저장은 +1 한 번").isEqualTo(start + 1);

        saveStep(6, """
            {"answers": [{"key": "applicant_monthly_income", "state": "ANSWERED", "value": 2800000},
                         {"key": "applicant_total_assets", "state": "ANSWERED", "value": 30000000},
                         {"key": "owns_car", "state": "ANSWERED", "value": false}]}
            """).andExpect(status().isOk());
        assertThat(inputVersion()).as("같은 값 다시 저장은 버전 유지").isEqualTo(start + 1);
    }

    @Test
    @DisplayName("저장 전 확인은 저장하지 않고 바뀔 항목과 영향 공고 수(기록 없으면 0)를 돌려준다")
    void previewReportsChangesWithoutSaving() throws Exception {
        saveStep(3, """
            {"answers": [{"key": "is_married_or_engaged", "state": "ANSWERED", "value": false}]}
            """).andExpect(status().isOk());

        previewStep(3, """
            {"answers": [{"key": "is_married_or_engaged", "state": "ANSWERED", "value": true},
                         {"key": "is_engaged", "state": "ANSWERED", "value": true}]}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.affectedNoticeCount").value(0))
            .andExpect(jsonPath(change("is_married_or_engaged") + ".previousValue").value(false))
            .andExpect(jsonPath(change("is_married_or_engaged") + ".newValue").value(true));

        // 확인은 저장하지 않는다
        mockMvc.perform(get("/api/members/me/profile").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath(item(3, "is_married_or_engaged") + ".value").value(false));
    }

    @Test
    @DisplayName("없는 단계·받을 수 없는 답은 거부하고, 두 경로 모두 토큰이 필요하다")
    void rejectsBadInputAndRequiresToken() throws Exception {
        saveStep(9, "{\"answers\": []}")
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("ONBOARDING_STEP_NOT_FOUND"));
        saveStep(2, """
            {"answers": [{"key": "is_job_seeker", "state": "UNKNOWN"}]}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("PROFILE_ANSWER_NOT_SKIPPABLE"));

        mockMvc.perform(put("/api/members/me/profile/steps/1").contentType(MediaType.APPLICATION_JSON)
            .content("{\"answers\": []}")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/members/me/profile/steps/1/change-preview")
            .contentType(MediaType.APPLICATION_JSON).content("{\"answers\": []}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("단계 수정은 고친 추가 질문 칸도 저장하고, U3 additionalAnswers로 돌려주며, 입력 버전은 요청 하나에 한 번 오른다")
    void savesAdditionalAnswersWithStep() throws Exception {
        long start = inputVersion();

        saveStep(2, """
            {"answers": [{"key": "is_university_student", "state": "ANSWERED", "value": false}],
             "additionalAnswers": [{"key": "is_artist", "state": "ANSWERED", "value": true},
                                   {"key": "is_sme_worker", "state": "ANSWERED", "value": true},
                                   {"key": "sme_employment_months", "state": "ANSWERED", "value": 24},
                                   {"key": "is_coal_miner", "state": "UNKNOWN"}]}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath(additional("is_artist") + ".value").value(true))
            .andExpect(jsonPath(additional("is_artist") + ".source").value("ONBOARDING"))
            .andExpect(jsonPath(additional("sme_employment_months") + ".value").value(24))
            .andExpect(jsonPath(additional("is_coal_miner") + ".state").value("UNKNOWN"))
            .andExpect(jsonPath("$.data.noticeAnswers.length()").value(0));
        assertThat(inputVersion()).as("온보딩 칸과 추가 질문 칸을 함께 저장해도 +1 한 번").isEqualTo(start + 1);

        saveStep(2, """
            {"answers": [],
             "additionalAnswers": [{"key": "is_artist", "state": "ANSWERED", "value": true}]}
            """).andExpect(status().isOk());
        assertThat(inputVersion()).as("같은 값 다시 저장은 버전 유지").isEqualTo(start + 1);
    }

    @Test
    @DisplayName("앞 질문을 아니요로 바꾸면 뒤 칸이 해당 없음이 되고, 칼럼 없는 앞 질문의 뒤 칸은 해당 없음으로 직접 비운다")
    void clearsFollowUpFields() throws Exception {
        saveStep(2, """
            {"answers": [],
             "additionalAnswers": [{"key": "is_sme_worker", "state": "ANSWERED", "value": true},
                                   {"key": "sme_employment_months", "state": "ANSWERED", "value": 24}]}
            """).andExpect(status().isOk());

        saveStep(2, """
            {"answers": [],
             "additionalAnswers": [{"key": "is_sme_worker", "state": "ANSWERED", "value": false}]}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath(additional("sme_employment_months") + ".state").value("NOT_APPLICABLE"));

        saveStep(5, """
            {"answers": [],
             "additionalAnswers": [{"key": "last_house_disposal_date", "state": "NOT_APPLICABLE"}]}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath(additional("last_house_disposal_date") + ".state").value("NOT_APPLICABLE"));
    }

    @Test
    @DisplayName("공고에서 답한 칸을 내 정보에서 고치면 「공고에서 답함」 출처에서 빠진다")
    void removesNoticeSourceWhenEditedInMyInfo() throws Exception {
        saveStep(2, """
            {"answers": [],
             "additionalAnswers": [{"key": "is_artist", "state": "ANSWERED", "value": true}]}
            """).andExpect(status().isOk());
        jdbcClient.sql("""
                update housing.member_profile_checklist set notice_answered_keys = '{is_artist}'
                where member_id = :id
                """)
            .param("id", memberId).update();
        mockMvc.perform(get("/api/members/me/profile").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath(additional("is_artist") + ".source").value("NOTICE"))
            .andExpect(jsonPath("$.data.noticeAnswers[0].key").value("is_artist"));

        saveStep(2, """
            {"answers": [],
             "additionalAnswers": [{"key": "is_artist", "state": "ANSWERED", "value": false}]}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath(additional("is_artist") + ".source").value("ONBOARDING"))
            .andExpect(jsonPath("$.data.noticeAnswers.length()").value(0));
    }

    @Test
    @DisplayName("추가 질문 칸이 아니거나 받을 수 없는 답이면 거부하고 아무것도 저장하지 않는다")
    void rejectsInvalidAdditionalAnswers() throws Exception {
        long start = inputVersion();

        saveStep(1, """
            {"answers": [], "additionalAnswers": [{"key": "birth_date", "state": "ANSWERED", "value": "1999-01-01"}]}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("PROFILE_ANSWER_INVALID"));
        saveStep(2, """
            {"answers": [], "additionalAnswers": [{"key": "is_artist", "state": "NOT_APPLICABLE"}]}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("PROFILE_ANSWER_INVALID"));
        saveStep(2, """
            {"answers": [], "additionalAnswers": [{"key": "is_artist", "state": "ANSWERED", "value": "yes"}]}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("PROFILE_ANSWER_INVALID"));
        saveStep(7, """
            {"answers": [], "additionalAnswers": [{"key": "minor_head_exception_type", "state": "UNKNOWN"}]}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("PROFILE_ANSWER_NOT_SKIPPABLE"));
        saveStep(3, """
            {"answers": [{"key": "is_married_or_engaged", "state": "ANSWERED", "value": false}],
             "additionalAnswers": [{"key": "no_such_key", "state": "ANSWERED", "value": true}]}
            """).andExpect(status().isBadRequest());

        assertThat(inputVersion()).as("거부한 요청은 온보딩 칸도 저장하지 않는다").isEqualTo(start);
    }

    private ResultActions saveStep(int step, String body) throws Exception {
        return mockMvc.perform(put("/api/members/me/profile/steps/" + step)
            .header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
    }

    private ResultActions previewStep(int step, String body) throws Exception {
        return mockMvc.perform(post("/api/members/me/profile/steps/" + step + "/change-preview")
            .header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
    }

    private static String item(int step, String key) {
        return "$.data.categories[" + (step - 1) + "].items[?(@.key == '" + key + "')]";
    }

    private static String additional(String key) {
        return "$.data.additionalAnswers[?(@.key == '" + key + "')]";
    }

    private static String change(String key) {
        return "$.data.changes[?(@.key == '" + key + "')]";
    }

    private long inputVersion() {
        return jdbcClient.sql("select input_version from housing.member where member_id = :id")
            .param("id", memberId).query(Long.class).single();
    }

    private String bearer() {
        return "Bearer " + accessToken;
    }
}
