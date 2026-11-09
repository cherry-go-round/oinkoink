package com.oinkoink.domain.judgment.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;

import org.assertj.core.groups.Tuple;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.ArgumentCaptor;

import com.oinkoink.domain.judgment.application.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentSummary;
import com.oinkoink.domain.judgment.application.dto.response.TrackJudgment;
import com.oinkoink.domain.judgment.application.exception.NoticeVersionNotFoundException;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.infrastructure.client.RequestFailureReason;
import com.oinkoink.domain.judgment.infrastructure.client.dto.BatchItem;
import com.oinkoink.domain.judgment.infrastructure.client.dto.History;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Member;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeAnswers;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeContext;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeResult;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeStatus;
import com.oinkoink.domain.judgment.infrastructure.client.dto.TrackSummary;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentMember;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentNoticeVersion;
import com.oinkoink.domain.judgment.infrastructure.persistence.NoticeAnswerRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.ReuseKeyCalculator;
import com.oinkoink.support.TestClocks;

import tools.jackson.databind.json.JsonMapper;

/**
 * 판정 API 결과 유형 5종과 프로필·회원 없음·판정 미지원이 화면 판정 상태로 나뉘는지 본다(-176, -236, -249).
 * 판정 API·DB 조회·회원 프로필은 Mockito로 바꾼다(기록 없음). 회원 1은 온보딩을 마친 민수, 회원 2는 온보딩 전이다.
 * 기록 저장·재사용은 DB를 쓰는 {@link NoticeJudgmentRecordTest}에서 본다.
 */
class NoticeJudgmentServiceTest {

    private static final String NOTICE = "NV-M08-1";
    private static final long MINSU = 1L;
    private static final long BEFORE_ONBOARDING = 2L;
    /** 회원 저장 프로필에서 만든 민수의 사람 스냅샷(카탈로그 키). 자녀 1명 */
    private static final ProfileSnapshot MINSU_PROFILE = new ProfileSnapshot(
        7,
        Map.of("birth_date", LocalDate.of(1999, 5, 14), "applicant_monthly_income", 2800000L,
            "is_married_or_engaged", false),
        Set.of("subscription_payment_count"),
        Set.of("marriage_date"),
        List.of(new Member("31", "CHILD", Map.of("birth_date", LocalDate.of(2025, 3, 1)), List.of(), List.of())),
        new History("NOT_SET", List.of()));
    private static final Clock CLOCK = TestClocks.fixedAt(Instant.parse("2026-10-30T03:00:00Z"));

    private final JsonMapper mapper = JudgmentJsonMapper.create();
    private JudgmentClient judgmentClient;
    private JudgmentTargetReader targetReader;
    private MemberProfileSnapshotService profileReader;
    private NoticeJudgmentService service;

    @BeforeEach
    void setUp() {
        judgmentClient = mock(JudgmentClient.class);
        targetReader = mock(JudgmentTargetReader.class);
        profileReader = mock(MemberProfileSnapshotService.class);
        AssessmentRecordRepository recordRepository = mock(AssessmentRecordRepository.class);
        when(targetReader.findMemberById(MINSU)).thenReturn(Optional.of(new JudgmentMember(MINSU, 7)));
        when(targetReader.findMemberById(BEFORE_ONBOARDING))
            .thenReturn(Optional.of(new JudgmentMember(BEFORE_ONBOARDING, 1)));
        when(profileReader.findSnapshot(MINSU)).thenReturn(Optional.of(MINSU_PROFILE));
        when(targetReader.findMyTrackId(MINSU, 20)).thenReturn(Optional.of("AT-M08-youth-general"));
        when(targetReader.findNoticeVersion(anyString())).thenAnswer(invocation -> Optional.of(
            new JudgmentNoticeVersion(10, 20, invocation.getArgument(0), 0, "1.5", true, null)));
        when(recordRepository.findFirstByReuseKeyOrderByAssessedAtDescAssessmentRecordIdDesc(anyString()))
            .thenReturn(Optional.empty());
        when(recordRepository.findFirstByMemberIdAndNoticeIdOrderByAssessedAtDescAssessmentRecordIdDesc(anyLong(),
            anyLong())).thenReturn(Optional.empty());
        service = new NoticeJudgmentService(profileReader, new JudgmentRequestFactory(CLOCK), judgmentClient,
            targetReader, recordRepository, new AssessmentRecordMapper(), new ReuseKeyCalculator(),
            mock(NoticeAnswerRepository.class), CLOCK, "0.1.0");
    }

