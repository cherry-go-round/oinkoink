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
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.application.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentSummary;
import com.oinkoink.domain.judgment.domain.entity.AssessmentRecord;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.infrastructure.client.RequestFailureReason;
import com.oinkoink.domain.judgment.infrastructure.client.dto.BatchItem;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Judged;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader;
import com.oinkoink.domain.judgment.infrastructure.persistence.NoticeAnswerRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.ReuseKeyCalculator;
import com.oinkoink.domain.judgment.infrastructure.profile.MemberProfileSnapshotReader;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 판정 기록 저장·재사용·판정 개방 여부·이전 기준 결과를 실제 DB(-228 DDL)로 본다(-236 해야 할 일 7, 민수).
 * U4 테스트 27~30의 화면 값과 다건 조회의 DB 조회(-280)도 여기서 본다.
 *
 * <p>판정 API는 가짜(Mockito)이고 182 정답 U4-08 응답을 돌려준다. 시계는 테스트마다 고정해 서비스를 직접 만든다.
 * 픽스처(judgment/record-fixture.sql)와 기록은 테스트 트랜잭션 안에서 넣고 테스트가 끝나면 되돌린다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/judgment/record-fixture.sql", "/judgment/profile-fixture.sql"})
class NoticeJudgmentRecordTest {

    private long minsu;
    private static final String V1 = "NV-M08-1";
    private static final String V2 = "NV-M08-2";
    private static final Instant OCT_26 = Instant.parse("2026-10-26T03:00:00Z");
    private static final Instant OCT_26_EVENING = Instant.parse("2026-10-26T12:00:00Z");
    private static final Instant OCT_27 = Instant.parse("2026-10-27T03:00:00Z");

    private final JsonMapper mapper = JudgmentJsonMapper.create();

    @Autowired
    private JudgmentTargetReader targetReader;

    @Autowired
    private NoticeAnswerRepository noticeAnswerRepository;

    @Autowired
    private AssessmentRecordRepository recordRepository;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private MemberProfileSnapshotReader profileReader;

    private JudgmentClient judgmentClient;

    @BeforeEach
    void setUp() {
        judgmentClient = mock(JudgmentClient.class);
        minsu = memberIdOf("minsu");
    }

    @Test
    void firstViewIsRecordedAndSecondViewReusesRecord() throws IOException {
        answerJudged(V1, 0, false);
        NoticeJudgmentService service = serviceAt(OCT_26);

        NoticeJudgmentResponse first = service.getNoticeJudgment(minsu, V1);
        NoticeJudgmentResponse second = service.getNoticeJudgment(minsu, V1);

        assertThat(first.judgmentStatus()).isEqualTo(JudgmentStatus.JUDGED);
        assertThat(second.judgmentStatus()).isEqualTo(JudgmentStatus.JUDGED);
        assertThat(second.previousResult()).isFalse();
        assertThat(second.notice()).isEqualTo(first.notice());
        assertThat(second.tracks()).isEqualTo(first.tracks());
        assertThat(second.fieldsToAsk()).isEqualTo(first.fieldsToAsk());
        assertThat(second.judgedAt()).isEqualTo(first.judgedAt());
        assertThat(second.usesApplyDate()).isFalse();
        verify(judgmentClient, times(1)).judgeDetail(any());
        assertThat(countRecords()).isEqualTo(1);
    }

