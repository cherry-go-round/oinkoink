package com.oinkoink.domain.judgment.application;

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

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.application.dto.response.AssessmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.application.dto.response.AssessmentTrack;
import com.oinkoink.domain.judgment.application.dto.response.DefaultTrack;
import com.oinkoink.domain.judgment.application.dto.response.Freshness;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.application.exception.NoticeNotFoundException;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.infrastructure.client.RequestFailureReason;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Judged;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Person;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader;
import com.oinkoink.domain.judgment.infrastructure.persistence.NoticeAnswerRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.ReuseKeyCalculator;
import com.oinkoink.domain.notice.application.NoticeTrackQueryRepository;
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

    private final JsonMapper mapper = JudgmentJsonMapper.create();

    @Autowired
    private NoticeTrackQueryRepository noticeTrackQuery;

    @Autowired
    private NoticeAnswerRepository noticeAnswerRepository;

    @Autowired
    private QuestionResolverFactory questionResolverFactory;

    @Autowired
    private JudgmentTargetReader targetReader;

    @Autowired
    private MemberProfileSnapshotService profileReader;

    @Autowired
    private AssessmentRecordRepository recordRepository;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private MyTrackService myTrackService;

    private JudgmentClient judgmentClient;
    private NoticeAssessmentService service;

    @BeforeEach
    void setUp() {
        judgmentClient = mock(JudgmentClient.class);
        Clock clock = TestClocks.fixedAt(OCT_26);
        service = new NoticeAssessmentService(noticeTrackQuery, profileReader,
            new JudgmentRequestFactory(clock), judgmentClient, targetReader, recordRepository,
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
    void requestFailureCarriesPreviousRecord() throws IOException {
        answerJudged();
        service.createAssessment(memberId("minsu"), NOTICE);
        // 입력 버전이 바뀌면 기록을 재사용하지 않고 다시 판정한다
        jdbcClient.sql("update housing.member set input_version = 8 where kakao_subject = 'minsu'").update();
        when(judgmentClient.judgeDetail(any()))
            .thenReturn(new JudgmentResult.RequestFailure<>(RequestFailureReason.TIMEOUT));

        AssessmentResponse response = service.createAssessment(memberId("minsu"), NOTICE);

        assertThat(response.assessmentState()).isEqualTo(JudgmentStatus.FAILED);
        assertThat(response.failureReason()).isEqualTo(AssessmentFailureReason.REQUEST_FAILED);
        assertThat(response.freshness()).isEqualTo(Freshness.PREVIOUS);
        assertThat(response.tracks()).extracting(AssessmentTrack::trackId).containsExactly(YOUTH);
        assertThat(response.tracks().getFirst().assessmentId()).endsWith(":" + YOUTH);
        assertThatThrownBy(() -> service.getAssessment(memberId("minsu"), NOTICE))
            .isInstanceOf(AssessmentNotFoundException.class);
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

    /** 182 정답 U4-08 응답에서 judged만 이 테스트의 공고 버전·규칙 차수·엔진 버전으로 바꾼다 */
    private void answerJudged() throws IOException {
        JudgmentDetailResponse expected;
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/cases/U4-08.json")) {
            assertThat(input).isNotNull();
            expected = mapper.treeToValue(mapper.readTree(input).get("expected"), JudgmentDetailResponse.class);
        }
        Judged base = expected.judged();
        Judged judged = new Judged(VERSION, 0, base.schemaVersion(), "0.1.0", base.judgeDate(), base.profileVersion(),
            false, base.baseDates());
        JudgmentDetailResponse response = new JudgmentDetailResponse(expected.status(), judged, expected.notice(),
            expected.tracks(), expected.fieldsToAsk(), expected.applies(), null);
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.Success<>(response));
    }
}
