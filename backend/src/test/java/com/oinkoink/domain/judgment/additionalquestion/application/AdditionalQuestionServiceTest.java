package com.oinkoink.domain.judgment.additionalquestion.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.additionalquestion.application.AdditionalQuestionService.AnswerInput;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AdditionalQuestion;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AdditionalQuestionsResponse;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AnswerSaveResponse;
import com.oinkoink.domain.judgment.additionalquestion.application.exception.GateNotAnsweredException;
import com.oinkoink.domain.judgment.additionalquestion.application.exception.QuestionNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.MemberProfileSnapshotService;
import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.assessment.infrastructure.ReuseKeyCalculator;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.Judged;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.NoticeAskField;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackQueryRepository;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao;
import com.oinkoink.domain.member.profile.application.HouseholdMemberService;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.member.profile.application.ProfileAnswerWriter;
import com.oinkoink.domain.member.profile.application.QuestionAnswerConverter;
import com.oinkoink.domain.member.profile.application.exception.InvalidQuestionAnswerException;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.JsonNodeFactory;

/**
 * 추가 질문 목록(A22)·답 저장(A23)을 실제 DB로 본다(-309). 판정 API는 가짜(Mockito)이고 U4-08 응답의 물을 칸만
 * 테스트마다 바꾼다. 픽스처는 A1·A2 테스트와 같다(민수, 공고 N-A355).
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/judgment/assessment-fixture.sql", "/judgment/profile-fixture.sql"})
class AdditionalQuestionServiceTest {

    private static final String NOTICE = "N-A355";
    private static final String VERSION = "NV-A355-1";
    private static final String YOUTH = "AT-M08-youth-general";
    private static final Instant OCT_26 = Instant.parse("2026-10-26T03:00:00Z");
    private static final JsonNodeFactory JSON = JsonNodeFactory.instance;

    private final JsonMapper mapper = JudgmentJsonMapper.create();

    @Autowired
    private NoticeTrackQueryRepository noticeTrackQuery;
    @Autowired
    private MemberProfileQueryService memberProfiles;
    @Autowired
    private MyTrackQueryRepository myTrackQuery;
    @Autowired
    private MemberProfileSnapshotService profileReader;
    @Autowired
    private AssessmentRecordRepository recordRepository;
    @Autowired
    private NoticeAnswerDao noticeAnswerRepository;
    @Autowired
    private QuestionResolverFactory questionResolverFactory;
    @Autowired
    private QuestionCatalog questionCatalog;
    @Autowired
    private QuestionAnswerConverter answerConverter;
    @Autowired
    private ProfileAnswerWriter profileAnswerWriter;
    @Autowired
    private HouseholdMemberService householdMemberService;
    @Autowired
    private JdbcClient jdbcClient;

    private JudgmentClient judgmentClient;
    private NoticeAssessmentService assessmentService;
    private AdditionalQuestionService service;
    private long minsu;

    @BeforeEach
    void setUp() {
        judgmentClient = mock(JudgmentClient.class);
        Clock clock = TestClocks.fixedAt(OCT_26);
        assessmentService = new NoticeAssessmentService(noticeTrackQuery, profileReader,
            new JudgmentRequestFactory(clock), judgmentClient, memberProfiles, myTrackQuery, recordRepository,
            new AssessmentRecordMapper(), new ReuseKeyCalculator(), noticeAnswerRepository, questionResolverFactory,
            clock, "0.1.0");
        service = new AdditionalQuestionService(assessmentService, questionResolverFactory, questionCatalog,
            answerConverter, profileAnswerWriter, noticeAnswerRepository, noticeTrackQuery, householdMemberService,
            clock);
        minsu = jdbcClient.sql("select member_id from housing.member where kakao_subject = 'minsu'")
            .query(Long.class).single();
    }

    @Test
    void questionsFollowEngineOrderAndReplaceDependentWithGate() throws IOException {
        answerJudged(ask(1, "RANK", "residence_start_date"), ask(2, "ELIGIBILITY", "last_house_disposal_date"),
            ask(3, "ELIGIBILITY", "not_in_catalog_column"));
        assessmentService.createAssessment(minsu, NOTICE);

        AdditionalQuestionsResponse response = service.getQuestions(minsu, NOTICE, List.of());

        assertThat(response.assessmentState()).isEqualTo(JudgmentStatus.JUDGED);
        assertThat(response.questions()).extracting(AdditionalQuestion::questionId)
            .as("카탈로그 질문이 없는 칸은 빠지고, 칼럼 없는 선행의 뒤 질문은 선행으로 바뀐다")
            .containsExactly("Q01-1", "Q06-1p");
        assertThat(response.totalCount()).isEqualTo(2);
        AdditionalQuestion first = response.questions().getFirst();
        assertThat(first.saveScope()).isEqualTo("PROFILE");
        assertThat(first.subjects()).extracting(AdditionalQuestion.Subject::subjectId).containsExactly("SELF");
        assertThat(first.fields()).extracting(AdditionalQuestion.Field::fieldKey)
            .containsExactly("residence_start_date");
        assertThat(first.title()).doesNotContain("{");
        assertThat(response.questions().get(1).fields()).extracting(AdditionalQuestion.Field::fieldKey)
            .as("칼럼 없는 선행의 칸 이름은 질문 코드").containsExactly("Q06-1p");
    }

    @Test
    void withoutRecordIsAssessmentNotFound() {
        assertThatThrownBy(() -> service.getQuestions(minsu, NOTICE, List.of()))
            .isInstanceOf(AssessmentNotFoundException.class);
    }

    @Test
    void answerIsSavedOnceWithSourceKeyAndRejudgedQuestionsDropLowerRank() throws IOException {
        JudgmentDetailResponse before = createResponse(ask(1, "RANK", "residence_start_date"),
            ask(2, "RANK", "last_house_disposal_date"));
        // 연속거주 시작일을 답하면 높은 순위가 확정돼 낮은 순위 칸이 빠진다(-270 D28)
        JudgmentDetailResponse after = createResponse();
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.Success<>(before))
            .thenReturn(new JudgmentResult.Success<>(after));
        assessmentService.createAssessment(minsu, NOTICE);
        long start = inputVersion();

        AnswerSaveResponse saved = service.saveAnswer(minsu, NOTICE, "Q01-1",
            List.of(new AnswerInput("residence_start_date", "SELF", "ANSWERED", JSON.stringNode("2021-03-12"))));

        assertThat(saved.savedQuestionId()).isEqualTo("Q01-1");
        assertThat(saved.followUpQuestion()).isNull();
        assertThat(saved.remainingQuestionIds()).as("다시 판정한 남은 질문").isEmpty();
        assertThat(extraValue("residence_start_date")).isEqualTo("2021-03-12 ANSWERED");
        assertThat(extraSourceKeys()).containsExactly("residence_start_date");
        assertThat(inputVersion()).isEqualTo(start + 1);

        service.saveAnswer(minsu, NOTICE, "Q01-1",
            List.of(new AnswerInput("residence_start_date", "SELF", "ANSWERED", JSON.stringNode("2021-03-12"))));
        assertThat(inputVersion()).as("같은 답이면 그대로").isEqualTo(start + 1);
        assertThat(extraSourceKeys()).as("출처 키는 중복 없이").containsExactly("residence_start_date");
    }

    @Test
    void unknownAnswerIsNotAskedAgainByDefault() throws IOException {
        answerJudged(ask(1, "RANK", "residence_start_date"));
        assessmentService.createAssessment(minsu, NOTICE);

        service.saveAnswer(minsu, NOTICE, "Q01-1",
            List.of(new AnswerInput("residence_start_date", "SELF", "UNKNOWN", null)));

        assertThat(extraValue("residence_start_date")).isEqualTo("null UNKNOWN");
        // 엔진이 모름 칸을 다시 물을 칸으로 내도 기본 목록에서 뺀다
        assertThat(service.getQuestions(minsu, NOTICE, List.of()).questions()).isEmpty();
    }

    @Test
    void gateWithoutColumnSetsDependentStates() throws IOException {
        answerJudged(ask(1, "ELIGIBILITY", "last_house_disposal_date"));
        assessmentService.createAssessment(minsu, NOTICE);

        AnswerSaveResponse no = service.saveAnswer(minsu, NOTICE, "Q06-1p",
            List.of(new AnswerInput("Q06-1p", "SELF", "ANSWERED", JSON.booleanNode(false))));
        assertThat(no.followUpQuestion()).isNull();
        assertThat(extraValue("last_house_disposal_date")).isEqualTo("null NOT_APPLICABLE");

        AnswerSaveResponse yes = service.saveAnswer(minsu, NOTICE, "Q06-1p",
            List.of(new AnswerInput("Q06-1p", "SELF", "ANSWERED", JSON.booleanNode(true))));
        assertThat(extraValue("last_house_disposal_date")).as("다시 묻는다").isEqualTo("null NOT_ANSWERED");
        assertThat(yes.followUpQuestion()).isNotNull();
        assertThat(yes.followUpQuestion().questionId()).isEqualTo("Q06-1");
        assertThat(yes.followUpQuestion().flow()).isNotNull();
        assertThat(yes.followUpQuestion().flow().gateQuestionId()).isEqualTo("Q06-1p");
    }

    @Test
    void columnGateNoSetsChecklistFollowUpsAndBlocksDependent() throws IOException {
        answerJudged(ask(1, "ELIGIBILITY", "is_national_merit"));
        assessmentService.createAssessment(minsu, NOTICE);

        service.saveAnswer(minsu, NOTICE, "Q12-1",
            List.of(new AnswerInput("is_national_merit", "SELF", "ANSWERED", JSON.booleanNode(false))));

        assertThat(checklistState("national_merit_category")).as("행이 없어도 만들고 뒤 칸은 해당 없음")
            .isEqualTo("NOT_APPLICABLE");
        assertThatThrownBy(() -> service.saveAnswer(minsu, NOTICE, "Q12-2",
            List.of(new AnswerInput("national_merit_category", "SELF", "ANSWERED", JSON.stringNode("NATIONAL_MERIT")))))
            .isInstanceOf(GateNotAnsweredException.class);

        AnswerSaveResponse yes = service.saveAnswer(minsu, NOTICE, "Q12-1",
            List.of(new AnswerInput("is_national_merit", "SELF", "ANSWERED", JSON.booleanNode(true))));
        assertThat(checklistState("national_merit_category")).isEqualTo("NOT_ANSWERED");
        assertThat(yes.followUpQuestion()).isNotNull();
        assertThat(yes.followUpQuestion().questionId()).isEqualTo("Q12-2");
    }

    @Test
    void invalidAnswersAreRejected() throws IOException {
        answerJudged(ask(1, "RANK", "residence_start_date"));
        assessmentService.createAssessment(minsu, NOTICE);

        assertThatThrownBy(() -> service.saveAnswer(minsu, NOTICE, "Q01-1",
            List.of(new AnswerInput("residence_start_date", "SELF", "ANSWERED", JSON.stringNode("2030-01-01")))))
            .isInstanceOfSatisfying(InvalidQuestionAnswerException.class, exception -> {
                assertThat(exception.getCode()).isEqualTo(InvalidQuestionAnswerException.VALIDATION_FAILED);
                assertThat(exception.getField()).isEqualTo("answers[0].value");
            });
        assertThatThrownBy(() -> service.saveAnswer(minsu, NOTICE, "Q01-1",
            List.of(new AnswerInput("residence_start_date", "SELF", "NOT_ANSWERED", null))))
            .isInstanceOfSatisfying(InvalidQuestionAnswerException.class, exception ->
                assertThat(exception.getCode()).isEqualTo(InvalidQuestionAnswerException.ANSWER_STATE_NOT_ALLOWED));
        assertThatThrownBy(() -> service.saveAnswer(minsu, NOTICE, "Q01-1",
            List.of(new AnswerInput("last_school_type", "SELF", "UNKNOWN", null))))
            .isInstanceOf(InvalidQuestionAnswerException.class);
        assertThatThrownBy(() -> service.saveAnswer(minsu, NOTICE, "Q99-1", List.of()))
            .isInstanceOf(QuestionNotFoundException.class);
        assertThatThrownBy(() -> service.saveAnswer(minsu, NOTICE, "Q22-1:999999", List.of()))
            .as("회원의 세대원이 아닌 대상").isInstanceOf(QuestionNotFoundException.class);
    }

    @Test
    void parentQuestionsAreGroupedBySameRegistration() throws IOException {
        long together = insertParent(true);
        long separate = insertParent(false);
        answerJudged(ask(1, "ELIGIBILITY", "co_registered_parents_monthly_income"),
            memberAsk(2, String.valueOf(separate), "monthly_income"));
        assessmentService.createAssessment(minsu, NOTICE);

        List<AdditionalQuestion> questions = service.getQuestions(minsu, NOTICE, List.of()).questions();

        assertThat(questions).extracting(AdditionalQuestion::questionId)
            .containsExactly("Q22-1:parents-together", "Q22-1:" + separate);
        assertThat(questions.getFirst().fields()).extracting(AdditionalQuestion.Field::fieldKey)
            .containsExactly("co_registered_parents_monthly_income");
        assertThat(questions.get(1).title()).as("따로 사는 가족 제목").contains("부모");

        service.saveAnswer(minsu, NOTICE, "Q22-1:" + separate, List.of(new AnswerInput(
            "household_members[].monthly_income", String.valueOf(separate), "ANSWERED", JSON.numberNode(1500000L))));
        service.saveAnswer(minsu, NOTICE, "Q22-1:parents-together", List.of(new AnswerInput(
            "co_registered_parents_monthly_income", "parents-together", "ANSWERED", JSON.numberNode(2800000L))));

        assertThat(jdbcClient.sql("""
                select monthly_income || ' ' || monthly_income_state from housing.member_household_person
                where person_id = :id
                """).param("id", separate).query(String.class).single()).isEqualTo("1500000 ANSWERED");
        assertThat(extraValue("co_registered_parents_monthly_income")).isEqualTo("2800000 ANSWERED");
        assertThat(together).isPositive();
    }

    @Test
    void noticeOnlyAnswerIsSentOnlyWithThatNoticeVersion() throws IOException {
        answerJudged(ask(1, "RANK", "district_residence_periods"));
        assessmentService.createAssessment(minsu, NOTICE);
        long start = inputVersion();

        service.saveAnswer(minsu, NOTICE, "Q21-6", List.of(new AnswerInput("district_residence_periods", "SELF",
            "ANSWERED", mapper.readTree("""
                [{"start_date": "2009-07-10", "end_date": "2015-03-01"}]
                """))));

        assertThat(inputVersion()).as("공고 전용 답은 입력 버전을 올리지 않는다(-309 D5)").isEqualTo(start);
        ArgumentCaptor<JudgmentDetailRequest> request = ArgumentCaptor.forClass(JudgmentDetailRequest.class);
        Mockito.verify(judgmentClient, Mockito.times(2)).judgeDetail(request.capture());
        assertThat(request.getValue().noticeAnswers().facts()).containsKey("district_residence_periods");
        assertThat(request.getValue().person().facts()).doesNotContainKey("district_residence_periods");

        jdbcClient.sql("""
                update housing.notice_specific_response
                set answers_json = jsonb_set(answers_json, '{noticeVersionId}', '0'::jsonb)
                where member_id = :id
                """).param("id", minsu).update();
        long noticeId = jdbcClient.sql("select notice_id from housing.notice where service_notice_id = :id")
            .param("id", NOTICE).query(Long.class).single();
        assertThat(noticeAnswerRepository.findAnswers(minsu, noticeId, currentVersionId()))
            .as("다른 버전의 답은 이어 쓰지 않는다").isEmpty();
    }

    @Test
    void periodEndBeforeStartIsRejected() throws IOException {
        answerJudged(ask(1, "RANK", "district_residence_periods"));
        assessmentService.createAssessment(minsu, NOTICE);

        assertThatThrownBy(() -> service.saveAnswer(minsu, NOTICE, "Q21-6", List.of(new AnswerInput(
            "district_residence_periods", "SELF", "ANSWERED", mapper.readTree("""
                [{"start_date": "2015-03-01", "end_date": "2009-07-10"}]
                """)))))
            .isInstanceOf(InvalidQuestionAnswerException.class);
    }

    private long insertParent(boolean residentTogether) {
        return jdbcClient.sql("""
                insert into housing.member_household_person
                    (member_id, person_type, relation, origin, ordinal, birth_date_state,
                     is_resident_together, is_resident_together_state)
                values (:memberId, 'MEMBER', 'PARENT', :origin, :ordinal, 'NOT_ANSWERED', :together, 'ANSWERED')
                returning person_id
                """)
            .param("memberId", minsu)
            .param("origin", residentTogether ? "ONBOARDING" : "MANUAL")
            // 온보딩 카드만 번호가 있다(DB CHECK)
            .param("ordinal", residentTogether ? 1 : null, java.sql.Types.INTEGER)
            .param("together", residentTogether)
            .query(Long.class)
            .single();
    }

    private long currentVersionId() {
        return jdbcClient.sql("""
                select notice_version_id from housing.notice_version where source_notice_version_id = :id
                """)
            .param("id", VERSION).query(Long.class).single();
    }

    private long inputVersion() {
        return jdbcClient.sql("select input_version from housing.member where member_id = :id")
            .param("id", minsu).query(Long.class).single();
    }

    private String extraValue(String column) {
        return jdbcClient.sql("select coalesce(" + column + "::text, 'null') || ' ' || " + column
                + "_state from housing.member_profile_extra where member_id = :id")
            .param("id", minsu).query(String.class).single();
    }

    private List<String> extraSourceKeys() {
        return jdbcClient.sql("""
                select unnest(notice_answered_keys) from housing.member_profile_extra where member_id = :id
                """).param("id", minsu).query(String.class).list();
    }

    private String checklistState(String column) {
        return jdbcClient.sql("select " + column + "_state from housing.member_profile_checklist where member_id = :id")
            .param("id", minsu).query(String.class).single();
    }

    private static NoticeAskField ask(int order, String purpose, String field) {
        return new NoticeAskField(order, purpose, "FIELD", field, null, List.of("R-" + order), null, List.of(YOUTH));
    }

    private static NoticeAskField memberAsk(int order, String memberId, String field) {
        return new NoticeAskField(order, "ELIGIBILITY", "MEMBER_FIELD", field, memberId, List.of("R-" + order), null,
            List.of(YOUTH));
    }

    private void answerJudged(NoticeAskField... asks) throws IOException {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.Success<>(createResponse(asks)));
    }

    /** U4-08 응답에서 judged는 이 테스트의 공고 버전으로, 공고 단위 물을 칸은 받은 칸으로 바꾼다 */
    private JudgmentDetailResponse createResponse(NoticeAskField... asks) throws IOException {
        JudgmentDetailResponse expected;
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/cases/U4-08.json")) {
            assertThat(input).isNotNull();
            expected = mapper.treeToValue(mapper.readTree(input).get("expected"), JudgmentDetailResponse.class);
        }
        Judged base = expected.judged();
        Judged judged = new Judged(VERSION, 0, base.schemaVersion(), "0.1.0", base.judgeDate(), base.profileVersion(),
            false, base.baseDates());
        return new JudgmentDetailResponse(expected.status(), judged, expected.notice(), expected.tracks(),
            List.of(asks), expected.applies(), null);
    }
}