    @Test
    void judgedResponseCarriesNoticeAndTrackResults() throws IOException {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.Success<>(readU4Expected()));

        NoticeJudgmentResponse response = service.getNoticeJudgment(MINSU, NOTICE);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.JUDGED);
        assertThat(response.failureReason()).isNull();
        assertThat(response.notice().result()).isEqualTo("ELIGIBLE");
        assertThat(response.notice().eligibleCount()).isEqualTo(1);
        assertThat(response.notice().totalCount()).isEqualTo(1);
        assertThat(response.notice().bestApplyTrackId()).isEqualTo("AT-M08-youth-general");
        TrackJudgment track = response.tracks().getFirst();
        assertThat(track.applyTrackId()).isEqualTo("AT-M08-youth-general");
        assertThat(track.result()).isEqualTo("ELIGIBLE");
        assertThat(track.idStatus()).isEqualTo("MATCH");
        assertThat(track.rank().state()).isEqualTo("RANKED");
        assertThat(track.rank().value()).isEqualTo(3);
        assertThat(track.view().summary()).isEqualTo("지원 가능 (3순위)");
        assertThat(response.unitCountLabel()).isNull();
        assertThat(response.fieldsToAsk()).isNotNull();
    }

    @Test
    void requestUsesStoredProfileAndMyTrack() {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());

        service.getNoticeJudgment(MINSU, NOTICE);

        ArgumentCaptor<JudgmentDetailRequest> captor = ArgumentCaptor.forClass(JudgmentDetailRequest.class);
        verify(judgmentClient).judgeDetail(captor.capture());
        JudgmentDetailRequest request = captor.getValue();
        assertThat(request.noticeVersionId()).isEqualTo(NOTICE);
        assertThat(request.judgeDate()).isEqualTo(LocalDate.of(2026, 10, 30));
        // 내 신청 구분은 A6 저장 값이고, 나머지 공고별 값은 저장소가 없어 비어 있다(-402 D4)
        assertThat(request.myApplyTrackId()).isEqualTo("AT-M08-youth-general");
        assertThat(request.applicationStatus()).isNull();
        assertThat(request.noticeAnswers()).isEqualTo(NoticeAnswers.empty());
        assertThat(request.person().profileVersion()).isEqualTo(7);
        assertThat(request.person().facts()).containsEntry("applicant_monthly_income", 2800000L);
        assertThat(request.person().unknownFields()).containsExactly("subscription_payment_count");
        assertThat(request.person().notApplicableFields()).containsExactly("marriage_date");
        assertThat(request.person().members()).extracting(Member::memberId, Member::relation)
            .containsExactly(Tuple.tuple("31", "CHILD"));
        assertThat(request.requestId()).isNotBlank();
    }

    @Test
    void noticeWithoutAnswersSendsEmptySelections() {
        // 내 신청 구분을 지정하지 않은 다른 공고
        when(targetReader.findNoticeVersion("NV-SH428-1")).thenReturn(Optional.of(
            new JudgmentNoticeVersion(11, 21, "NV-SH428-1", 0, "1.5", true, null)));
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());

        service.getNoticeJudgment(MINSU, "NV-SH428-1");

        ArgumentCaptor<JudgmentDetailRequest> captor = ArgumentCaptor.forClass(JudgmentDetailRequest.class);
        verify(judgmentClient).judgeDetail(captor.capture());
        JudgmentDetailRequest request = captor.getValue();
        assertThat(request.myApplyTrackId()).isNull();
        assertThat(request.selected()).isEmpty();
        assertThat(request.noticeAnswers()).isEqualTo(NoticeAnswers.empty());
        assertThat(request.submittedDocStages()).isEmpty();
        assertThat(request.pointsSelected()).isEmpty();
    }

    @Test
    void memberBeforeOnboardingIsNotEvaluatedWithoutCallingJudgmentApi() {
        NoticeJudgmentResponse response = service.getNoticeJudgment(BEFORE_ONBOARDING, NOTICE);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.NOT_EVALUATED);
        assertNoResult(response);
        verify(judgmentClient, never()).judgeDetail(any());
    }

    @Test
    void userWithoutMemberIsNotEvaluatedWithoutCallingJudgmentApi() {
        when(targetReader.findMemberById(MINSU)).thenReturn(Optional.empty());

        NoticeJudgmentResponse response = service.getNoticeJudgment(MINSU, NOTICE);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.NOT_EVALUATED);
        verify(judgmentClient, never()).judgeDetail(any());
    }

    @Test
    void closedProductIsNotSupportedWithoutCallingJudgmentApi() {
        when(targetReader.findNoticeVersion(NOTICE)).thenReturn(Optional.of(
            new JudgmentNoticeVersion(10, 20, NOTICE, 0, "1.5", false, null)));

        NoticeJudgmentResponse response = service.getNoticeJudgment(MINSU, NOTICE);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.NOT_SUPPORTED);
        assertNoResult(response);
        verify(judgmentClient, never()).judgeDetail(any());
    }

    @Test
    void unknownNoticeVersionThrowsNotFound() {
        when(targetReader.findNoticeVersion(NOTICE)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getNoticeJudgment(MINSU, NOTICE))
            .isInstanceOf(NoticeVersionNotFoundException.class);
        verify(judgmentClient, never()).judgeDetail(any());
    }

    @ParameterizedTest
    @MethodSource("resultsWithoutJudgment")
    void nonJudgedResultsCarryNoResult(JudgmentResult<JudgmentDetailResponse> result, JudgmentStatus status,
        JudgmentFailureReason reason) {
        when(judgmentClient.judgeDetail(any())).thenReturn(result);

        NoticeJudgmentResponse response = service.getNoticeJudgment(MINSU, NOTICE);

        assertThat(response.judgmentStatus()).isEqualTo(status);
        assertThat(response.failureReason()).isEqualTo(reason);
        assertNoResult(response);
    }

    static Stream<Arguments> resultsWithoutJudgment() {
        return Stream.of(
            Arguments.of(new JudgmentResult.NotReady<>(), JudgmentStatus.UPDATING, null),
            Arguments.of(new JudgmentResult.NotSupported<>(), JudgmentStatus.NOT_SUPPORTED, null),
            Arguments.of(new JudgmentResult.JudgmentError<>(), JudgmentStatus.FAILED,
                JudgmentFailureReason.JUDGMENT_ERROR),
            Arguments.of(new JudgmentResult.RequestFailure<>(RequestFailureReason.CONNECTION), JudgmentStatus.FAILED,
                JudgmentFailureReason.CONNECTION),
            Arguments.of(new JudgmentResult.RequestFailure<>(RequestFailureReason.OVERLOADED), JudgmentStatus.FAILED,
                JudgmentFailureReason.OVERLOADED),
            Arguments.of(new JudgmentResult.RequestFailure<>(RequestFailureReason.TIMEOUT), JudgmentStatus.FAILED,
                JudgmentFailureReason.TIMEOUT),
            Arguments.of(new JudgmentResult.RequestFailure<>(RequestFailureReason.BAD_RESPONSE), JudgmentStatus.FAILED,
                JudgmentFailureReason.BAD_RESPONSE));
    }

    // 01 목록·Home용 다건 조회(-280 해야 할 일 4)

    @Test
    void summariesEmptyOnlyFailedNotices() throws IOException {
        JudgmentDetailResponse expected = readU4Expected();
        BatchItem judged = new BatchItem("NV-A-1", NoticeStatus.JUDGED, expected.judged(),
            new NoticeResult("ELIGIBLE", 1, 2, "AT-A"), List.of(new TrackSummary("AT-A", "ELIGIBLE", null)));
        when(targetReader.findNoticeVersions(any())).thenReturn(List.of(
            noticeVersion("NV-A-1", true), noticeVersion("NV-B-1", true), noticeVersion("NV-C-1", false),
            noticeVersion("NV-D-1", true)));
        when(judgmentClient.judgeBatch(any())).thenReturn(List.of(
            new JudgmentResult.Success<>(judged),
            new JudgmentResult.RequestFailure<>(RequestFailureReason.TIMEOUT),
            new JudgmentResult.NotReady<>()));

        List<NoticeJudgmentSummary> summaries = service.findNoticeJudgmentSummaries(MINSU,
            List.of("NV-A-1", "NV-B-1", "NV-C-1", "NV-D-1"));

        assertThat(summaries).extracting(NoticeJudgmentSummary::judgmentStatus).containsExactly(
            JudgmentStatus.JUDGED, JudgmentStatus.FAILED, JudgmentStatus.NOT_SUPPORTED, JudgmentStatus.UPDATING);
        assertThat(summaries.get(0).unitCountLabel()).isEqualTo("지원 가능 1 / 전체 2");
        assertThat(summaries.get(0).tracksSummary()).hasSize(1);
        assertThat(summaries.get(1).failureReason()).isEqualTo(JudgmentFailureReason.TIMEOUT);
        assertThat(summaries.get(1).notice()).isNull();
        ArgumentCaptor<JudgmentBatchRequest> captor = ArgumentCaptor.forClass(JudgmentBatchRequest.class);
        verify(judgmentClient).judgeBatch(captor.capture());
        // 판정을 열지 않은 공고는 보내지 않는다
        assertThat(captor.getValue().items()).extracting(NoticeContext::noticeVersionId)
            .containsExactly("NV-A-1", "NV-B-1", "NV-D-1");
        assertThat(captor.getValue().items().getFirst().myApplyTrackId()).isNull();
        assertThat(captor.getValue().person().profileVersion()).isEqualTo(7);
    }

    @Test
    void summariesWithoutProfileAreNotEvaluated() {
        when(targetReader.findNoticeVersions(any())).thenReturn(List.of(noticeVersion("NV-A-1", true)));

        List<NoticeJudgmentSummary> summaries = service.findNoticeJudgmentSummaries(BEFORE_ONBOARDING,
            List.of("NV-A-1"));

        assertThat(summaries).extracting(NoticeJudgmentSummary::judgmentStatus)
            .containsExactly(JudgmentStatus.NOT_EVALUATED);
        verify(judgmentClient, never()).judgeBatch(any());
    }

    @Test
    void summariesWithoutEnabledNoticesDoNotCallJudgmentApi() {
        when(targetReader.findNoticeVersions(any())).thenReturn(List.of(noticeVersion("NV-C-1", false)));

        List<NoticeJudgmentSummary> summaries = service.findNoticeJudgmentSummaries(MINSU, List.of("NV-C-1"));

        assertThat(summaries).extracting(NoticeJudgmentSummary::judgmentStatus)
            .containsExactly(JudgmentStatus.NOT_SUPPORTED);
        verify(judgmentClient, never()).judgeBatch(any());
    }

    @Test
    void summariesUseStoredProfileAndMyTrackOfEachNotice() {
        when(targetReader.findNoticeVersions(any())).thenReturn(List.of(noticeVersion("NV-A-1", true)));
        when(targetReader.findMyTrackIds(MINSU, List.of(20L))).thenReturn(Map.of(20L, "AT-A"));
        when(judgmentClient.judgeBatch(any())).thenReturn(List.of(new JudgmentResult.NotReady<>()));

        service.findNoticeJudgmentSummaries(MINSU, List.of("NV-A-1"));

        ArgumentCaptor<JudgmentBatchRequest> captor = ArgumentCaptor.forClass(JudgmentBatchRequest.class);
        verify(judgmentClient).judgeBatch(captor.capture());
        assertThat(captor.getValue().items().getFirst().myApplyTrackId()).isEqualTo("AT-A");
        assertThat(captor.getValue().person().facts()).containsEntry("applicant_monthly_income", 2800000L);
        verify(profileReader).findSnapshot(MINSU);
    }

    private static JudgmentNoticeVersion noticeVersion(String sourceId, boolean judgmentEnabled) {
        return new JudgmentNoticeVersion(10, 20, sourceId, 0, "1.5", judgmentEnabled, null);
    }

    /** 실패·미지원·분석 중에는 결과 칸이 없어 "지원 불가"가 나올 수 없다 */
    private static void assertNoResult(NoticeJudgmentResponse response) {
        assertThat(response.noticeVersionId()).isEqualTo(NOTICE);
        assertThat(response.previousResult()).isFalse();
        assertThat(response.judgedAt()).isNull();
        assertThat(response.notice()).isNull();
        assertThat(response.tracks()).isNull();
        assertThat(response.fieldsToAsk()).isNull();
    }

    /** 182 정답 U4-08(= -183 예시 01과 같은 판정)의 기대 응답 */
    private JudgmentDetailResponse readU4Expected() throws IOException {
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/cases/U4-08.json")) {
            assertThat(input).isNotNull();
            return mapper.treeToValue(mapper.readTree(input).get("expected"), JudgmentDetailResponse.class);
        }
    }

}
