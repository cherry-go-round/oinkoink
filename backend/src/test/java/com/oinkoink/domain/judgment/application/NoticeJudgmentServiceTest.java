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
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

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
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.infrastructure.client.RequestFailureReason;
import com.oinkoink.domain.judgment.infrastructure.client.dto.BatchItem;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeContext;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeResult;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeStatus;
import com.oinkoink.domain.judgment.infrastructure.client.dto.TrackSummary;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentMember;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentNoticeVersion;
import com.oinkoink.domain.judgment.infrastructure.persistence.ReuseKeyCalculator;
import com.oinkoink.domain.judgment.infrastructure.profile.DevProfileStore;

import tools.jackson.databind.json.JsonMapper;

/**
 * 판정 API 결과 유형 5종과 프로필·회원 없음·판정 미지원이 화면 판정 상태로 나뉘는지 본다(-176, -236, -249).
 * 판정 API·DB 조회는 Mockito로 바꾸고(기록 없음), 프로필은 개발용 민수 파일(dev/profiles/minsu.json)을 읽는다.
 * 기록 저장·재사용은 DB를 쓰는 {@link NoticeJudgmentRecordTest}에서 본다.
 */
class NoticeJudgmentServiceTest {

    @Test
    void batchResolvesTokenMemberToStoredSubject() {
        when(targetReader.findMemberById(1L)).thenReturn(Optional.of(
            new JudgmentTargetReader.TokenMember(new JudgmentMember(1, 7), "minsu")));
        when(targetReader.findNoticeVersions(List.of(NOTICE))).thenReturn(List.of(
            new JudgmentNoticeVersion(10, 20, NOTICE, 0, "1.5", false, null)));
        assertThat(service.findNoticeJudgmentSummaries(1L, List.of(NOTICE))).singleElement()
            .extracting(NoticeJudgmentSummary::judgmentStatus).isEqualTo(JudgmentStatus.NOT_SUPPORTED);
        verify(targetReader).findMemberById(1L);
        verify(targetReader).findMember("minsu");
    }

    private static final String NOTICE = "NV-M08-1";
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-10-30T03:00:00Z"), ZoneId.of("Asia/Seoul"));

    private final JsonMapper mapper = JudgmentJsonMapper.create();
    private JudgmentClient judgmentClient;
    private JudgmentTargetReader targetReader;
    private NoticeJudgmentService service;

    @BeforeEach
    void setUp() {
        judgmentClient = mock(JudgmentClient.class);
        targetReader = mock(JudgmentTargetReader.class);
        AssessmentRecordRepository recordRepository = mock(AssessmentRecordRepository.class);
        when(targetReader.findMember("minsu")).thenReturn(Optional.of(new JudgmentMember(1, 7)));
        when(targetReader.findNoticeVersion(anyString())).thenAnswer(invocation -> Optional.of(
            new JudgmentNoticeVersion(10, 20, invocation.getArgument(0), 0, "1.5", true, null)));
        when(recordRepository.findFirstByReuseKeyOrderByAssessedAtDescAssessmentRecordIdDesc(anyString()))
            .thenReturn(Optional.empty());
        when(recordRepository.findFirstByMemberIdAndNoticeIdOrderByAssessedAtDescAssessmentRecordIdDesc(anyLong(),
            anyLong())).thenReturn(Optional.empty());
        service = new NoticeJudgmentService(new DevProfileStore(), new JudgmentRequestFactory(CLOCK), judgmentClient,
            targetReader, recordRepository, new AssessmentRecordMapper(), new ReuseKeyCalculator(), CLOCK, "0.1.0");
    }

    @Test
    void judgedResponseCarriesNoticeAndTrackResults() throws IOException {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.Success<>(readU4Expected()));

        NoticeJudgmentResponse response = service.getNoticeJudgment("minsu", NOTICE);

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
    void requestUsesProfileAndThisNoticeAnswers() {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());

        service.getNoticeJudgment("minsu", NOTICE);

