package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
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

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.RequestFailureReason;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.History;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeContext;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BatchItem;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.NoticeResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.NoticeStatus;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.TrackSummary;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackQueryRepository;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.JudgmentVersion;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Judgment;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Outcome;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Status;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.TrackIdentity;
import com.oinkoink.support.TestClocks;

import tools.jackson.databind.json.JsonMapper;

/**
 * 공고 목록용 다건 판정(-280, 공고 모듈의 NoticeJudgmentPort 구현)이 판정 API 결과 유형과 프로필 없음·판정 미지원을 공고별 판정 상태로 나누는지 본다.
 * 판정 API·DB 조회·회원 프로필은 Mockito로 바꾼다(기록 없음). 회원 1은 온보딩을 마친 민수, 회원 2는 온보딩 전이다.
 * 공고 1건의 판정(A1·A2)은 {@link NoticeAssessmentServiceTest}, 기록 저장·재사용은 {@link NoticeJudgmentRecordTest}에서 본다.
 */
class NoticeJudgmentServiceTest {

    private static final long MINSU = 1L;
    private static final long BEFORE_ONBOARDING = 2L;
    /** 회원 저장 프로필에서 만든 민수의 사람 스냅샷(카탈로그 키). 자녀 1명 */
    private static final ProfileSnapshot MINSU_PROFILE = minsuProfile(7, 2800000L);
    private static final Clock CLOCK = TestClocks.fixedAt(Instant.parse("2026-10-30T03:00:00Z"));

    private final JsonMapper mapper = JudgmentJsonMapper.create();
    private JudgmentClient judgmentClient;
    private NoticeTrackQueryRepository noticeTrackQuery;
    private MemberProfileQueryService memberProfiles;
    private MyTrackQueryRepository myTrackQuery;
    private MemberProfileSnapshotService profileReader;
    private NoticeJudgmentService service;

    @BeforeEach
    void setUp() {
        judgmentClient = mock(JudgmentClient.class);
        noticeTrackQuery = mock(NoticeTrackQueryRepository.class);
        memberProfiles = mock(MemberProfileQueryService.class);
        myTrackQuery = mock(MyTrackQueryRepository.class);
        profileReader = mock(MemberProfileSnapshotService.class);
        when(memberProfiles.findInputVersion(MINSU)).thenReturn(Optional.of(7L));
        when(memberProfiles.findInputVersion(BEFORE_ONBOARDING)).thenReturn(Optional.of(1L));
        when(profileReader.findSnapshot(MINSU)).thenReturn(Optional.of(MINSU_PROFILE));
        service = new NoticeJudgmentService(profileReader, new JudgmentRequestFactory(CLOCK), judgmentClient,
            noticeTrackQuery, memberProfiles, myTrackQuery, mock(NoticeAnswerDao.class));
    }

    @Test
    void judgmentsEmptyOnlyFailedNotices() throws IOException {
        JudgmentDetailResponse expected = readU4Expected();
        BatchItem judged = new BatchItem("NV-A-1", NoticeStatus.JUDGED, expected.judged(),
            new NoticeResult("ELIGIBLE", 1, 2, "AT-A"), List.of(new TrackSummary("AT-A", "ELIGIBLE", null)));
        when(noticeTrackQuery.findJudgmentVersions(any())).thenReturn(List.of(
            noticeVersion("NV-A-1", true), noticeVersion("NV-B-1", true), noticeVersion("NV-C-1", false),
            noticeVersion("NV-D-1", true)));
        when(judgmentClient.judgeBatch(any())).thenReturn(List.of(
            new JudgmentResult.Success<>(judged),
            new JudgmentResult.RequestFailure<>(RequestFailureReason.TIMEOUT),
            new JudgmentResult.NotReady<>()));

        List<Judgment> judgments = service.findJudgments(MINSU, List.of("NV-A-1", "NV-B-1", "NV-C-1", "NV-D-1"));

        assertThat(judgments).extracting(Judgment::status).containsExactly(
            Status.JUDGED, Status.FAILED, Status.NOT_SUPPORTED, Status.UPDATING);
        assertThat(judgments.get(0).outcome()).isEqualTo(new Outcome("ELIGIBLE", 1, 2, null));
        assertThat(judgments.get(0).tracks()).containsExactly(new TrackIdentity("AT-A", null));
        assertThat(judgments.get(1).outcome()).isNull();
        assertThat(judgments.get(1).tracks()).isNull();
        ArgumentCaptor<JudgmentBatchRequest> captor = ArgumentCaptor.forClass(JudgmentBatchRequest.class);
        verify(judgmentClient).judgeBatch(captor.capture());
        // 판정을 열지 않은 공고는 보내지 않는다
        assertThat(captor.getValue().items()).extracting(NoticeContext::noticeVersionId)
            .containsExactly("NV-A-1", "NV-B-1", "NV-D-1");
        assertThat(captor.getValue().items().getFirst().myApplyTrackId()).isNull();
        assertThat(captor.getValue().person().profileVersion()).isEqualTo(7);
    }

