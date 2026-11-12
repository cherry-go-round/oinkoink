package com.oinkoink.domain.member.profile.presentation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 세대원 행 맞추기(온보딩 인원)와 세대원 카드·자녀 추가 API(A24~A27)를 실제 DB·보안 필터로 확인한다(-455).
 */
@SpringBootTest(properties = "management.server.port=0")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class HouseholdIntegrationTest {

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
        memberId = createMemberRow();
        accessToken = jwtProvider.issueAccessToken(memberId);
    }

    @Test
    void onboardingCountsCreateAndMatchRows() throws Exception {
        long start = inputVersion();
        saveStepOne(true, "[\"PARENT\", \"GRANDPARENT\"]", "{\"PARENT\": 2, \"GRANDPARENT\": 1}");
        assertThat(onboardingRows()).containsExactly("GRANDPARENT 1", "PARENT 1", "PARENT 2");
        assertThat(inputVersion()).as("인원·행이 바뀐 저장도 +1 한 번").isEqualTo(start + 1);
        assertThat(residentTogetherOfOnboardingRows()).containsOnly("ANSWERED true");

        saveStepOne(true, "[\"PARENT\", \"GRANDPARENT\"]", "{\"PARENT\": 2, \"GRANDPARENT\": 1}");
        assertThat(onboardingRows()).as("같은 값 다시 저장").containsExactly("GRANDPARENT 1", "PARENT 1", "PARENT 2");
        assertThat(inputVersion()).isEqualTo(start + 1);

        createHouseholdMember("""
            {"relation": "PARENT", "birthDate": {"answerState": "ANSWERED", "value": "1960-01-01"}}
            """).andExpect(status().isOk());
        long firstParent = personIdOf("PARENT", 1);

        saveStepOne(true, "[\"PARENT\"]", "{\"PARENT\": 1}");
        assertThat(onboardingRows()).as("줄이면 뒤 번호부터, 뺀 관계는 모두").containsExactly("PARENT 1");
        assertThat(personIdOf("PARENT", 1)).as("남은 행은 그대로").isEqualTo(firstParent);
        assertThat(manualRows()).isEqualTo(1);

        saveStepOne(false, null, null);
        assertThat(onboardingRows()).as("1-4 아니요").isEmpty();
        assertThat(manualRows()).as("따로 사는 가족 행은 그대로").isEqualTo(1);
    }

    @Test
    void unknownCountsKeepRows() throws Exception {
        saveStepOne(true, "[\"PARENT\"]", "{\"PARENT\": 2}");

        saveStep(1, """
            {"answers": [{"key": "co_registered_counts", "state": "UNKNOWN"}]}
            """).andExpect(status().isOk());

        assertThat(onboardingRows()).containsExactly("PARENT 1", "PARENT 2");
    }

    @Test
    void resavingChildrenKeepsRemainingChildRows() throws Exception {
        saveStep(4, """
            {"answers": [{"key": "has_children", "state": "ANSWERED", "value": true}],
             "children": [{"birthDate": "2018-01-01", "residentTogether": true},
                          {"birthDate": "2020-03-12", "residentTogether": true}]}
            """).andExpect(status().isOk());
        long second = childIds().get(1);
        jdbcClient.sql("""
                update housing.member_household_person set is_adopted = true, is_adopted_state = 'ANSWERED'
                where person_id = :id
                """).param("id", second).update();

        saveStep(4, """
            {"answers": [{"key": "has_children", "state": "ANSWERED", "value": true}],
             "children": [{"birthDate": "2020-03-12", "residentTogether": false}]}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.children.length()").value(1))
            .andExpect(jsonPath("$.data.children[0].personId").value(second));

        assertThat(childIds()).containsExactly(second);
        assertThat(jdbcClient.sql("select is_adopted from housing.member_household_person where person_id = :id")
            .param("id", second).query(Boolean.class).single()).as("자녀별 답 유지").isTrue();
    }

    @Test
    void manualMemberCardLifecycle() throws Exception {
        saveStepOne(true, "[\"PARENT\"]", "{\"PARENT\": 1}");
        long start = inputVersion();

        createHouseholdMember("""
            {"relation": "SPOUSE_PARENT_OR_GRANDPARENT",
             "birthDate": {"answerState": "ANSWERED", "value": "1965-09-30"},
             "isResidentTogether": {"answerState": "ANSWERED", "value": false}}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.members.length()").value(2))
            .andExpect(jsonPath("$.data.members[0].label").value("부모 1"))
            .andExpect(jsonPath("$.data.members[0].origin").value("ONBOARDING"))
            .andExpect(jsonPath("$.data.members[0].relationLocked").value(true))
            .andExpect(jsonPath("$.data.members[0].deletable").value(false))
            .andExpect(jsonPath("$.data.members[0].isComplete").value(false))
            .andExpect(jsonPath("$.data.members[0].isResidentTogether.value").value(true))
            .andExpect(jsonPath("$.data.members[1].label").value("배우자의 부모·조부모 1"))
            .andExpect(jsonPath("$.data.members[1].origin").value("MANUAL"))
            .andExpect(jsonPath("$.data.members[1].deletable").value(true))
            .andExpect(jsonPath("$.data.members[1].isComplete").value(true))
            .andExpect(jsonPath("$.data.members[1].birthDate.value").value("1965-09-30"));
        assertThat(inputVersion()).isEqualTo(start + 1);
        String manualId = String.valueOf(personIdOfManual());
        String onboardingId = String.valueOf(personIdOf("PARENT", 1));

        String body = """
            {"relation": "SPOUSE_PARENT_OR_GRANDPARENT",
             "birthDate": {"answerState": "UNKNOWN", "value": null},
             "isResidentTogether": {"answerState": "ANSWERED", "value": false}}
            """;
        updateHouseholdMember(manualId, body)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.members[1].birthDate.answerState").value("UNKNOWN"));
        assertThat(inputVersion()).isEqualTo(start + 2);
        updateHouseholdMember(manualId, body).andExpect(status().isOk());
        assertThat(inputVersion()).as("같은 값이면 그대로").isEqualTo(start + 2);

        updateHouseholdMember(onboardingId, """
            {"relation": "PARENT", "birthDate": {"answerState": "ANSWERED", "value": "1970-02-02"}}
            """)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.members[0].isComplete").value(true))
            .andExpect(jsonPath("$.data.members[0].isResidentTogether.value").value(true));

        deleteHouseholdMember(onboardingId)
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("MEMBER_NOT_DELETABLE"));
        deleteHouseholdMember(manualId)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.members.length()").value(1));
        assertThat(inputVersion()).isEqualTo(start + 4);
    }

    @Test
    void rejectsBadCardInput() throws Exception {
        saveStepOne(true, "[\"PARENT\"]", "{\"PARENT\": 1}");
        String onboardingId = String.valueOf(personIdOf("PARENT", 1));

        createHouseholdMember("{\"relation\": \"OTHER\"}")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        createHouseholdMember("""
            {"relation": "PARENT", "birthDate": {"answerState": "ANSWERED", "value": null}}
            """).andExpect(status().isBadRequest());
        createHouseholdMember("{\"birthDate\": null}").andExpect(status().isBadRequest());
        updateHouseholdMember(onboardingId, "{\"relation\": \"GRANDPARENT\"}")
            .andExpect(status().isBadRequest());
        updateHouseholdMember(onboardingId, """
            {"relation": "PARENT", "isResidentTogether": {"answerState": "ANSWERED", "value": false}}
            """).andExpect(status().isBadRequest());
    }

    @Test
    void otherMembersAndChildIdsAreNotFound() throws Exception {
        long other = createMemberRow();
        long othersRow = jdbcClient.sql("""
                insert into housing.member_household_person (member_id, person_type, relation, origin)
                values (:id, 'MEMBER', 'PARENT', 'MANUAL') returning person_id
                """).param("id", other).query(Long.class).single();
        long childRow = jdbcClient.sql("""
                insert into housing.member_household_person (member_id, person_type, birth_date, birth_date_state)
                values (:id, 'CHILD', '2020-03-12', 'ANSWERED') returning person_id
                """).param("id", memberId).query(Long.class).single();

        for (String id : List.of(String.valueOf(othersRow), String.valueOf(childRow), "member-1")) {
            updateHouseholdMember(id, "{\"relation\": \"PARENT\"}")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("MEMBER_NOT_FOUND"));
            deleteHouseholdMember(id).andExpect(status().isNotFound());
        }
        assertThat(jdbcClient.sql("select count(*) from housing.member_household_person where person_id = :id")
            .param("id", othersRow).query(Long.class).single()).isEqualTo(1);
    }

    @Test
    void addChildSetsHasChildrenAndKeepsOthers() throws Exception {
        long start = inputVersion();

        postJson("/api/me/children", "{\"birthDate\": \"2024-05-01\", \"isResidentTogether\": true}")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.children.length()").value(1))
            .andExpect(jsonPath("$.data.children[0].relation").value("CHILD"))
            .andExpect(jsonPath("$.data.children[0].label").value("자녀 1"))
            .andExpect(jsonPath("$.data.children[0].child.isResidentTogether").value(true));
        postJson("/api/me/children", "{\"birthDate\": \"2099-01-01\"}")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.children.length()").value(2))
            .andExpect(jsonPath("$.data.children[1].child.isResidentTogether").doesNotExist());

        assertThat(inputVersion()).isEqualTo(start + 2);
        assertThat(jdbcClient.sql("""
                select has_children_state || ' ' || has_children from housing.member_profile_basic where member_id = :id
                """).param("id", memberId).query(String.class).single()).isEqualTo("ANSWERED true");
        postJson("/api/me/children", "{\"birthDate\": \"2023-01-01\"}")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test
    void requiresAccessToken() throws Exception {
        mockMvc.perform(post("/api/me/household-members").contentType(MediaType.APPLICATION_JSON)
            .content("{\"relation\": \"PARENT\"}")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/me/children").contentType(MediaType.APPLICATION_JSON)
            .content("{\"birthDate\": \"2024-05-01\"}")).andExpect(status().isUnauthorized());
    }

    // 1-4 「등본에 함께 등록된 사람」. 아니요면 관계·인원은 서버가 NOT_APPLICABLE로 둔다
    private void saveStepOne(boolean coRegistered, String relations, String counts) throws Exception {
        String answers = "{\"key\": \"has_co_registered_members\", \"state\": \"ANSWERED\", \"value\": " + coRegistered
            + "}";
        if (coRegistered) {
            answers += ", {\"key\": \"co_registered_relations\", \"state\": \"ANSWERED\", \"value\": " + relations + "}"
                + ", {\"key\": \"co_registered_counts\", \"state\": \"ANSWERED\", \"value\": " + counts + "}";
        }
        saveStep(1, "{\"answers\": [" + answers + "]}").andExpect(status().isOk());
    }

    private ResultActions saveStep(int step, String body) throws Exception {
        return mockMvc.perform(put("/api/members/me/onboarding/steps/" + step)
            .header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
    }

    private ResultActions createHouseholdMember(String body) throws Exception {
        return postJson("/api/me/household-members", body);
    }

    private ResultActions updateHouseholdMember(String id, String body) throws Exception {
        return mockMvc.perform(put("/api/me/household-members/" + id)
            .header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
    }

    private ResultActions deleteHouseholdMember(String id) throws Exception {
        return mockMvc.perform(delete("/api/me/household-members/" + id).header(HttpHeaders.AUTHORIZATION, bearer()));
    }

    private ResultActions postJson(String path, String body) throws Exception {
        return mockMvc.perform(post(path)
            .header(HttpHeaders.AUTHORIZATION, bearer())
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
    }

    private List<String> onboardingRows() {
        return jdbcClient.sql("""
                select relation || ' ' || ordinal from housing.member_household_person
                where member_id = :id and origin = 'ONBOARDING' order by relation, ordinal
                """).param("id", memberId).query(String.class).list();
    }

    private List<String> residentTogetherOfOnboardingRows() {
        return jdbcClient.sql("""
                select is_resident_together_state || ' ' || is_resident_together from housing.member_household_person
                where member_id = :id and origin = 'ONBOARDING'
                """).param("id", memberId).query(String.class).list();
    }

    private long manualRows() {
        return jdbcClient.sql("""
                select count(*) from housing.member_household_person where member_id = :id and origin = 'MANUAL'
                """).param("id", memberId).query(Long.class).single();
    }

    private long personIdOf(String relation, int ordinal) {
        return jdbcClient.sql("""
                select person_id from housing.member_household_person
                where member_id = :id and origin = 'ONBOARDING' and relation = :relation and ordinal = :ordinal
                """).param("id", memberId).param("relation", relation).param("ordinal", ordinal)
            .query(Long.class).single();
    }

    private long personIdOfManual() {
        return jdbcClient.sql("""
                select person_id from housing.member_household_person where member_id = :id and origin = 'MANUAL'
                """).param("id", memberId).query(Long.class).single();
    }

    private List<Long> childIds() {
        return jdbcClient.sql("""
                select person_id from housing.member_household_person
                where member_id = :id and person_type = 'CHILD' order by person_id
                """).param("id", memberId).query(Long.class).list();
    }

    private long createMemberRow() {
        return jdbcClient.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "household-" + UUID.randomUUID())
            .query(Long.class).single();
    }

    private long inputVersion() {
        return jdbcClient.sql("select input_version from housing.member where member_id = :id")
            .param("id", memberId).query(Long.class).single();
    }

    private String bearer() {
        return "Bearer " + accessToken;
    }
}
