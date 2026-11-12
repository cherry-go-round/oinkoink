package com.oinkoink.domain.housingapplication.applicationrecord.presentation.status;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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

import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/**
 * B4 상태 변경, B5 제출 기록, B6 제출 취소를 실제 DB·보안 필터로 본다(-186). 공고는 제주 청년매입 샘플(N-M08)이며 공급 틀은
 * 매입임대라 신청 흐름에 HOUSING_SELECTED가 없다.
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class HousingApplicationStatusIntegrationTest {

    private static final String BASE_URL = "/api/me/housing-applications";
    private static final String ACTIVE_LINKED = """
        {"noticeId": "N-M08", "status": "SUBMITTED"}
        """;
    private static final String CONTRACTED_LINKED = """
        {"noticeId": "N-M08", "status": "CONTRACTED"}
        """;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtProvider jwtProvider;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private JsonMapper mapper;

    private long memberId;

    private String accessToken;

    @BeforeEach
    void createMember() {
        memberId = createMemberRow();
        accessToken = jwtProvider.issueAccessToken(memberId);
    }

    @Test
    void statusSkipsStagesAndRaisesInputVersionOnlyOnRealChange() throws Exception {
        String id = create(BASE_URL, ACTIVE_LINKED);
        long before = inputVersion();

        putJson(BASE_URL + "/" + id + "/status", """
            {"status": "CONTRACTED"}
            """).andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true));
        assertThat(inputVersion()).as("값이 바뀌면 +1").isEqualTo(before + 1);
        assertThat(currentStatus(id)).isEqualTo("CONTRACTED");
        assertThat(isCompleted(id)).isFalse();
        assertThat(contractFactCount(id)).as("계약 완료로 바뀌면 사실 1건").isEqualTo(1);

        putJson(BASE_URL + "/" + id + "/status", """
            {"status": "CONTRACTED"}
            """).andExpect(status().isOk());
        assertThat(inputVersion()).as("같은 값이면 그대로").isEqualTo(before + 1);
        assertThat(contractFactCount(id)).as("같은 값이면 사실도 그대로").isEqualTo(1);
    }

    @Test
    void statusNotInFlowIsRejected() throws Exception {
        String id = create(BASE_URL, ACTIVE_LINKED);
        long before = inputVersion();

        putJson(BASE_URL + "/" + id + "/status", """
            {"status": "HOUSING_SELECTED"}
            """).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("STATUS_NOT_IN_FLOW"));
        assertThat(inputVersion()).isEqualTo(before);
        assertThat(currentStatus(id)).isEqualTo("SUBMITTED");
    }

    @Test
    void manualRecordAcceptsEveryProgressStatus() throws Exception {
        String id = create(BASE_URL + "/manual", """
            {"name": "직접 입력 공고", "status": "SUBMITTED"}
            """);

        putJson(BASE_URL + "/" + id + "/status", """
            {"status": "HOUSING_SELECTED"}
            """).andExpect(status().isOk());
        assertThat(currentStatus(id)).as("절차가 없으면 물색형 상태도 받는다").isEqualTo("HOUSING_SELECTED");

        putJson(BASE_URL + "/" + id + "/status", """
            {"status": "DOCUMENT_TARGET"}
            """).andExpect(status().isOk());
        assertThat(currentStatus(id)).isEqualTo("DOCUMENT_TARGET");
    }

    @Test
    void closedWithReasonKeepsProgressStatusAndRaisesInputVersion() throws Exception {
        String id = create(BASE_URL, ACTIVE_LINKED);
        long before = inputVersion();

        putJson(BASE_URL + "/" + id + "/status", """
            {"status": "CLOSED", "terminationReason": "WITHDRAWN"}
            """).andExpect(status().isOk());
        assertThat(inputVersion()).isEqualTo(before + 1);
        assertThat(currentStatus(id)).as("진행 상태는 마지막 값을 둔다").isEqualTo("SUBMITTED");
        assertThat(isCompleted(id)).isTrue();

        mockMvc.perform(get(BASE_URL + "/" + id).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath("$.data.completed").value(true))
            .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
            .andExpect(jsonPath("$.data.terminationReason").value("WITHDRAWN"));
    }

    @Test
    void contractCompletedClosesOnlyFromContracted() throws Exception {
        String contracted = create(BASE_URL, CONTRACTED_LINKED);
        putJson(BASE_URL + "/" + contracted + "/status", """
            {"status": "CLOSED", "terminationReason": "CONTRACT_COMPLETED"}
            """).andExpect(status().isOk());
        assertThat(isCompleted(contracted)).isTrue();
        assertThat(currentStatus(contracted)).isEqualTo("CONTRACTED");
        mockMvc.perform(get(BASE_URL + "/" + contracted).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath("$.data.completed").value(true))
            .andExpect(jsonPath("$.data.status").value("CONTRACTED"))
            .andExpect(jsonPath("$.data.terminationReason").doesNotExist());

        String submitted = create(BASE_URL, ACTIVE_LINKED);
        putJson(BASE_URL + "/" + submitted + "/status", """
            {"status": "CLOSED", "terminationReason": "CONTRACT_COMPLETED"}
            """).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("STATUS_NOT_IN_FLOW"));
        assertThat(isCompleted(submitted)).isFalse();
    }

    @Test
    void statusValidationErrors() throws Exception {
        String id = create(BASE_URL, ACTIVE_LINKED);

        putJson(BASE_URL + "/" + id + "/status", """
            {"status": "CLOSED"}
            """).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        putJson(BASE_URL + "/" + id + "/status", """
            {"status": "SUBMITTED", "terminationReason": "WITHDRAWN"}
            """).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        putJson(BASE_URL + "/" + id + "/status", "{}").andExpect(status().isBadRequest());
        putJson(BASE_URL + "/" + id + "/status", """
            {"status": "NOPE"}
            """).andExpect(status().isBadRequest());
    }

    @Test
    void submissionIsRecordedAndCancelled() throws Exception {
        String id = create(BASE_URL, ACTIVE_LINKED);
        long before = inputVersion();

        putSubmission(id, "REVIEW").andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true));
        assertThat(inputVersion()).isEqualTo(before + 1);
        assertThat(submissionCount(id)).isEqualTo(1);

        putSubmission(id, "REVIEW").andExpect(status().isOk());
        assertThat(inputVersion()).as("이미 있으면 그대로").isEqualTo(before + 1);

        mockMvc.perform(get(BASE_URL + "/" + id).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath("$.data.submissions[0].stage").value("REVIEW"))
            .andExpect(jsonPath("$.data.submissions[0].submittedOn").doesNotExist());

        mockMvc.perform(delete(BASE_URL + "/" + id + "/submissions/REVIEW")
                .header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk());
        assertThat(inputVersion()).isEqualTo(before + 2);
        assertThat(submissionCount(id)).isZero();

        mockMvc.perform(delete(BASE_URL + "/" + id + "/submissions/REVIEW")
                .header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk());
        assertThat(inputVersion()).as("없어도 성공·그대로").isEqualTo(before + 2);
    }

    @Test
    void submissionRejectedOnClosedRecord() throws Exception {
        String closed = create(BASE_URL, """
            {"noticeId": "N-M08", "status": "UNKNOWN", "terminationReason": "NOT_SELECTED"}
            """);

        putSubmission(closed, "REVIEW").andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_CLOSED"));
        mockMvc.perform(delete(BASE_URL + "/" + closed + "/submissions/REVIEW")
                .header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_CLOSED"));
    }

    @Test
    void unknownStageIsBadRequest() throws Exception {
        String id = create(BASE_URL, ACTIVE_LINKED);
        putSubmission(id, "NOPE").andExpect(status().isBadRequest());
    }

    @Test
    void otherMembersRecordIsNotFound() throws Exception {
        String id = create(BASE_URL, ACTIVE_LINKED);
        String otherToken = "Bearer " + jwtProvider.issueAccessToken(createMemberRow());

        mockMvc.perform(put(BASE_URL + "/" + id + "/status").header(HttpHeaders.AUTHORIZATION, otherToken)
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"status": "CONTRACTED"}
                    """))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_NOT_FOUND"));
        mockMvc.perform(put(BASE_URL + "/" + id + "/submissions/REVIEW")
                .header(HttpHeaders.AUTHORIZATION, otherToken))
            .andExpect(status().isNotFound());
        mockMvc.perform(put(BASE_URL + "/abc/status").header(HttpHeaders.AUTHORIZATION, bearer())
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"status": "CONTRACTED"}
                    """))
            .andExpect(status().isNotFound());
    }

    @Test
    void signInIsRequired() throws Exception {
        mockMvc.perform(put(BASE_URL + "/1/status").contentType(MediaType.APPLICATION_JSON).content("""
                {"status": "CONTRACTED"}
                """)).andExpect(status().isUnauthorized());
        mockMvc.perform(put(BASE_URL + "/1/submissions/REVIEW")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete(BASE_URL + "/1/submissions/REVIEW")).andExpect(status().isUnauthorized());
    }

    private long createMemberRow() {
        return jdbc.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "application-status-" + UUID.randomUUID())
            .query(Long.class).single();
    }

    private String create(String url, String body) throws Exception {
        ResultActions result = mockMvc.perform(post(url).header(HttpHeaders.AUTHORIZATION, bearer())
                .contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated());
        return mapper.readTree(result.andReturn().getResponse().getContentAsString())
            .path("data").path("applicationId").asString();
    }

    private ResultActions putJson(String url, String body) throws Exception {
        return mockMvc.perform(put(url).header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions putSubmission(String applicationId, String stage) throws Exception {
        return mockMvc.perform(put(BASE_URL + "/" + applicationId + "/submissions/" + stage)
            .header(HttpHeaders.AUTHORIZATION, bearer()));
    }

    private String currentStatus(String applicationId) {
        return jdbc.sql("select current_status from housing.housing_application_record "
                + "where housing_application_record_id = :id")
            .param("id", Long.parseLong(applicationId)).query(String.class).single();
    }

    private boolean isCompleted(String applicationId) {
        return jdbc.sql("select is_completed from housing.housing_application_record "
                + "where housing_application_record_id = :id")
            .param("id", Long.parseLong(applicationId)).query(Boolean.class).single();
    }

    private long contractFactCount(String applicationId) {
        return jdbc.sql("select jsonb_array_length(contract_facts_json) from housing.housing_application_record "
                + "where housing_application_record_id = :id")
            .param("id", Long.parseLong(applicationId)).query(Long.class).single();
    }

    private long submissionCount(String applicationId) {
        return jdbc.sql("select count(*) from housing.document_submission_fact "
                + "where housing_application_record_id = :id")
            .param("id", Long.parseLong(applicationId)).query(Long.class).single();
    }

    private long inputVersion() {
        return jdbc.sql("select input_version from housing.member where member_id = :id")
            .param("id", memberId).query(Long.class).single();
    }

    private String bearer() {
        return "Bearer " + accessToken;
    }
}