    @Test
    void recordKeepsWhatIsNeededToReproduce() throws IOException {
        answerJudged(V1, 0, false);

        serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        AssessmentRecord record = recordRepository.findAll().getFirst();
        assertThat(record.getRuleRevision()).isZero();
        assertThat(record.getInputVersion()).isEqualTo(7);
        assertThat(record.getOverallResult()).isEqualTo("ELIGIBLE");
        assertThat(record.getEngineVersion()).isEqualTo("0.1.0");
        assertThat(record.getEngineSchemaVersion()).isEqualTo("1.5");
        assertThat(record.getReuseKey()).matches("^[0-9a-f]{64}$");
        assertThat(record.getAssessedOnKst()).isEqualTo(LocalDate.of(2026, 10, 26));
        JsonNode input = mapper.readTree(record.getAssessmentInputJson());
        assertThat(input.get("notice_version_id").asString()).isEqualTo(V1);
        assertThat(input.get("judge_date").asString()).isEqualTo("2026-10-26");
        assertThat(input.get("person").get("profile_version").asInt()).isEqualTo(7);
        assertThat(input.get("person").get("facts").get("applicant_monthly_income").asInt()).isEqualTo(2800000);
        assertThat(input.get("person").get("facts").get("residence_sido").asString()).isEqualTo("서울특별시");
        JsonNode context = mapper.readTree(record.getAssessmentContextJson());
        assertThat(context.get("judged").get("base_dates").get(0).get("kind").asString()).isEqualTo("NOTICE_DATE");
        assertThat(context.get("notice").get("best_apply_track_id").asString()).isEqualTo("AT-M08-youth-general");
        JsonNode tracks = mapper.readTree(record.getConditionAssessmentResultsJson());
        assertThat(tracks.get(0).get("conditions").isArray()).isTrue();
        assertThat(mapper.readTree(record.getRankResultsJson()).get(0).get("rank").get("value").asInt())
            .isEqualTo(3);
    }

    @Test
    void storedRecordCannotBeUpdated() throws IOException {
        answerJudged(V1, 0, false);
        serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        assertThatThrownBy(() -> jdbcClient.sql("update housing.assessment_record set overall_result = 'INELIGIBLE'")
            .update())
            .isInstanceOf(DataAccessException.class)
            .hasMessageContaining("판정 기록은 변경하지 않고");
    }

    @Test
    void inputVersionChangeRejudgesThenReuses() throws IOException {
        answerJudged(V1, 0, false);
        NoticeJudgmentService service = serviceAt(OCT_26);
        service.getNoticeJudgment(minsu, V1);

        // 부모 소득을 저장했다고 보고 입력 버전을 올린다(쓰기 쪽은 -168)
        jdbcClient.sql("update housing.member set input_version = 8 where kakao_subject = 'minsu'").update();
        service.getNoticeJudgment(minsu, V1);
        service.getNoticeJudgment(minsu, V1);

        verify(judgmentClient, times(2)).judgeDetail(any());
        assertThat(countRecords()).isEqualTo(2);
        assertThat(recordRepository.findAll()).extracting(AssessmentRecord::getInputVersion)
            .containsExactlyInAnyOrder(7L, 8L);
    }