    /** 순위는 대표 경로의 가장 좋은 범위 단위가 RANK이고 값이 숫자일 때만 낸다. 경로 요약이 없으면 빈 목록이다. */
    @Test
    void judgedCarriesBestRankOfBestTrackAndEmptyTracksForMissingSummary() {
        BatchItem ranked = new BatchItem("NV-A-1", NoticeStatus.JUDGED, null,
            new NoticeResult("INELIGIBLE", 0, 2, "AT-B"), List.of(
                new TrackSummary("AT-A", "INELIGIBLE", new ScopeUnit("RANK", 1), "NO_MATCH"),
                new TrackSummary("AT-B", "INELIGIBLE", new ScopeUnit("RANK", 3), "MATCH")));
        BatchItem banded = new BatchItem("NV-B-1", NoticeStatus.JUDGED, null,
            new NoticeResult("ELIGIBLE", 1, 1, "AT-C"), List.of(
                new TrackSummary("AT-C", "ELIGIBLE", new ScopeUnit("BAND", "1구간"), null)));
        BatchItem withoutTracks = new BatchItem("NV-D-1", NoticeStatus.JUDGED, null,
            new NoticeResult("ELIGIBLE", 1, 1, "AT-D"), null);
        when(noticeTrackQuery.findJudgmentVersions(any())).thenReturn(List.of(
            noticeVersion("NV-A-1", true), noticeVersion("NV-B-1", true), noticeVersion("NV-D-1", true)));
        when(judgmentClient.judgeBatch(any())).thenReturn(List.of(new JudgmentResult.Success<>(ranked),
            new JudgmentResult.Success<>(banded), new JudgmentResult.Success<>(withoutTracks)));

        List<Judgment> judgments = service.findJudgments(MINSU, List.of("NV-A-1", "NV-B-1", "NV-D-1"));

        assertThat(judgments.get(0).outcome()).isEqualTo(new Outcome("INELIGIBLE", 0, 2, 3));
        assertThat(judgments.get(0).tracks()).containsExactly(new TrackIdentity("AT-A", "NO_MATCH"),
            new TrackIdentity("AT-B", "MATCH"));
        assertThat(judgments.get(1).outcome()).isEqualTo(new Outcome("ELIGIBLE", 1, 1, null));
        assertThat(judgments.get(2).tracks()).isEmpty();
    }

    @Test
    void judgmentsWithoutProfileAreNotEvaluated() {
        when(noticeTrackQuery.findJudgmentVersions(any())).thenReturn(List.of(noticeVersion("NV-A-1", true)));

        List<Judgment> judgments = service.findJudgments(BEFORE_ONBOARDING, List.of("NV-A-1"));

        assertThat(judgments).extracting(Judgment::status).containsExactly(Status.NOT_EVALUATED);
        verify(judgmentClient, never()).judgeBatch(any());
    }

