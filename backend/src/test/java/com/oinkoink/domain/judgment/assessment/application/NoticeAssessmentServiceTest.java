package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionResolverFactory;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentFailureReason;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.DefaultTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Freshness;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.exception.NoticeNotFoundException;
import com.oinkoink.domain.judgment.assessment.domain.AssessmentRecord;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.assessment.infrastructure.ReuseKeyCalculator;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.RequestFailureReason;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Person;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.Judged;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackQueryRepository;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackService;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.member.profile.application.OnboardingService;
import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/**
 * 공고 판정 조회(A1)·실행(A2)(-355)를 실제 DB(-228 DDL)로 본다. 판정 API는 가짜(Mockito)이고 182 정답 U4-08 응답을
 * 돌려준다. 픽스처(judgment/assessment-fixture.sql)와 기록은 테스트 트랜잭션 안에서 넣고 끝나면 되돌린다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/judgment/assessment-fixture.sql", "/judgment/profile-fixture.sql"})
class NoticeAssessmentServiceTest {

    private static final String NOTICE = "N-A355";
    private static final String VERSION = "NV-A355-1";
    private static final String YOUTH = "AT-M08-youth-general";
    private static final String STUDENT = "AT-M08-student-priority";
    private static final Instant OCT_26 = Instant.parse("2026-10-26T03:00:00Z");
    private static final Instant OCT_27 = Instant.parse("2026-10-27T03:00:00Z");
    private static final Instant OCT_27_EVENING = Instant.parse("2026-10-27T12:00:00Z");

    private final JsonMapper mapper = JudgmentJsonMapper.create();

    @Autowired
    private NoticeTrackQueryRepository noticeTrackQuery;

    @Autowired
    private NoticeAnswerDao noticeAnswerRepository;

    @Autowired
    private QuestionResolverFactory questionResolverFactory;

    @Autowired
    private MemberProfileQueryService memberProfiles;

    @Autowired
    private MyTrackQueryRepository myTrackQuery;

    @Autowired
    private MemberProfileSnapshotService profileReader;

    @Autowired
    private AssessmentRecordRepository recordRepository;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private MyTrackService myTrackService;

    @Autowired
    private OnboardingService onboardingService;

    private JudgmentClient judgmentClient;
    private NoticeAssessmentService service;

    @BeforeEach
    void setUp() {
        judgmentClient = mock(JudgmentClient.class);
        service = serviceAt(OCT_26);
    }

    private NoticeAssessmentService serviceAt(Instant instant) {
        Clock clock = TestClocks.fixedAt(instant);
        return new NoticeAssessmentService(noticeTrackQuery, profileReader,
            new JudgmentRequestFactory(clock), judgmentClient, memberProfiles, myTrackQuery, recordRepository,
            new AssessmentRecordMapper(), new ReuseKeyCalculator(), noticeAnswerRepository,
            questionResolverFactory, clock, "0.1.0");
    }

    @Test
    void getWithoutRecordIsAssessmentNotFound() {
        assertThatThrownBy(() -> service.getAssessment(memberId("minsu"), NOTICE))
            .isInstanceOf(AssessmentNotFoundException.class);
        verify(judgmentClient, times(0)).judgeDetail(any());
    }

    @Test
    void postJudgesAndGetReusesRecord() throws IOException {
        answerJudged();

        AssessmentResponse posted = service.createAssessment(memberId("minsu"), NOTICE);
        AssessmentResponse got = service.getAssessment(memberId("minsu"), NOTICE);
        AssessmentResponse postedAgain = service.createAssessment(memberId("minsu"), NOTICE);

        assertThat(posted.assessmentState()).isEqualTo(JudgmentStatus.JUDGED);
        assertThat(posted.freshness()).isEqualTo(Freshness.CURRENT);
        assertThat(posted.retryAfterSeconds()).isNull();
        assertThat(posted.failureReason()).isNull();
        assertThat(got).isEqualTo(posted);
        assertThat(postedAgain).isEqualTo(posted);
        verify(judgmentClient, times(1)).judgeDetail(any());

        AssessmentTrack track = posted.tracks().getFirst();
        long recordId = recordRepository.findAll().getFirst().getAssessmentRecordId();
        assertThat(track.trackId()).isEqualTo(YOUTH);
        assertThat(track.applicantType()).isEqualTo("YOUTH");
        assertThat(track.supplyClass()).isEqualTo("GENERAL");
        assertThat(track.trackResult().applyUnit()).isEqualTo("HOUSE");
        assertThat(track.allocation()).isEqualTo(new AssessmentTrack.TrackAllocation("HOUSE", 2, 23));
        assertThat(track.assessmentId()).isEqualTo(recordId + ":" + YOUTH);
        assertThat(track.isMyTrack()).isFalse();
        assertThat(track.rank()).isEqualTo(new AssessmentTrack.TrackRank("RANKED", 3));
        assertThat(track.trackResult().autoTransferTrackId()).isNull();
        assertThat(posted.defaultTrack()).isEqualTo(new DefaultTrack(YOUTH, DefaultTrack.Source.FIRST_MATCH));
    }

    @Test
    void myTrackIsSentAndChosenFirst() throws IOException {
        answerJudged();
        // A6(-358)로 지정한 값을 A2가 판정 요청과 defaultTrack에 쓴다
        myTrackService.updateMyTrack(memberId("minsu"), NOTICE, YOUTH);

        AssessmentResponse response = service.createAssessment(memberId("minsu"), NOTICE);

        ArgumentCaptor<JudgmentDetailRequest> request = ArgumentCaptor.forClass(JudgmentDetailRequest.class);
        verify(judgmentClient).judgeDetail(request.capture());
        assertThat(request.getValue().myApplyTrackId()).isEqualTo(YOUTH);
        assertThat(request.getValue().noticeVersionId()).isEqualTo(VERSION);
        assertThat(response.tracks().getFirst().isMyTrack()).isTrue();
        assertThat(response.defaultTrack()).isEqualTo(new DefaultTrack(YOUTH, DefaultTrack.Source.MY_TRACK));
    }

    @Test
    void unknownNoticeIsNoticeNotFound() {
        assertThatThrownBy(() -> service.getAssessment(memberId("minsu"), "N-NONE"))
            .isInstanceOf(NoticeNotFoundException.class);
        assertThatThrownBy(() -> service.createAssessment(memberId("minsu"), "N-NONE"))
            .isInstanceOf(NoticeNotFoundException.class);
    }

    @Test
    void memberWithoutProfileIsNotEvaluated() {
        AssessmentResponse response = service.getAssessment(memberId("nobody"), NOTICE);

        assertThat(response).isEqualTo(AssessmentResponse.withoutResult(JudgmentStatus.NOT_EVALUATED));
        assertThat(service.getAssessment(-1L, NOTICE).assessmentState()).isEqualTo(JudgmentStatus.NOT_EVALUATED);
    }

    @Test
    void closedProductIsNotSupportedWithoutCallingJudgment() {
        jdbcClient.sql("""
                update housing.supply_type_mapping set judgment_enabled = false
                where supply_type_key = 'TEST:a355-youth-purchase'
                """)
            .update();

        assertThat(service.getAssessment(memberId("minsu"), NOTICE).assessmentState())
            .isEqualTo(JudgmentStatus.NOT_SUPPORTED);
        assertThat(service.createAssessment(memberId("minsu"), NOTICE).assessmentState())
            .isEqualTo(JudgmentStatus.NOT_SUPPORTED);
        verify(judgmentClient, times(0)).judgeDetail(any());
    }

    @Test
    void notReadyIsUpdatingWithRetryAfter() {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());

        AssessmentResponse response = service.createAssessment(memberId("minsu"), NOTICE);

        assertThat(response.assessmentState()).isEqualTo(JudgmentStatus.UPDATING);
        assertThat(response.retryAfterSeconds()).isEqualTo(30);
        assertThat(response.failureReason()).isNull();
        assertThat(response.tracks()).isEmpty();
        assertThat(response.defaultTrack()).isNull();
    }

    @Test
    void notReadyWithFailedAnalysisIsAnalysisFailed() {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());
        jdbcClient.sql("""
                insert into housing.notice_revision
                    (notice_version_id, rule_revision, processing_status, processing_failure_detail, extracted_at,
                     supporting_objects_json)
                select notice_version_id, 1, 'FAILED', 'PARSE_FAILED', timestamptz '2026-10-25 09:00:00+09',
                       '{}'::jsonb
                from housing.notice_version
                where source_notice_version_id = :version
                """)
            .param("version", VERSION)
            .update();

        AssessmentResponse response = service.createAssessment(memberId("minsu"), NOTICE);

        assertThat(response.assessmentState()).isEqualTo(JudgmentStatus.FAILED);
        assertThat(response.failureReason()).isEqualTo(AssessmentFailureReason.ANALYSIS_FAILED);
        assertThat(response.retryAfterSeconds()).isNull();
    }

    @Test
    void requestFailuresHaveNoPreviousResultAndAreNotRecorded() throws IOException {
        // 신청일 기준 기록은 다음 날 재사용하지 않아, 같은 입력 버전의 기록이 있는 채로 다시 판정한다
        answerJudged(true);
        service.createAssessment(memberId("minsu"), NOTICE);
        NoticeAssessmentService nextDay = serviceAt(OCT_27);

        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.JudgmentError<>());
        AssessmentResponse error = nextDay.createAssessment(memberId("minsu"), NOTICE);
        when(judgmentClient.judgeDetail(any()))
            .thenReturn(new JudgmentResult.RequestFailure<>(RequestFailureReason.TIMEOUT));
        AssessmentResponse timeout = nextDay.createAssessment(memberId("minsu"), NOTICE);

        // 판정 요청 실패에는 이전 결과를 대신 보이지 않는다(COM-04, -574)
        assertThat(List.of(error, timeout)).allSatisfy(response -> {
            assertThat(response.assessmentState()).isEqualTo(JudgmentStatus.FAILED);
            assertThat(response.failureReason()).isEqualTo(AssessmentFailureReason.REQUEST_FAILED);
            assertThat(response.freshness()).isEqualTo(Freshness.CURRENT);
            assertThat(response.retryAfterSeconds()).isNull();
            assertThat(response.defaultTrack()).isNull();
            assertThat(response.tracks()).isEmpty();
        });
        assertThat(recordRepository.count()).isEqualTo(1);
    }

    @Test
    void updatingAndAnalysisFailureCarryPreviousRecordOfSameInputVersion() throws IOException {
        answerJudged(true);
        service.createAssessment(memberId("minsu"), NOTICE);
        NoticeAssessmentService nextDay = serviceAt(OCT_27);
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());

        AssessmentResponse updating = nextDay.createAssessment(memberId("minsu"), NOTICE);
        insertFailedRevision();
        AssessmentResponse analysisFailed = nextDay.createAssessment(memberId("minsu"), NOTICE);

        assertThat(updating.assessmentState()).isEqualTo(JudgmentStatus.UPDATING);
        assertThat(updating.retryAfterSeconds()).isEqualTo(NoticeAssessmentService.RETRY_AFTER_SECONDS);
        assertThat(analysisFailed.assessmentState()).isEqualTo(JudgmentStatus.FAILED);
        assertThat(analysisFailed.failureReason()).isEqualTo(AssessmentFailureReason.ANALYSIS_FAILED);
        assertThat(List.of(updating, analysisFailed)).allSatisfy(response -> {
            assertThat(response.freshness()).isEqualTo(Freshness.PREVIOUS);
            assertThat(response.tracks()).extracting(AssessmentTrack::trackId).containsExactly(YOUTH);
            assertThat(response.tracks().getFirst().assessmentId()).endsWith(":" + YOUTH);
        });
        // 이전 기준 결과는 지금 결과가 아니므로 A1은 여전히 판정 기록이 없다고 답한다
        assertThatThrownBy(() -> nextDay.getAssessment(memberId("minsu"), NOTICE))
            .isInstanceOf(AssessmentNotFoundException.class);
        assertThat(recordRepository.count()).isEqualTo(1);
    }

    @Test
    void recordOfOtherInputVersionIsNotPreviousResult() throws IOException {
        answerJudged();
        long minsu = memberId("minsu");
        service.createAssessment(minsu, NOTICE);
        jdbcClient.sql("update housing.member set input_version = input_version + 1 where member_id = :id")
            .param("id", minsu).update();
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());

        AssessmentResponse response = service.createAssessment(minsu, NOTICE);

        // 내 정보를 바꾼 뒤에는 예전 정보로 낸 결과를 이전 기준 결과로 보이지 않는다
        assertThat(response.assessmentState()).isEqualTo(JudgmentStatus.UPDATING);
        assertThat(response.freshness()).isEqualTo(Freshness.CURRENT);
        assertThat(response.tracks()).isEmpty();
    }

    @Test
    void recordBeforeReopeningIsNotPreviousResult() throws IOException {
        answerJudged();
        service.createAssessment(memberId("minsu"), NOTICE);
        jdbcClient.sql("""
                update housing.supply_type_mapping
                set judgment_enabled_at = timestamptz '2026-10-27 12:00:00+09'
                where supply_type_key = 'TEST:a355-youth-purchase'
                """).update();
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());

        AssessmentResponse response = serviceAt(OCT_27_EVENING).createAssessment(memberId("minsu"), NOTICE);

        // 재사용처럼 판정을 다시 연 시각 이전 기록은 쓰지 않는다
        assertThat(response.assessmentState()).isEqualTo(JudgmentStatus.UPDATING);
        assertThat(response.freshness()).isEqualTo(Freshness.CURRENT);
        assertThat(response.tracks()).isEmpty();
    }

    @Test
    void profileStepSaveRejudgesOnViewAndSameValueReusesRecord() throws IOException {
        answerJudged();
        long minsu = memberId("minsu");
        service.createAssessment(minsu, NOTICE);

        // 내 정보 단계 수정(-244 U4)과 같은 경로로 소득을 바꾼다. 저장할 때 판정은 돌지 않는다(6.1)
        saveIncomeStep(minsu, 3100000);
        verify(judgmentClient, times(1)).judgeDetail(any());
        assertThatThrownBy(() -> service.getAssessment(minsu, NOTICE))
            .isInstanceOf(AssessmentNotFoundException.class);
        AssessmentResponse rejudged = service.createAssessment(minsu, NOTICE);

        // 같은 값을 다시 저장하면 입력 버전이 그대로라 방금 기록을 재사용한다
        saveIncomeStep(minsu, 3100000);
        AssessmentResponse reused = service.getAssessment(minsu, NOTICE);

        assertThat(rejudged.assessmentState()).isEqualTo(JudgmentStatus.JUDGED);
        assertThat(reused).isEqualTo(rejudged);
        verify(judgmentClient, times(2)).judgeDetail(any());
        assertThat(recordRepository.findAll()).extracting(AssessmentRecord::getInputVersion)
            .containsExactlyInAnyOrder(7L, 8L);
    }

    @Test
    void tracksOfNoticeAreReadFromCurrentVersion() {
        assertThat(noticeTrackQuery.findCurrentVersion(NOTICE))
            .get()
            .extracting(NoticeTrackQueryRepository.CurrentNoticeVersion::sourceNoticeVersionId)
            .isEqualTo(VERSION);
        long versionId = noticeTrackQuery.findCurrentVersion(NOTICE).orElseThrow().noticeVersionId();
        assertThat(noticeTrackQuery.findTracks(versionId, 0))
            .extracting(NoticeTrackQueryRepository.NoticeTrack::trackId,
                NoticeTrackQueryRepository.NoticeTrack::allocation)
            .containsExactly(
                org.assertj.core.groups.Tuple.tuple(YOUTH,
                    new NoticeTrackQueryRepository.TrackAllocation("HOUSE", 2, 23)),
                org.assertj.core.groups.Tuple.tuple(STUDENT, null));
        assertThat(noticeTrackQuery.isAnalysisFailed(versionId)).isFalse();
    }

    private long memberId(String kakaoSubject) {
        return jdbcClient.sql("select member_id from housing.member where kakao_subject = :subject")
            .param("subject", kakaoSubject)
            .query(Long.class)
            .single();
    }

    @Test
    void requestIsBuiltFromStoredProfileAndRejudgedAfterProfileChange() throws IOException {
        answerJudged();
        long minsu = memberId("minsu");
        service.createAssessment(minsu, NOTICE);

        // 프로필 수정 API처럼 값을 바꾸고 입력 버전을 한 번 올린다(MemberInputVersionService)
        jdbcClient.sql("""
                update housing.member_profile_basic set applicant_monthly_income = 3100000 where member_id = :id
                """).param("id", minsu).update();
        jdbcClient.sql("update housing.member set input_version = input_version + 1 where member_id = :id")
            .param("id", minsu).update();

        assertThatThrownBy(() -> service.getAssessment(minsu, NOTICE))
            .isInstanceOf(AssessmentNotFoundException.class);
        service.createAssessment(minsu, NOTICE);

        ArgumentCaptor<JudgmentDetailRequest> captor = ArgumentCaptor.forClass(JudgmentDetailRequest.class);
        verify(judgmentClient, times(2)).judgeDetail(captor.capture());
        Person first = captor.getAllValues().get(0).person();
        Person second = captor.getAllValues().get(1).person();
        assertThat(first.profileVersion()).isEqualTo(7);
        assertThat(first.facts())
            .containsEntry("applicant_monthly_income", 2800000L)
            .containsEntry("residence_sido", "서울특별시")
            .containsEntry("residence_sigungu", "서울특별시 강남구")
            .doesNotContainKey("subscription_payment_count");
        assertThat(first.unknownFields()).containsExactly("subscription_payment_count");
        assertThat(first.notApplicableFields()).containsExactlyInAnyOrder("marriage_date", "welfare_qualifications");
        assertThat(second.profileVersion()).isEqualTo(8);
        assertThat(second.facts()).containsEntry("applicant_monthly_income", 3100000L);
        assertThat(recordRepository.count()).isEqualTo(2);
    }

    private void answerJudged() throws IOException {
        answerJudged(false);
    }

    /** 소득·자산·자동차를 답하는 6단계 저장(-244 U4가 쓰는 {@link OnboardingService#saveOnboardingStep}) */
    private void saveIncomeStep(long memberId, long income) {
        onboardingService.saveOnboardingStep(memberId, 6, new OnboardingStepServiceRequest(List.of(
            new OnboardingStepServiceRequest.AnswerInput("applicant_monthly_income", AnswerState.ANSWERED,
                mapper.readTree(Long.toString(income))),
            new OnboardingStepServiceRequest.AnswerInput("applicant_total_assets", AnswerState.ANSWERED,
                mapper.readTree("30000000")),
            new OnboardingStepServiceRequest.AnswerInput("owns_car", AnswerState.ANSWERED,
                mapper.readTree("false"))), null));
    }

    private void insertFailedRevision() {
        jdbcClient.sql("""
                insert into housing.notice_revision
                    (notice_version_id, rule_revision, processing_status, processing_failure_detail, extracted_at,
                     supporting_objects_json)
                select notice_version_id, 1, 'FAILED', 'PARSE_FAILED', timestamptz '2026-10-25 09:00:00+09',
                       '{}'::jsonb
                from housing.notice_version
                where source_notice_version_id = :version
                """)
            .param("version", VERSION)
            .update();
    }

    /** 182 정답 U4-08 응답에서 judged만 이 테스트의 공고 버전·규칙 차수·엔진 버전·신청일 기준 여부로 바꾼다 */
    private void answerJudged(boolean usesApplyDate) throws IOException {
        JudgmentDetailResponse expected;
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/cases/U4-08.json")) {
            assertThat(input).isNotNull();
            expected = mapper.treeToValue(mapper.readTree(input).get("expected"), JudgmentDetailResponse.class);
        }
        Judged base = expected.judged();
        Judged judged = new Judged(VERSION, 0, base.schemaVersion(), "0.1.0", base.judgeDate(), base.profileVersion(),
            usesApplyDate, base.baseDates());
        JudgmentDetailResponse response = new JudgmentDetailResponse(expected.status(), judged, expected.notice(),
            expected.tracks(), expected.fieldsToAsk(), expected.applies(), null);
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.Success<>(response));
    }
}
