package com.oinkoink.domain.housingapplication.applicationrecord.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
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
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.PriorityCategoryOption;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/**
 * B10·B11(-310)을 실제 DB·보안 필터로 등록하고 B2·B3에서 읽는다. 공고는 제주 청년매입 샘플(N-M08, 신청 구분 하나)이다.
 * 신청 구분이 여럿인 공고의 규칙은 {@link HousingApplicationRecordRulesTest}가 본다.
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class HousingApplicationRecordIntegrationTest {

    private static final String LINKED_URL = "/api/me/housing-applications";
    private static final String MANUAL_URL = "/api/me/housing-applications/manual";
    private static final String NOTICE = "N-M08";
    private static final String TRACK = "AT-M08-youth-general";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtProvider jwtProvider;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private JsonMapper mapper;

    @Autowired
    private HousingApplicationFormService formService;

    private long memberId;

    private String accessToken;

    @BeforeEach
    void createMember() {
        memberId = jdbc.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "application-record-" + UUID.randomUUID())
            .query(Long.class).single();
        accessToken = jwtProvider.issueAccessToken(memberId);
    }

    @Test
    void linkedRecordIsSavedAndReadByListAndDetail() throws Exception {
        PriorityCategoryOption option = formService.findChoices(NOTICE).options().getFirst();
        long inputVersion = inputVersion();

        String applicationId = createdId(postJson(LINKED_URL, """
            {"noticeId": "N-M08",
             "answers": {"applicantType": {"answerState": "NOT_PROVIDED"},
                         "supplyClass": {"answerState": "UNKNOWN"},
                         "priorityCategory": {"answerState": "ANSWERED", "value": "%s", "basis": "USER"}},
             "status": "SUBMITTED"}
            """.formatted(option.optionId()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.data.source").value("LINKED"))
            .andExpect(jsonPath("$.data.noticeId").value(NOTICE))
            .andExpect(jsonPath("$.data.trackId").value(TRACK))
            .andExpect(jsonPath("$.data.answers.applicantType.answerState").value("NOT_PROVIDED"))
            .andExpect(jsonPath("$.data.answers.supplyClass.answerState").value("UNKNOWN"))
            .andExpect(jsonPath("$.data.answers.supplyClass.value").doesNotExist())
            .andExpect(jsonPath("$.data.answers.priorityCategory.rank").value(option.rank()))
            .andExpect(jsonPath("$.data.answers.priorityCategory.conditionId").value(option.conditionId()))
            .andExpect(jsonPath("$.data.answers.priorityCategory.value").doesNotExist())
            .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
            .andExpect(jsonPath("$.data.completed").value(false)));

        Map<String, Object> row = jdbc.sql("""
                select registration_kind, notice_version_id, rule_revision, apply_track_id, answers_json::text,
                       is_completed, termination_reason
                from housing.housing_application_record where housing_application_record_id = :id
                """).param("id", Long.parseLong(applicationId)).query().singleRow();
        assertThat(row).containsEntry("registration_kind", "LINKED").containsEntry("notice_version_id", 900001L)
            .containsEntry("apply_track_id", 900001L).containsEntry("is_completed", false);
        assertThat(mapper.readTree((String)row.get("answers_json")).path("supplyClass").toString())
            .isEqualTo("{\"answerState\":\"UNKNOWN\"}");
        assertThat(inputVersion()).as("입력 버전은 그대로").isEqualTo(inputVersion);

        mockMvc.perform(get(LINKED_URL).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].applicationId").value(applicationId))
            .andExpect(jsonPath("$.data.items[0].applicantType").value("YOUTH"))
            .andExpect(jsonPath("$.data.items[0].priorityCategory.answerState").value("ANSWERED"))
            .andExpect(jsonPath("$.data.items[0].priorityCategory.rank").value(option.rank()));
        mockMvc.perform(get(LINKED_URL + "/" + applicationId).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.track.trackId").value(TRACK))
            .andExpect(jsonPath("$.data.answers.supplyClass.answerState").value("UNKNOWN"))
            .andExpect(jsonPath("$.data.answers.priorityCategory.conditionId").value(option.conditionId()))
            .andExpect(jsonPath("$.data.answers.priorityCategory.optionId").value(option.optionId()));
    }

    @Test
    void terminatedRecordGoesToClosedListAndSameNoticeCanBeRegisteredAgain() throws Exception {
        String body = """
            {"noticeId": "N-M08", "status": "UNKNOWN", "terminationReason": "NOT_SELECTED"}
            """;
        String first = createdId(postJson(LINKED_URL, body)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.data.completed").value(true))
            .andExpect(jsonPath("$.data.terminationReason").value("NOT_SELECTED"))
            .andExpect(jsonPath("$.data.trackId").value(TRACK))
            .andExpect(jsonPath("$.data.answers.priorityCategory.answerState").value("NOT_PROVIDED")));
        String second = createdId(postJson(LINKED_URL, body).andExpect(status().isCreated()));

        assertThat(second).isNotEqualTo(first);
        mockMvc.perform(get(LINKED_URL).param("scope", "CLOSED").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath("$.data.items.length()").value(2))
            .andExpect(jsonPath("$.data.items[0].completed").value(true))
            .andExpect(jsonPath("$.data.items[0].status").value("UNKNOWN"));
        mockMvc.perform(get(LINKED_URL).param("scope", "ACTIVE").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath("$.data.items.length()").value(0));
    }

    @Test
    void linkedErrors() throws Exception {
        postJson(LINKED_URL, """
            {"noticeId": "N-NONE", "status": "SUBMITTED"}
            """).andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("NOTICE_NOT_FOUND"));
        postJson(LINKED_URL, """
            {"noticeId": "N-M08", "status": "SUBMITTED",
             "answers": {"priorityCategory": {"answerState": "ANSWERED", "value": "AT-M08-youth-general:R-NONE",
                                              "basis": "USER"}}}
            """).andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("OPTION_NOT_AVAILABLE"));
        postJson(LINKED_URL, """
            {"noticeId": "N-M08", "status": "SUBMITTED",
             "answers": {"applicantType": {"answerState": "UNKNOWN", "value": "YOUTH"}}}
            """).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        postJson(LINKED_URL, """
            {"noticeId": "N-M08"}
            """).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        postJson(LINKED_URL, """
            {"noticeId": "N-M08", "status": "CLOSED"}
            """).andExpect(status().isBadRequest());
        assertThat(recordCount()).isZero();
    }

    @Test
    void manualRecordIsSavedAndReadByDetail() throws Exception {
        String applicationId = createdId(postJson(MANUAL_URL, """
            {"name": "  제주 청년 매입임대 2차 ", "status": "SUBMITTED", "agency": "", "url": "https://example.com/n"}
            """)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.data.source").value("MANUAL"))
            .andExpect(jsonPath("$.data.noticeId").doesNotExist())
            .andExpect(jsonPath("$.data.manualNotice.name").value("제주 청년 매입임대 2차"))
            .andExpect(jsonPath("$.data.manualNotice.agency").doesNotExist())
            .andExpect(jsonPath("$.data.manualNotice.url").value("https://example.com/n")));

        mockMvc.perform(get(LINKED_URL + "/" + applicationId).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.noticeId").doesNotExist())
            .andExpect(jsonPath("$.data.manualNotice.name").value("제주 청년 매입임대 2차"))
            .andExpect(jsonPath("$.data.manualNotice.url").value("https://example.com/n"))
            .andExpect(jsonPath("$.data.answers").doesNotExist());
        mockMvc.perform(get(LINKED_URL).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath("$.data.items[0].noticeTitle").value("제주 청년 매입임대 2차"));
    }

    @Test
    void manualErrors() throws Exception {
        postJson(MANUAL_URL, """
            {"name": "   ", "status": "SUBMITTED"}
            """).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        postJson(MANUAL_URL, """
            {"name": "공고", "status": "SUBMITTED", "url": "javascript:alert(1)"}
            """).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        assertThat(recordCount()).isZero();
    }

    @Test
    void signInIsRequired() throws Exception {
        mockMvc.perform(post(LINKED_URL).contentType(MediaType.APPLICATION_JSON).content("""
                {"noticeId": "N-M08", "status": "SUBMITTED"}
                """))
            .andExpect(status().isUnauthorized());
        mockMvc.perform(post(MANUAL_URL).contentType(MediaType.APPLICATION_JSON).content("""
                {"name": "공고", "status": "SUBMITTED"}
                """))
            .andExpect(status().isUnauthorized());
    }

    private ResultActions postJson(String url, String body) throws Exception {
        return mockMvc.perform(post(url).header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String createdId(ResultActions result) throws Exception {
        return mapper.readTree(result.andReturn().getResponse().getContentAsString())
            .path("data").path("applicationId").asString();
    }

    private long inputVersion() {
        return jdbc.sql("select input_version from housing.member where member_id = :id")
            .param("id", memberId).query(Long.class).single();
    }

    private long recordCount() {
        return jdbc.sql("select count(*) from housing.housing_application_record where member_id = :id")
            .param("id", memberId).query(Long.class).single();
    }

    private String bearer() {
        return "Bearer " + accessToken;
    }
}
