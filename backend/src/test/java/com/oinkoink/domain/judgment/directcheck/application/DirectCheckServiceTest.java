package com.oinkoink.domain.judgment.directcheck.application;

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
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionResolverFactory;
import com.oinkoink.domain.judgment.assessment.application.AssessmentConditionService;
import com.oinkoink.domain.judgment.assessment.application.MemberProfileSnapshotService;
import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentRecordNotFoundException;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.assessment.infrastructure.ReuseKeyCalculator;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.Judged;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.judgment.directcheck.application.dto.response.DirectCheckResponse;
import com.oinkoink.domain.judgment.directcheck.application.exception.DirectCheckNotFoundException;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackQueryRepository;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/**
 * 직접 확인 조건 「해당 없음」 체크(A31·A32)와 A3 {@code checked}(-665)를 실제 DB로 본다. A2로 판정 기록을 만든 뒤
 * 그 assessmentId로 체크한다. 판정 API는 가짜(Mockito)이고 182 정답 U4-08 응답의 R-M08-04를 직접 확인 줄로 바꿔 돌려준다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/judgment/assessment-fixture.sql", "/judgment/profile-fixture.sql"})
class DirectCheckServiceTest {

    private static final String NOTICE = "N-A355";
    private static final String VERSION = "NV-A355-1";
    private static final String DIRECT_CHECK_RULE = "R-M08-04";
    private static final String MET_RULE = "R-M08-01";
    private static final Instant OCT_26 = Instant.parse("2026-10-26T03:00:00Z");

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
    private AssessmentConditionService conditionService;

    @Autowired
    private DirectCheckService directCheckService;

    @Autowired
    private DirectCheckQueryRepository directCheckQueryRepository;

    @Autowired
    private JdbcClient jdbcClient;

    private JudgmentClient judgmentClient;

    private NoticeAssessmentService assessmentService;

    @BeforeEach
    void setUp() throws IOException {
        judgmentClient = mock(JudgmentClient.class);
        Clock clock = TestClocks.fixedAt(OCT_26);
        assessmentService = new NoticeAssessmentService(noticeTrackQuery, profileReader,
            new JudgmentRequestFactory(clock), judgmentClient, memberProfiles, myTrackQuery, recordRepository,
            new AssessmentRecordMapper(), new ReuseKeyCalculator(), noticeAnswerRepository,
            questionResolverFactory, clock, "0.1.0");
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.Success<>(readResponse()));
    }

    @Test
    void checkedDirectCheckLineShowsInConditions() {
        String assessmentId = assess();
        Map<String, AssessmentCondition> before = conditionsById(assessmentId);

        DirectCheckResponse response = directCheckService.checkCondition(minsu(), assessmentId, DIRECT_CHECK_RULE);
        Map<String, AssessmentCondition> after = conditionsById(assessmentId);

        assertThat(response).isEqualTo(new DirectCheckResponse(DIRECT_CHECK_RULE, true));
        assertThat(before.get(DIRECT_CHECK_RULE).checked()).isFalse();
        assertThat(after.get(DIRECT_CHECK_RULE).checked()).isTrue();
        // 직접 확인이 아닌 줄은 체크 칸이 없다
        assertThat(after.get(MET_RULE).checked()).isNull();
    }

    @Test
    void sameRequestTwiceGivesSameResult() {
        String assessmentId = assess();

        directCheckService.checkCondition(minsu(), assessmentId, DIRECT_CHECK_RULE);
        OffsetDateTime firstCheckedAt = checkedAt();
        directCheckService.checkCondition(minsu(), assessmentId, DIRECT_CHECK_RULE);

        assertThat(countChecks()).isEqualTo(1);
        assertThat(checkedAt()).isEqualTo(firstCheckedAt);

        assertThat(directCheckService.uncheckCondition(minsu(), assessmentId, DIRECT_CHECK_RULE))
            .isEqualTo(new DirectCheckResponse(DIRECT_CHECK_RULE, false));
        assertThat(directCheckService.uncheckCondition(minsu(), assessmentId, DIRECT_CHECK_RULE))
            .isEqualTo(new DirectCheckResponse(DIRECT_CHECK_RULE, false));
        assertThat(countChecks()).isZero();
        assertThat(conditionsById(assessmentId).get(DIRECT_CHECK_RULE).checked()).isFalse();
    }

    @Test
    void onlyDirectCheckLinesOfOwnAssessmentCanBeChecked() {
        String assessmentId = assess();

        assertThatThrownBy(() -> directCheckService.checkCondition(minsu(), assessmentId, MET_RULE))
            .isInstanceOf(DirectCheckNotFoundException.class);
        assertThatThrownBy(() -> directCheckService.uncheckCondition(minsu(), assessmentId, "R-NONE"))
            .isInstanceOf(DirectCheckNotFoundException.class);
        assertThatThrownBy(() -> directCheckService.checkCondition(memberId("nobody"), assessmentId,
            DIRECT_CHECK_RULE))
            .isInstanceOf(AssessmentRecordNotFoundException.class);
        assertThat(countChecks()).isZero();
    }

    @Test
    void checkDoesNotChangeJudgment() {
        String assessmentId = assess();
        List<String> resultsBefore = results(assessmentId);
        long recordsBefore = countRecords();

        directCheckService.checkCondition(minsu(), assessmentId, DIRECT_CHECK_RULE);

        // 판정 요청에 체크가 실리지 않아 A1이 같은 기록을 재사용하고 판정 API를 다시 부르지 않는다
        assertThat(assessmentService.getAssessment(minsu(), NOTICE).tracks().getFirst().assessmentId())
            .isEqualTo(assessmentId);
        verify(judgmentClient, times(1)).judgeDetail(any());
        assertThat(countRecords()).isEqualTo(recordsBefore);
        assertThat(results(assessmentId)).isEqualTo(resultsBefore);
    }

    @Test
    void checkStaysWithItsNoticeVersion() {
        String assessmentId = assess();
        long version1 = noticeVersionId(VERSION);
        directCheckService.checkCondition(minsu(), assessmentId, DIRECT_CHECK_RULE);

        long version2 = createCorrectedVersion();

        assertThat(directCheckQueryRepository.findCheckedRuleIds(minsu(), version1))
            .containsExactly(DIRECT_CHECK_RULE);
        assertThat(directCheckQueryRepository.findCheckedRuleIds(minsu(), version2)).isEmpty();
    }

    private String assess() {
        return assessmentService.createAssessment(minsu(), NOTICE).tracks().getFirst().assessmentId();
    }

    private Map<String, AssessmentCondition> conditionsById(String assessmentId) {
        return conditionService.getConditions(minsu(), assessmentId).conditions().stream()
            .collect(Collectors.toMap(AssessmentCondition::conditionId, Function.identity()));
    }

    private List<String> results(String assessmentId) {
        return conditionService.getConditions(minsu(), assessmentId).conditions().stream()
            .map(condition -> condition.conditionId() + "=" + condition.result() + "/" + condition.reasonCode())
            .toList();
    }

    private long minsu() {
        return memberId("minsu");
    }

    private long memberId(String kakaoSubject) {
        return jdbcClient.sql("select member_id from housing.member where kakao_subject = :subject")
            .param("subject", kakaoSubject)
            .query(Long.class)
            .single();
    }

    private long noticeVersionId(String sourceVersionId) {
        return jdbcClient.sql("""
                select notice_version_id from housing.notice_version where source_notice_version_id = :id
                """)
            .param("id", sourceVersionId)
            .query(Long.class)
            .single();
    }

    /** 정정공고처럼 같은 공고의 새 버전을 만든다 */
    private long createCorrectedVersion() {
        jdbcClient.sql("""
                insert into housing.notice_version
                    (notice_id, version_no, previous_version_id, source_notice_id, notice_date, notice_date_certainty,
                     schema_version, source_notice_version_id, collect_status, post_status)
                select notice_id, 2, notice_version_id, 'TEST-A355', date '2026-10-20', 'CONFIRMED', '1.5',
                       'NV-A355-2', 'COMPLETE', 'ACTIVE'
                from housing.notice_version
                where source_notice_version_id = :version
                """)
            .param("version", VERSION)
            .update();
        return noticeVersionId("NV-A355-2");
    }

    private long countChecks() {
        return jdbcClient.sql("select count(*) from housing.direct_check_confirmation where member_id = :memberId")
            .param("memberId", minsu())
            .query(Long.class)
            .single();
    }

    private OffsetDateTime checkedAt() {
        return jdbcClient.sql("select checked_at from housing.direct_check_confirmation where member_id = :memberId")
            .param("memberId", minsu())
            .query(OffsetDateTime.class)
            .single();
    }

    private long countRecords() {
        return jdbcClient.sql("select count(*) from housing.assessment_record where member_id = :memberId")
            .param("memberId", minsu())
            .query(Long.class)
            .single();
    }

    /**
     * 182 정답 U4-08 응답의 judged를 이 테스트의 공고 버전·규칙 차수·엔진 버전으로 바꾸고, 첫 신청 구분의
     * {@value #DIRECT_CHECK_RULE}를 직접 확인 줄(NEEDS_REVIEW, 사유 DIRECT_CHECK, 종합 제외)로 바꾼다.
     */
    private JudgmentDetailResponse readResponse() throws IOException {
        JudgmentDetailResponse expected;
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/cases/U4-08.json")) {
            assertThat(input).isNotNull();
            expected = mapper.treeToValue(mapper.readTree(input).get("expected"), JudgmentDetailResponse.class);
        }
        Judged base = expected.judged();
        Judged judged = new Judged(VERSION, 0, base.schemaVersion(), "0.1.0", base.judgeDate(), base.profileVersion(),
            false, base.baseDates());
        List<Track> tracks = expected.tracks().stream()
            .map(track -> track == expected.tracks().getFirst() ? withDirectCheck(track) : track)
            .toList();
        return new JudgmentDetailResponse(expected.status(), judged, expected.notice(), tracks,
            expected.fieldsToAsk(), expected.applies(), null);
    }

    private static Track withDirectCheck(Track track) {
        List<Condition> conditions = track.conditions().stream()
            .map(condition -> DIRECT_CHECK_RULE.equals(condition.ruleId()) ? toDirectCheck(condition) : condition)
            .toList();
        return new Track(track.applyTrackId(), track.identification(), track.result(), track.bestScopeUnit(),
            track.mainReason(), track.decisiveRuleIds(), track.scopeUnits(), track.units(), conditions,
            track.fieldsToAsk(), track.rank(), track.points(), track.documents(), track.checkGuides());
    }

    private static Condition toDirectCheck(Condition condition) {
        return new Condition(condition.ruleId(), "FOREIGNER", condition.scopeUnit(), condition.recruitUnitId(),
            condition.stage(), condition.grade(), false, "NEEDS_REVIEW", List.of("DIRECT_CHECK"), "DIRECT_CHECK",
            condition.tags(), condition.conflictGroup(), condition.evidenceClauseIds(), List.of(), null,
            condition.display());
    }
}
