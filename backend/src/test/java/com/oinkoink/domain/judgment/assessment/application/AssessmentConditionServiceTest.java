package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionResolverFactory;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.MissingField;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse;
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
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackQueryRepository;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/**
 * A3 조건별 판정(-251)과 A4 순위(-356)를 실제 DB로 본다. A2(-355)로 판정 기록을 만든 뒤 그 assessmentId로 읽는다.
 * 판정 API는 가짜(Mockito)이고 182 정답 U4-08 응답을 돌려준다. 픽스처는 A1·A2 테스트와 같다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/judgment/assessment-fixture.sql", "/judgment/profile-fixture.sql"})
class AssessmentConditionServiceTest {

    private static final String NOTICE = "N-A355";
    private static final String VERSION = "NV-A355-1";
    private static final String YOUTH = "AT-M08-youth-general";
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
    private AssessmentRankingService rankingService;

    @Autowired
    private JdbcClient jdbcClient;

    private NoticeAssessmentService assessmentService;

    @BeforeEach
    void setUp() throws IOException {
        JudgmentClient judgmentClient = mock(JudgmentClient.class);
        Clock clock = TestClocks.fixedAt(OCT_26);
        assessmentService = new NoticeAssessmentService(noticeTrackQuery, profileReader,
            new JudgmentRequestFactory(clock), judgmentClient, memberProfiles, myTrackQuery, recordRepository,
            new AssessmentRecordMapper(), new ReuseKeyCalculator(), noticeAnswerRepository,
            questionResolverFactory, clock, "0.1.0");
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.Success<>(readU4Response()));
    }

    @Test
    void conditionsOfAssessedTrackAreRead() {
        String assessmentId = assess();

        ConditionsResponse response = conditionService.getConditions(memberId("minsu"), assessmentId);

        assertThat(response.assessmentId()).isEqualTo(assessmentId);
        assertThat(response.conditions()).isNotEmpty();
        assertThat(response.conditions()).extracting(AssessmentCondition::conditionId).contains("R-M08-01");
        assertThat(response.conditions()).allSatisfy(condition -> {
            assertThat(condition.evidenceCount()).isPositive();
            assertThat(condition.linkAction()).isNotNull();
        });
        assertThat(response.basis().baseDates()).isNotEmpty();
        assertThat(response.basis().todayApplyBasis()).isFalse();
        assertThat(response.basis().profileUpdatedAt()).isNotNull();
    }

    @Test
    void basisReadsNoticeDateAndLatestVersion() {
        jdbcClient.sql("update housing.notice_version set notice_date = date '2026-10-02' "
                + "where source_notice_version_id = :version")
            .param("version", VERSION)
            .update();
        String assessmentId = assess();

        ConditionsResponse current = conditionService.getConditions(memberId("minsu"), assessmentId);
        // 정정 버전이 현재 버전이 되면 그 기록은 이전 버전 기준이다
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
        jdbcClient.sql("""
                update housing.notice n set current_notice_version_id = nv.notice_version_id
                from housing.notice_version nv
                where nv.source_notice_version_id = 'NV-A355-2' and n.notice_id = nv.notice_id
                """)
            .update();
        ConditionsResponse previous = conditionService.getConditions(memberId("minsu"), assessmentId);

        assertThat(current.basis().noticeDate()).isEqualTo(LocalDate.of(2026, 10, 2));
        assertThat(current.basis().correctionApplied()).isFalse();
        assertThat(current.basis().latestNoticeDate()).isNull();
        assertThat(previous.basis().noticeDate()).isEqualTo(LocalDate.of(2026, 10, 2));
        assertThat(previous.basis().latestNoticeDate()).isEqualTo(LocalDate.of(2026, 10, 20));
    }

    @Test
    void profileUpdatedAtComesFromMember() {
        // profile_updated_at은 DB가 시각을 정한다(트리거). 그 값을 그대로 내리는지 본다
        String assessmentId = assess();
        OffsetDateTime stored = jdbcClient
            .sql("select profile_updated_at from housing.member where kakao_subject = 'minsu'")
            .query(OffsetDateTime.class)
            .single();

        ConditionsResponse response = conditionService.getConditions(memberId("minsu"), assessmentId);

        assertThat(response.basis().profileUpdatedAt()).isEqualTo(stored);
    }

    @Test
    void otherMembersOrUnknownAssessmentsAreNotFound() {
        String assessmentId = assess();
        long recordId = Long.parseLong(assessmentId.substring(0, assessmentId.indexOf(':')));

        assertThatThrownBy(() -> conditionService.getConditions(memberId("nobody"), assessmentId))
            .isInstanceOf(AssessmentRecordNotFoundException.class);
        assertThatThrownBy(() -> conditionService.getConditions(memberId("minsu"), recordId + ":AT-NONE"))
            .isInstanceOf(AssessmentRecordNotFoundException.class);
        assertThatThrownBy(() -> conditionService.getConditions(memberId("minsu"), (recordId + 1000) + ":" + YOUTH))
            .isInstanceOf(AssessmentRecordNotFoundException.class);
        assertThatThrownBy(() -> conditionService.getConditions(memberId("minsu"), "not-an-id"))
            .isInstanceOf(AssessmentRecordNotFoundException.class);
    }

    @Test
    void rankingOfAssessedTrackIsRead() {
        String assessmentId = assess();

        RankingResponse response = rankingService.getRanking(memberId("minsu"), assessmentId);

        // U4-08: 3순위 지원 가능, 2순위는 부모 소득이 빠져 확인 전
        assertThat(response.assessmentId()).isEqualTo(assessmentId);
        assertThat(response.rank().state()).isEqualTo("RANKED");
        assertThat(response.rank().value()).isEqualTo(3);
        assertThat(response.rank().basisConditions()).extracting(RankingResponse.BasisCondition::conditionId)
            .containsExactly("R-M08-10");
        // 가짜 판정 응답(U4-08)의 세대원 id(M1·M2)는 개발용 프로필 요청의 id(M-1·M-2)와 달라 관계를 모른다.
        // 실제 엔진은 요청의 id를 그대로 돌려준다. 관계 되돌리기 자체는 RankingAssemblerTest가 본다
        assertThat(response.rank().pendingHigherRanks()).containsExactly(new RankingResponse.PendingHigherRank(2,
            List.of(new MissingField("monthly_income", "HOUSEHOLD_MEMBER"))));
        assertThat(response.rank().evidenceCount()).isEqualTo(3);
        assertThat(response.points()).isNull();
        assertThatThrownBy(() -> rankingService.getRanking(memberId("nobody"), assessmentId))
            .isInstanceOf(AssessmentRecordNotFoundException.class);
    }

    private String assess() {
        return assessmentService.createAssessment(memberId("minsu"), NOTICE).tracks().getFirst().assessmentId();
    }

    private long memberId(String kakaoSubject) {
        return jdbcClient.sql("select member_id from housing.member where kakao_subject = :subject")
            .param("subject", kakaoSubject)
            .query(Long.class)
            .single();
    }

    /** 182 정답 U4-08 응답에서 judged만 이 테스트의 공고 버전·규칙 차수·엔진 버전으로 바꾼다 */
    private JudgmentDetailResponse readU4Response() throws IOException {
        JudgmentDetailResponse expected;
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/cases/U4-08.json")) {
            assertThat(input).isNotNull();
            expected = mapper.treeToValue(mapper.readTree(input).get("expected"), JudgmentDetailResponse.class);
        }
        Judged base = expected.judged();
        Judged judged = new Judged(VERSION, 0, base.schemaVersion(), "0.1.0", base.judgeDate(), base.profileVersion(),
            false, base.baseDates());
        return new JudgmentDetailResponse(expected.status(), judged, expected.notice(), expected.tracks(),
            expected.fieldsToAsk(), expected.applies(), null);
    }
}