        ArgumentCaptor<JudgmentDetailRequest> captor = ArgumentCaptor.forClass(JudgmentDetailRequest.class);
        verify(judgmentClient).judgeDetail(captor.capture());
        JudgmentDetailRequest request = captor.getValue();
        assertThat(request.noticeVersionId()).isEqualTo(NOTICE);
        assertThat(request.judgeDate()).isEqualTo(LocalDate.of(2026, 10, 30));
        assertThat(request.myApplyTrackId()).isEqualTo("AT-M08-youth-general");
        assertThat(request.selfCheckAnswers()).isEqualTo(Map.of("R-M08-04", "YES"));
        assertThat(request.person().profileVersion()).isEqualTo(7);
        assertThat(request.person().facts()).containsEntry("monthly_income", 2800000);
        assertThat(request.person().members()).hasSize(2);
        assertThat(request.requestId()).isNotBlank();
    }

    @Test
    void noticeWithoutAnswersSendsEmptySelections() {
        when(judgmentClient.judgeDetail(any())).thenReturn(new JudgmentResult.NotReady<>());

        service.getNoticeJudgment("minsu", "NV-SH428-1");

        ArgumentCaptor<JudgmentDetailRequest> captor = ArgumentCaptor.forClass(JudgmentDetailRequest.class);
        verify(judgmentClient).judgeDetail(captor.capture());
        JudgmentDetailRequest request = captor.getValue();
        assertThat(request.myApplyTrackId()).isNull();
        assertThat(request.selected()).isEmpty();
        assertThat(request.selfCheckAnswers()).isEmpty();
        assertThat(request.submittedDocStages()).isEmpty();
        assertThat(request.pointsSelected()).isEmpty();
    }

    @Test
    void userWithoutProfileIsNotEvaluatedWithoutCallingJudgmentApi() {
        NoticeJudgmentResponse response = service.getNoticeJudgment("nobody", NOTICE);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.NOT_EVALUATED);
        assertNoResult(response);
        verify(judgmentClient, never()).judgeDetail(any());
    }

    @Test
    void userWithoutMemberIsNotEvaluatedWithoutCallingJudgmentApi() {
        when(targetReader.findMember("minsu")).thenReturn(Optional.empty());

        NoticeJudgmentResponse response = service.getNoticeJudgment("minsu", NOTICE);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.NOT_EVALUATED);
        verify(judgmentClient, never()).judgeDetail(any());
    }

    @Test
    void closedProductIsNotSupportedWithoutCallingJudgmentApi() {
        when(targetReader.findNoticeVersion(NOTICE)).thenReturn(Optional.of(
            new JudgmentNoticeVersion(10, 20, NOTICE, 0, "1.5", false, null)));

        NoticeJudgmentResponse response = service.getNoticeJudgment("minsu", NOTICE);

        assertThat(response.judgmentStatus()).isEqualTo(JudgmentStatus.NOT_SUPPORTED);
        assertNoResult(response);
        verify(judgmentClient, never()).judgeDetail(any());
    }

    @Test
    void unknownNoticeVersionThrowsNotFound() {
        when(targetReader.findNoticeVersion(NOTICE)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getNoticeJudgment("minsu", NOTICE))
            .isInstanceOf(NoticeVersionNotFoundException.class);
        verify(judgmentClient, never()).judgeDetail(any());
    }

    @ParameterizedTest
    @MethodSource("resultsWithoutJudgment")
    void nonJudgedResultsCarryNoResult(JudgmentResult<JudgmentDetailResponse> result, JudgmentStatus status,
        JudgmentFailureReason reason) {
        when(judgmentClient.judgeDetail(any())).thenReturn(result);

        NoticeJudgmentResponse response = service.getNoticeJudgment("minsu", NOTICE);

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

        List<NoticeJudgmentSummary> summaries = service.findNoticeJudgmentSummaries("minsu",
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

        List<NoticeJudgmentSummary> summaries = service.findNoticeJudgmentSummaries("nobody", List.of("NV-A-1"));

        assertThat(summaries).extracting(NoticeJudgmentSummary::judgmentStatus)
            .containsExactly(JudgmentStatus.NOT_EVALUATED);
        verify(judgmentClient, never()).judgeBatch(any());
    }

    @Test
    void summariesWithoutEnabledNoticesDoNotCallJudgmentApi() {
        when(targetReader.findNoticeVersions(any())).thenReturn(List.of(noticeVersion("NV-C-1", false)));

        List<NoticeJudgmentSummary> summaries = service.findNoticeJudgmentSummaries("minsu", List.of("NV-C-1"));

        assertThat(summaries).extracting(NoticeJudgmentSummary::judgmentStatus)
            .containsExactly(JudgmentStatus.NOT_SUPPORTED);
        verify(judgmentClient, never()).judgeBatch(any());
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
