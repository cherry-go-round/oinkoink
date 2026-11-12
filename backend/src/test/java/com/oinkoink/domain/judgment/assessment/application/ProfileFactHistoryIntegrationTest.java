package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.FactHistoryEntry;
import com.oinkoink.domain.member.member.application.MemberInputVersionService;
import com.oinkoink.domain.member.profile.application.HouseholdMemberService;
import com.oinkoink.domain.member.profile.application.OnboardingService;
import com.oinkoink.domain.member.profile.application.ProfileAnswerWriter;
import com.oinkoink.domain.member.profile.application.ProfileFactHistoryWriter;
import com.oinkoink.domain.member.profile.application.ProfileQueryService;
import com.oinkoink.domain.member.profile.application.QuestionAnswerConverter;
import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest;
import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest.AnswerInput;
import com.oinkoink.domain.member.profile.application.dto.request.ProfileEditServiceRequest;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/**
 * 프로필 시점별 값(-578)을 실제 DB로 확인한다. 9/3에 소득 250만 원을 넣고 10/15에 300만 원으로 고치면 9/3 값은 그대로 두고
 * 10/15부터의 값을 더하며, 판정 요청 person.fact_history에 두 값이 실린다. 날짜는 고정 시계로 만든 서비스로 바꾼다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class ProfileFactHistoryIntegrationTest {

    private static final Instant SEP_3 = Instant.parse("2026-09-03T01:00:00Z");

    private static final Instant OCT_15 = Instant.parse("2026-10-15T01:00:00Z");

    // 판정 API처럼 칸 이름은 snake_case, null 칸은 보내지 않는다
    private static final JsonMapper MAPPER = JudgmentJsonMapper.create();

    @Autowired
    private ProfileCatalog catalog;
    @Autowired
    private MemberProfileDao profileRepository;
    @Autowired
    private MemberInputVersionService inputVersionService;
    @Autowired
    private ProfileQueryService profileQueryService;
    @Autowired
    private HouseholdMemberService householdMemberService;
    @Autowired
    private QuestionCatalog questionCatalog;
    @Autowired
    private QuestionAnswerConverter questionAnswerConverter;
    @Autowired
    private ProfileAnswerWriter profileAnswerWriter;
    @Autowired
    private ProfileFactHistoryWriter factHistoryWriter;
    @Autowired
    private MemberProfileSnapshotService snapshotService;
    @Autowired
    private JdbcClient jdbcClient;

    private long memberId;

    @BeforeEach
    void createCompletedMember() {
        memberId = jdbcClient.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at,
                    profile_completed_at)
                values (:subject, '2026-11-01', clock_timestamp(), clock_timestamp()) returning member_id
                """)
            .param("subject", "fact-history-" + UUID.randomUUID())
            .query(Long.class).single();
    }

    @Test
    void incomeChangeKeepsSeptemberValueAndAddsOctoberValue() {
        saveIncome(SEP_3, 2500000);
        saveIncome(OCT_15, 3000000);

        assertThat(rows("applicant_monthly_income")).containsExactly(
            "2026-09-03 ANSWERED 2500000",
            "2026-10-15 ANSWERED 3000000");
        assertThat(rows("applicant_total_assets")).as("안 바뀐 칸은 행이 그대로").containsExactly(
            "2026-09-03 ANSWERED 30000000");
    }

    @Test
    void sameDayEditsKeepOneRowAndSameValueKeepsVersion() {
        saveIncome(SEP_3, 2500000);
        saveIncome(OCT_15, 3000000);
        saveIncome(OCT_15, 3100000);
        long version = inputVersion();

        saveIncome(OCT_15, 3100000);

        assertThat(rows("applicant_monthly_income")).as("같은 날 고치면 마지막 값 하나").containsExactly(
            "2026-09-03 ANSWERED 2500000",
            "2026-10-15 ANSWERED 3100000");
        assertThat(inputVersion()).as("같은 값 다시 저장은 입력 버전 유지(-244)").isEqualTo(version);
    }

    @Test
    void judgmentRequestCarriesOnlyChangedFieldsAsFactHistory() {
        saveIncome(SEP_3, 2500000);

        ProfileSnapshot unchanged = snapshotService.findSnapshot(memberId).orElseThrow();
        assertThat(unchanged.factHistory()).as("행이 하나뿐이면 facts와 같아 싣지 않는다").isEmpty();
        assertThat(MAPPER.writeValueAsString(person(unchanged))).doesNotContain("fact_history");

        saveIncome(OCT_15, 3000000);

        ProfileSnapshot changed = snapshotService.findSnapshot(memberId).orElseThrow();
        assertThat(changed.facts()).as("facts는 지금 값").containsEntry("applicant_monthly_income", 3000000L);
        assertThat(changed.factHistory()).containsOnlyKeys("applicant_monthly_income");
        assertThat(changed.factHistory().get("applicant_monthly_income")).containsExactly(
            new FactHistoryEntry(LocalDate.of(2026, 9, 3), "ANSWERED", 2500000),
            new FactHistoryEntry(LocalDate.of(2026, 10, 15), "ANSWERED", 3000000));
        assertThat(MAPPER.readTree(MAPPER.writeValueAsString(person(changed))).get("fact_history").toString())
            .isEqualTo("""
                {"applicant_monthly_income":[{"from":"2026-09-03","state":"ANSWERED","value":2500000},\
                {"from":"2026-10-15","state":"ANSWERED","value":3000000}]}""");
        assertThat(MAPPER.writeValueAsString(person(changed, false))).as("설정이 꺼져 있으면 보내지 않는다")
            .doesNotContain("fact_history");
    }

    private Object person(ProfileSnapshot snapshot) {
        return person(snapshot, true);
    }

    private Object person(ProfileSnapshot snapshot, boolean sendFactHistory) {
        JudgmentRequestFactory factory = new JudgmentRequestFactory(TestClocks.DEFAULT, sendFactHistory);
        return factory.createDetailRequest("req-1", snapshot, factory.createNoticeContext("NV-1", null)).person();
    }

    /** 내 정보 6단계(소득·자산·자동차) 수정(-244 U4). 그 날짜의 시계로 만든 서비스로 저장한다 */
    private void saveIncome(Instant at, long income) {
        OnboardingService service = new OnboardingService(catalog, profileRepository, inputVersionService,
            profileQueryService, householdMemberService, questionCatalog, questionAnswerConverter, profileAnswerWriter,
            factHistoryWriter, TestClocks.fixedAt(at));
        service.saveProfileStep(memberId, 6, new ProfileEditServiceRequest(new OnboardingStepServiceRequest(List.of(
            new AnswerInput("applicant_monthly_income", AnswerState.ANSWERED, MAPPER.readTree(Long.toString(income))),
            new AnswerInput("applicant_total_assets", AnswerState.ANSWERED, MAPPER.readTree("30000000")),
            new AnswerInput("owns_car", AnswerState.ANSWERED, MAPPER.readTree("false"))), null), List.of()));
    }

    private List<String> rows(String key) {
        return jdbcClient.sql("""
                select effective_from || ' ' || state || ' ' || coalesce(value::text, '-')
                from housing.member_profile_fact_history
                where member_id = :id and field_key = :key
                order by effective_from
                """)
            .param("id", memberId)
            .param("key", key)
            .query(String.class).list();
    }

    private long inputVersion() {
        return jdbcClient.sql("select input_version from housing.member where member_id = :id")
            .param("id", memberId)
            .query(Long.class).single();
    }
}