    @Test
    void judgmentsWithoutEnabledNoticesDoNotCallJudgmentApi() {
        when(noticeTrackQuery.findJudgmentVersions(any())).thenReturn(List.of(noticeVersion("NV-C-1", false)));

        List<Judgment> judgments = service.findJudgments(MINSU, List.of("NV-C-1"));

        assertThat(judgments).extracting(Judgment::status).containsExactly(Status.NOT_SUPPORTED);
        verify(judgmentClient, never()).judgeBatch(any());
    }

    @Test
    void judgmentsUseStoredProfileAndMyTrackOfEachNotice() {
        when(noticeTrackQuery.findJudgmentVersions(any())).thenReturn(List.of(noticeVersion("NV-A-1", true)));
        when(myTrackQuery.findMyTrackIds(MINSU, List.of(20L))).thenReturn(Map.of(20L, "AT-A"));
        when(judgmentClient.judgeBatch(any())).thenReturn(List.of(new JudgmentResult.NotReady<>()));

        service.findJudgments(MINSU, List.of("NV-A-1"));

        ArgumentCaptor<JudgmentBatchRequest> captor = ArgumentCaptor.forClass(JudgmentBatchRequest.class);
        verify(judgmentClient).judgeBatch(captor.capture());
        assertThat(captor.getValue().items().getFirst().myApplyTrackId()).isEqualTo("AT-A");
        assertThat(captor.getValue().person().facts()).containsEntry("applicant_monthly_income", 2800000L);
        verify(profileReader).findSnapshot(MINSU);
    }

    @Test
    void judgmentsAreJudgedWithLatestProfileOnEveryView() {
        // 목록은 기록을 재사용하지 않으므로 내 정보를 바꾼 뒤 다시 보면 바뀐 프로필로 판정한다(6.1, -574)
        when(noticeTrackQuery.findJudgmentVersions(any())).thenReturn(List.of(noticeVersion("NV-A-1", true)));
        when(judgmentClient.judgeBatch(any())).thenReturn(List.of(new JudgmentResult.NotReady<>()));
        service.findJudgments(MINSU, List.of("NV-A-1"));

        when(profileReader.findSnapshot(MINSU)).thenReturn(Optional.of(minsuProfile(8, 3100000L)));
        service.findJudgments(MINSU, List.of("NV-A-1"));

        ArgumentCaptor<JudgmentBatchRequest> captor = ArgumentCaptor.forClass(JudgmentBatchRequest.class);
        verify(judgmentClient, times(2)).judgeBatch(captor.capture());
        assertThat(captor.getAllValues()).extracting(request -> request.person().profileVersion())
            .containsExactly(7, 8);
        assertThat(captor.getAllValues().get(1).person().facts())
            .containsEntry("applicant_monthly_income", 3100000L);
    }

    private static ProfileSnapshot minsuProfile(int profileVersion, long monthlyIncome) {
        return new ProfileSnapshot(
            profileVersion,
            Map.of("birth_date", LocalDate.of(1999, 5, 14), "applicant_monthly_income", monthlyIncome,
                "is_married_or_engaged", false),
            Set.of("subscription_payment_count"),
            Set.of("marriage_date"),
            List.of(new Member("31", "CHILD", Map.of("birth_date", LocalDate.of(2025, 3, 1)), List.of(), List.of())),
            new History("NOT_SET", List.of()),
            Map.of());
    }

    private static JudgmentVersion noticeVersion(String sourceId, boolean judgmentEnabled) {
        return new JudgmentVersion(10, 20, sourceId, 0, "1.5", judgmentEnabled, null);
    }

    /** 182 정답 U4-08(= -183 예시 01과 같은 판정)의 기대 응답 */
    private JudgmentDetailResponse readU4Expected() throws IOException {
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/cases/U4-08.json")) {
            assertThat(input).isNotNull();
            return mapper.treeToValue(mapper.readTree(input).get("expected"), JudgmentDetailResponse.class);
        }
    }

}