    @Test
    void correctedNoticeVersionRejudges() throws IOException {
        NoticeJudgmentService service = serviceAt(OCT_26);
        answerJudged(V1, 0, false);
        service.getNoticeJudgment(minsu, V1);

        answerJudged(V2, 0, false);
        NoticeJudgmentResponse response = service.getNoticeJudgment(minsu, V2);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.JUDGED);
        verify(judgmentClient, times(2)).judgeDetail(any());
        assertThat(countRecords()).isEqualTo(2);
    }

    @Test
    void ruleRevisionIncreaseRejudges() throws IOException {
        NoticeJudgmentService service = serviceAt(OCT_26);
        answerJudged(V1, 0, false);
        service.getNoticeJudgment(minsu, V1);

        publishRuleRevision(V1, 1);
        answerJudged(V1, 1, false);
        service.getNoticeJudgment(minsu, V1);
        service.getNoticeJudgment(minsu, V1);

        verify(judgmentClient, times(2)).judgeDetail(any());
        assertThat(recordRepository.findAll()).extracting(AssessmentRecord::getRuleRevision)
            .containsExactlyInAnyOrder(0, 1);
    }

    @Test
    void applyDateRecordIsReusedOnlyOnSameDay() throws IOException {
        // 청년 전세임대처럼 신청일 기준 규칙이 있는 공고: 10/26 결과는 10/26에만 쓰고 10/27에는 다시 판정한다
        answerJudged(V1, 0, true);
        serviceAt(OCT_26).getNoticeJudgment(minsu, V1);
        NoticeJudgmentResponse sameDay = serviceAt(OCT_26_EVENING).getNoticeJudgment(minsu, V1);

        NoticeJudgmentResponse nextDay = serviceAt(OCT_27).getNoticeJudgment(minsu, V1);

        assertThat(sameDay.usesApplyDate()).isTrue();
        assertThat(nextDay.judgmentStatus()).isEqualTo(JudgmentStatus.JUDGED);
        verify(judgmentClient, times(2)).judgeDetail(any());
        assertThat(recordRepository.findAll()).extracting(AssessmentRecord::getAssessedOnKst)
            .containsExactlyInAnyOrder(LocalDate.of(2026, 10, 26), LocalDate.of(2026, 10, 27));
    }

    @Test
    void fixedDateRecordIsReusedOnLaterDays() throws IOException {
        answerJudged(V1, 0, false);
        serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        serviceAt(OCT_27).getNoticeJudgment(minsu, V1);

        verify(judgmentClient, times(1)).judgeDetail(any());
    }

    @Test
    void closedProductIsNotSupportedAndReopeningRejudges() throws IOException {
        answerJudged(V1, 0, false);
        serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        setJudgmentEnabled(false, OCT_26_EVENING);
        NoticeJudgmentResponse closed = serviceAt(OCT_26_EVENING).getNoticeJudgment(minsu, V1);
        setJudgmentEnabled(true, OCT_27);
        NoticeJudgmentResponse reopened = serviceAt(OCT_27).getNoticeJudgment(minsu, V1);

        assertThat(closed.judgmentStatus()).isEqualTo(JudgmentStatus.NOT_SUPPORTED);
        assertThat(closed.notice()).isNull();
        assertThat(reopened.judgmentStatus()).isEqualTo(JudgmentStatus.JUDGED);
        verify(judgmentClient, times(2)).judgeDetail(any());
        // 닫혀 있는 동안 과거 기록은 지우지 않는다
        assertThat(countRecords()).isEqualTo(2);
    }

    @Test
    void notReadyReturnsPreviousResultAsUpdating() throws IOException {
        answerJudged(V1, 0, false);
        NoticeJudgmentResponse judged = serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        // 정정 v2를 처리하는 중이라 판정 API가 NOT_READY로 답한다
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());
        NoticeJudgmentResponse response = serviceAt(OCT_27).getNoticeJudgment(minsu, V2);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.UPDATING);
        assertThat(response.previousResult()).isTrue();
        assertThat(response.notice()).isEqualTo(judged.notice());
        assertThat(response.judgedAt()).isEqualTo(judged.judgedAt());
        assertThat(countRecords()).isEqualTo(1);
    }

    @Test
    void failuresReturnPreviousResultAndAreNotRecorded() throws IOException {
        answerJudged(V1, 0, false);
        serviceAt(OCT_26).getNoticeJudgment(minsu, V1);
        jdbcClient.sql("update housing.member set input_version = 8 where kakao_subject = 'minsu'").update();

        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.JudgmentError<>());
        NoticeJudgmentResponse error = serviceAt(OCT_27).getNoticeJudgment(minsu, V1);
        when(judgmentClient.judgeDetail(any()))
            .thenReturn(new JudgmentResult.RequestFailure<>(RequestFailureReason.TIMEOUT));
        NoticeJudgmentResponse timeout = serviceAt(OCT_27).getNoticeJudgment(minsu, V1);

        assertThat(error.judgmentStatus()).isEqualTo(JudgmentStatus.FAILED);
        assertThat(error.failureReason()).isEqualTo(JudgmentFailureReason.JUDGMENT_ERROR);
        assertThat(error.previousResult()).isTrue();
        assertThat(error.notice()).isNotNull();
        assertThat(timeout.failureReason()).isEqualTo(JudgmentFailureReason.TIMEOUT);
        assertThat(timeout.previousResult()).isTrue();
        assertThat(countRecords()).isEqualTo(1);
    }

    @Test
    void failureWithoutPreviousRecordHasNoResult() {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.JudgmentError<>());

        NoticeJudgmentResponse response = serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.FAILED);
        assertThat(response.previousResult()).isFalse();
        assertThat(response.notice()).isNull();
        assertThat(countRecords()).isZero();
    }

    // U4 테스트 27~30(판정 상태와 접수 상태): 화면이 쓰는 값까지 본다(-280)

    @Test
    void u4Case27AnalysisFailureHasNoResult() {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.JudgmentError<>());

        NoticeJudgmentResponse response = serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.FAILED);
        assertThat(response.failureReason()).isEqualTo(JudgmentFailureReason.JUDGMENT_ERROR);
        assertThat(response.notice()).isNull();
        assertThat(response.unitCountLabel()).isNull();
        assertThat(response.tracks()).isNull();
        assertThat(response.previousBasisLabel()).isNull();
    }

    @Test
    void u4Case28FirstAnalysisIsUpdatingWithoutResult() {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());

        NoticeJudgmentResponse response = serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.UPDATING);
        assertThat(response.previousResult()).isFalse();
        assertThat(response.notice()).isNull();
        assertThat(response.tracks()).isNull();
        assertThat(response.previousBasisLabel()).isNull();
    }

    @Test
    void u4Case29CorrectionShowsPreviousEligibleWithNoticeDate() throws IOException {
        jdbcClient.sql("""
                update housing.notice_version
                set notice_date = date '2026-10-20'
                where source_notice_version_id = :sourceId
                """)
            .param("sourceId", V1)
            .update();
        answerJudged(V1, 0, false);
        serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());
        NoticeJudgmentResponse response = serviceAt(OCT_27).getNoticeJudgment(minsu, V2);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.UPDATING);
        assertThat(response.previousResult()).isTrue();
        assertThat(response.previousBasisLabel()).isEqualTo("10.20 공고 기준");
        assertThat(response.notice().result()).isEqualTo("ELIGIBLE");
        assertThat(response.unitCountLabel()).isNull();
        assertThat(response.tracks().getFirst().view().summary()).isEqualTo("지원 가능 (3순위)");
        assertThat(response.tracks().getFirst().view().rankCardOpen()).isTrue();
    }

    @Test
    void previousResultWithoutNoticeDateHasNoBasisLabel() throws IOException {
        answerJudged(V1, 0, false);
        serviceAt(OCT_26).getNoticeJudgment(minsu, V1);

        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());
        NoticeJudgmentResponse response = serviceAt(OCT_27).getNoticeJudgment(minsu, V2);

        assertThat(response.previousResult()).isTrue();
        assertThat(response.previousBasisLabel()).isNull();
    }

    @Test
    void u4Case30WithoutProfileIsNotEvaluated() {
        NoticeJudgmentResponse response = serviceAt(OCT_26).getNoticeJudgment(memberIdOf("nobody"), V1);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.NOT_EVALUATED);
        assertThat(response.notice()).isNull();
        assertThat(response.tracks()).isNull();
        verify(judgmentClient, times(0)).judgeDetail(any());
    }

    @Test
    void reusedRecordKeepsScreenValues() throws IOException {
        answerJudged(V1, 0, false);
        NoticeJudgmentService service = serviceAt(OCT_26);

        NoticeJudgmentResponse first = service.getNoticeJudgment(minsu, V1);
        NoticeJudgmentResponse reused = service.getNoticeJudgment(minsu, V1);

        assertThat(first.tracks().getFirst().view().summary()).isEqualTo("지원 가능 (3순위)");
        assertThat(reused.tracks()).isEqualTo(first.tracks());
        verify(judgmentClient, times(1)).judgeDetail(any());
    }

    @Test
    void tokenMemberSummariesSkipUnknownVersionsAndClosedProducts() throws IOException {
        JudgmentDetailResponse expected = readU4Expected();
        BatchItem item = new BatchItem(V1, expected.status(), expected.judged(), expected.notice(), List.of());
        when(judgmentClient.judgeBatch(any())).thenReturn(List.of(new JudgmentResult.Success<>(item)));

        List<NoticeJudgmentSummary> summaries = serviceAt(OCT_26)
            .findNoticeJudgmentSummaries(minsu, List.of("NV-NONE-1", V1));
        setJudgmentEnabled(false, OCT_26_EVENING);
        List<NoticeJudgmentSummary> closed = serviceAt(OCT_26_EVENING)
            .findNoticeJudgmentSummaries(minsu, List.of(V1, V2));

        assertThat(summaries).extracting(NoticeJudgmentSummary::noticeVersionId).containsExactly(V1);
        assertThat(summaries.getFirst().judgmentStatus()).isEqualTo(JudgmentStatus.JUDGED);
        assertThat(closed).extracting(NoticeJudgmentSummary::judgmentStatus)
            .containsExactly(JudgmentStatus.NOT_SUPPORTED, JudgmentStatus.NOT_SUPPORTED);
        verify(judgmentClient, times(1)).judgeBatch(any());
        assertThat(countRecords()).isZero();
    }

    private long memberIdOf(String kakaoSubject) {
        return jdbcClient.sql("select member_id from housing.member where kakao_subject = :subject")
            .param("subject", kakaoSubject)
            .query(Long.class)
            .single();
    }

    private NoticeJudgmentService serviceAt(Instant instant) {
        Clock clock = TestClocks.fixedAt(instant);
        return new NoticeJudgmentService(profileReader, new JudgmentRequestFactory(clock), judgmentClient,
            targetReader, recordRepository, new AssessmentRecordMapper(), new ReuseKeyCalculator(),
            noticeAnswerRepository, clock, "0.1.0");
    }

    /** 182 정답 U4-08(= -183 예시 01)의 응답에서 judged만 이 테스트의 공고 버전·규칙 차수·엔진 버전으로 바꾼다 */
    private void answerJudged(String noticeVersionId, int ruleRevision, boolean usesApplyDate) throws IOException {
        JudgmentDetailResponse expected = readU4Expected();
        Judged base = expected.judged();
        Judged judged = new Judged(noticeVersionId, ruleRevision, base.schemaVersion(), "0.1.0", base.judgeDate(),
            base.profileVersion(), usesApplyDate, base.baseDates());
        JudgmentDetailResponse response = new JudgmentDetailResponse(expected.status(), judged, expected.notice(),
            expected.tracks(), expected.fieldsToAsk(), expected.applies(), null);
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.Success<>(response));
    }

    private JudgmentDetailResponse readU4Expected() throws IOException {
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/cases/U4-08.json")) {
            assertThat(input).isNotNull();
            return mapper.treeToValue(mapper.readTree(input).get("expected"), JudgmentDetailResponse.class);
        }
    }

    private void publishRuleRevision(String sourceNoticeVersionId, int ruleRevision) {
        jdbcClient.sql("""
                insert into housing.notice_revision
                    (notice_version_id, rule_revision, processing_status, extracted_at, supporting_objects_json)
                select notice_version_id, :ruleRevision, 'COMPLETE', now(), '{}'::jsonb
                from housing.notice_version
                where source_notice_version_id = :sourceId
                """)
            .param("ruleRevision", ruleRevision)
            .param("sourceId", sourceNoticeVersionId)
            .update();
        jdbcClient.sql("""
                select housing.activate_notice_revision(notice_version_id, :ruleRevision)
                from housing.notice_version
                where source_notice_version_id = :sourceId
                """)
            .param("ruleRevision", ruleRevision)
            .param("sourceId", sourceNoticeVersionId)
            .query()
            .listOfRows();
    }

    private void setJudgmentEnabled(boolean enabled, Instant enabledAt) {
        jdbcClient.sql("""
                update housing.supply_type_mapping
                set judgment_enabled = :enabled, judgment_enabled_at = :enabledAt
                where supply_type_key = 'TEST:youth-purchase'
                """)
            .param("enabled", enabled)
            .param("enabledAt", enabledAt.atOffset(ZoneOffset.UTC))
            .update();
    }

    private long countRecords() {
        return recordRepository.count();
    }

}
