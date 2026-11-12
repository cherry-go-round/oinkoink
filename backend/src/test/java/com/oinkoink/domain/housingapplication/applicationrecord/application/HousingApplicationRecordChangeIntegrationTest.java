package com.oinkoink.domain.housingapplication.applicationrecord.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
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
import com.oinkoink.domain.judgment.assessment.application.ClosedApplicationQueryRepository;
import com.oinkoink.domain.judgment.assessment.application.ClosedApplicationQueryRepository.ClosedApplication;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/**
 * B12·B13 입력 내용 수정, B7 앱 기록 삭제, 종료 상세(B3), 판정 요청의 종료 기록(history.records)을 실제 DB·보안 필터로
 * 본다(-242). 공고는 제주 청년매입 샘플(N-M08)이다.
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql("/notice/sample-notices.sql")
class HousingApplicationRecordChangeIntegrationTest {

    private static final String BASE_URL = "/api/me/housing-applications";
    private static final String CLOSED_LINKED = """
        {"noticeId": "N-M08", "status": "UNKNOWN", "terminationReason": "NOT_SELECTED"}
        """;
    private static final String ACTIVE_LINKED = """
        {"noticeId": "N-M08", "status": "SUBMITTED"}
        """;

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

    @Autowired
    private ClosedApplicationQueryRepository closedApplicationQuery;

    private long memberId;

    private String accessToken;

    @BeforeEach
    void createMember() {
        memberId = createMemberRow();
        accessToken = jwtProvider.issueAccessToken(memberId);
    }

    @Test
    void closedDetailShowsReasonAndContractHistory() throws Exception {
        String notSelected = create(BASE_URL, CLOSED_LINKED);
        String contracted = create(BASE_URL, """
            {"noticeId": "N-M08", "status": "CONTRACTED"}
            """);
        jdbc.sql("update housing.housing_application_record set is_completed = true "
                + "where housing_application_record_id = :id")
            .param("id", Long.parseLong(contracted)).update();

        mockMvc.perform(get(BASE_URL + "/" + notSelected).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.completed").value(true))
            .andExpect(jsonPath("$.data.terminationReason").value("NOT_SELECTED"))
            .andExpect(jsonPath("$.data.noticeId").value("N-M08"));
        mockMvc.perform(get(BASE_URL + "/" + contracted).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.completed").value(true))
            .andExpect(jsonPath("$.data.status").value("CONTRACTED"))
            .andExpect(jsonPath("$.data.terminationReason").doesNotExist());
    }

    @Test
    void answersAreReplacedAndInputVersionRisesOnlyForClosedRecordChange() throws Exception {
        PriorityCategoryOption option = formService.findChoices("N-M08").options().getFirst();
        long beforeCreate = inputVersion();
        String closed = create(BASE_URL, CLOSED_LINKED);
        long afterCreate = inputVersion();
        assertThat(afterCreate).as("종료 기록 등록도 판정 입력이 바뀐다").isEqualTo(beforeCreate + 1);
        String body = """
            {"answers": {"applicantType": {"answerState": "UNKNOWN"},
                         "priorityCategory": {"answerState": "ANSWERED", "value": "%s", "basis": "USER"}}}
            """.formatted(option.optionId());

        putJson(BASE_URL + "/" + closed + "/answers", body)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true));
        assertThat(inputVersion()).as("종료 기록이 바뀌면 +1").isEqualTo(afterCreate + 1);
        mockMvc.perform(get(BASE_URL + "/" + closed).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath("$.data.answers.applicantType.answerState").value("UNKNOWN"))
            .andExpect(jsonPath("$.data.answers.applicantType.value").doesNotExist())
            .andExpect(jsonPath("$.data.answers.supplyClass.answerState").value("NOT_PROVIDED"))
            .andExpect(jsonPath("$.data.answers.priorityCategory.optionId").value(option.optionId()))
            .andExpect(jsonPath("$.data.completed").value(true))
            .andExpect(jsonPath("$.data.terminationReason").value("NOT_SELECTED"));

        putJson(BASE_URL + "/" + closed + "/answers", body).andExpect(status().isOk());
        assertThat(inputVersion()).as("같은 값이면 그대로").isEqualTo(afterCreate + 1);

        String active = create(BASE_URL, ACTIVE_LINKED);
        putJson(BASE_URL + "/" + active + "/answers", body).andExpect(status().isOk());
        assertThat(inputVersion()).as("진행 중 기록은 판정 입력이 아니다").isEqualTo(afterCreate + 1);
    }

    @Test
    void answersErrors() throws Exception {
        String linked = create(BASE_URL, ACTIVE_LINKED);
        String manual = create(BASE_URL + "/manual", """
            {"name": "직접 입력 공고", "status": "SUBMITTED"}
            """);

        putJson(BASE_URL + "/" + linked + "/answers", """
            {"answers": {"priorityCategory": {"answerState": "ANSWERED", "value": "AT-M08-youth-general:R-NONE",
                                              "basis": "USER"}}}
            """).andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("OPTION_NOT_AVAILABLE"));
        putJson(BASE_URL + "/" + linked + "/answers", """
            {"answers": {"applicantType": {"answerState": "UNKNOWN", "value": "YOUTH"}}}
            """).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        putJson(BASE_URL + "/" + manual + "/answers", "{}")
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        putJson(BASE_URL + "/" + linked + "/manual-notice", """
            {"name": "공고"}
            """).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void manualNoticeIsReplaced() throws Exception {
        String closed = create(BASE_URL + "/manual", """
            {"name": "직접 입력 공고", "status": "UNKNOWN", "terminationReason": "WITHDRAWN"}
            """);
        long afterCreate = inputVersion();
        String body = """
            {"name": "  고친 공고 ", "agency": "LH", "url": "https://example.com/a"}
            """;

        putJson(BASE_URL + "/" + closed + "/manual-notice", body).andExpect(status().isOk());
        assertThat(inputVersion()).isEqualTo(afterCreate + 1);
        mockMvc.perform(get(BASE_URL + "/" + closed).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath("$.data.manualNotice.name").value("고친 공고"))
            .andExpect(jsonPath("$.data.manualNotice.agency").value("LH"))
            .andExpect(jsonPath("$.data.manualNotice.url").value("https://example.com/a"))
            .andExpect(jsonPath("$.data.status").value("UNKNOWN"));

        putJson(BASE_URL + "/" + closed + "/manual-notice", body).andExpect(status().isOk());
        assertThat(inputVersion()).as("같은 값이면 그대로").isEqualTo(afterCreate + 1);

        putJson(BASE_URL + "/" + closed + "/manual-notice", """
            {"name": "   "}
            """).andExpect(status().isBadRequest());
        putJson(BASE_URL + "/" + closed + "/manual-notice", """
            {"name": "공고", "url": "ftp://example.com"}
            """).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void onlyClosedRecordIsDeletedWithItsChildRows() throws Exception {
        String active = create(BASE_URL, ACTIVE_LINKED);
        String closed = create(BASE_URL, CLOSED_LINKED);
        long recordId = Long.parseLong(closed);
        jdbc.sql("""
                insert into housing.document_submission_fact (housing_application_record_id, stage, recorded_at)
                values (:id, 'REVIEW', clock_timestamp())
                """).param("id", recordId).update();
        long beforeDelete = inputVersion();

        mockMvc.perform(delete(BASE_URL + "/" + active).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_NOT_CLOSED"));
        assertThat(inputVersion()).isEqualTo(beforeDelete);

        mockMvc.perform(delete(BASE_URL + "/" + closed).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success").value(true));
        assertThat(inputVersion()).isEqualTo(beforeDelete + 1);
        assertThat(jdbc.sql("select count(*) from housing.document_submission_fact "
                + "where housing_application_record_id = :id")
            .param("id", recordId).query(Long.class).single()).isZero();
        mockMvc.perform(get(BASE_URL + "/" + closed).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isNotFound());
        mockMvc.perform(get(BASE_URL).param("scope", "CLOSED").header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(jsonPath("$.data.items.length()").value(0));
    }

    @Test
    void deletingLastRecordKeepsHistoryAwareness() throws Exception {
        jdbc.sql("update housing.member set history_awareness = 'HAS_HISTORY' where member_id = :id")
            .param("id", memberId).update();
        String closed = create(BASE_URL, CLOSED_LINKED);

        mockMvc.perform(delete(BASE_URL + "/" + closed).header(HttpHeaders.AUTHORIZATION, bearer()))
            .andExpect(status().isOk());

        assertThat(jdbc.sql("select history_awareness from housing.member where member_id = :id")
            .param("id", memberId).query(String.class).single()).isEqualTo("HAS_HISTORY");
        assertThat(closedApplicationQuery.findClosedApplications(memberId)).isEmpty();
    }

    @Test
    void closedRecordsBecomeHistoryRecords() throws Exception {
        jdbc.sql("""
                insert into housing.recruitment_unit_region (recruit_unit_id, region_code, region_scope)
                values (900001, '50110', 'REGIONAL') on conflict do nothing
                """).update();
        String linked = create(BASE_URL, CLOSED_LINKED);
        String manual = create(BASE_URL + "/manual", """
            {"name": "직접 입력 공고", "status": "CONTRACTED", "terminationReason": "OTHER"}
            """);
        create(BASE_URL, ACTIVE_LINKED);

        List<ClosedApplication> records = closedApplicationQuery.findClosedApplications(memberId);

        assertThat(records).extracting(ClosedApplication::applicationId).containsExactly(linked, manual);
        ClosedApplication linkedRecord = records.getFirst();
        assertThat(linkedRecord.source()).isEqualTo("LINKED");
        assertThat(linkedRecord.noticeId()).isEqualTo("N-M08");
        assertThat(linkedRecord.productKey()).isEqualTo("LH|PURCHASE|청년매입임대");
        assertThat(linkedRecord.regions()).containsExactly("제주특별자치도 제주시");
        assertThat(linkedRecord.terminationReason()).isEqualTo("NOT_SELECTED");
        ClosedApplication manualRecord = records.get(1);
        assertThat(manualRecord.source()).isEqualTo("MANUAL");
        assertThat(manualRecord.noticeId()).isNull();
        assertThat(manualRecord.productKey()).isNull();
        assertThat(manualRecord.regions()).isEmpty();
    }

    @Test
    void otherMembersRecordIsNotFound() throws Exception {
        String closed = create(BASE_URL, CLOSED_LINKED);
        String otherToken = jwtProvider.issueAccessToken(createMemberRow());

        mockMvc.perform(delete(BASE_URL + "/" + closed).header(HttpHeaders.AUTHORIZATION, "Bearer " + otherToken))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("APPLICATION_NOT_FOUND"));
        mockMvc.perform(put(BASE_URL + "/" + closed + "/answers")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + otherToken)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isNotFound());
        mockMvc.perform(put(BASE_URL + "/abc/manual-notice").header(HttpHeaders.AUTHORIZATION, bearer())
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"name": "공고"}
                    """))
            .andExpect(status().isNotFound());
        assertThat(closedApplicationQuery.findClosedApplications(memberId)).hasSize(1);
    }

    @Test
    void signInIsRequired() throws Exception {
        mockMvc.perform(delete(BASE_URL + "/1")).andExpect(status().isUnauthorized());
        mockMvc.perform(put(BASE_URL + "/1/answers").contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isUnauthorized());
        mockMvc.perform(put(BASE_URL + "/1/manual-notice").contentType(MediaType.APPLICATION_JSON).content("""
                {"name": "공고"}
                """))
            .andExpect(status().isUnauthorized());
    }

    private long createMemberRow() {
        return jdbc.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "application-record-change-" + UUID.randomUUID())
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

    private long inputVersion() {
        return jdbc.sql("select input_version from housing.member where member_id = :id")
            .param("id", memberId).query(Long.class).single();
    }

    private String bearer() {
        return "Bearer " + accessToken;
    }
}
