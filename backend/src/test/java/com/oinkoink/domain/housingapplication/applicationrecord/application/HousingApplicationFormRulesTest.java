package com.oinkoink.domain.housingapplication.applicationrecord.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.Field;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.InputMode;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.SuggestedBasis;
import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Freshness;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.assessment.application.dto.response.TrackResult;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackService;
import com.oinkoink.domain.notice.detail.application.NoticeDetailService;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RankRule;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.ScheduleItem;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeTrack;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeBasicsResponse;

/**
 * 샘플에 없는 B9(-241) 분기: 판정 추천(MATCH 하나·여럿·기록 없음·판정 전), 지금 버전에 없는 내 신청 구분, 분석 전 공고,
 * 당첨 먼저 공고의 STANDARD_NO_DOC_TARGET, 신청 구분마다 선택지가 하나인 선정순위.
 */
class HousingApplicationFormRulesTest {

    private static final long MEMBER_ID = 7L;
    private static final String NOTICE = "N-1";
    private static final long VERSION_ID = 10L;
    private static final NoticeTrack YOUTH = new NoticeTrack("AT-youth", "YOUTH", "GENERAL", "HOUSE", null);
    private static final NoticeTrack NEWLYWED = new NoticeTrack("AT-newlywed", "NEWLYWED", "GENERAL", "HOUSE", null);
    private static final Field SELECT = new Field(InputMode.SELECT, null, null);
    private static final Field HIDDEN = new Field(InputMode.HIDDEN, null, null);

    private final NoticeQueryRepository noticeQuery = mock(NoticeQueryRepository.class);
    private final NoticeTrackQueryRepository trackQuery = mock(NoticeTrackQueryRepository.class);
    private final NoticeDetailService detailService = mock(NoticeDetailService.class);
    private final MyTrackService myTrackService = mock(MyTrackService.class);
    private final NoticeAssessmentService assessmentService = mock(NoticeAssessmentService.class);
    private final HousingApplicationFormService service = new HousingApplicationFormService(noticeQuery, trackQuery,
        detailService, myTrackService, assessmentService);

    @BeforeEach
    void setUpNotice() {
        when(detailService.getNoticeBasics(NOTICE))
            .thenReturn(new NoticeBasicsResponse(NOTICE, "공고", "LH", null, LocalDate.of(2026, 11, 1)));
        when(myTrackService.findMyTrackId(MEMBER_ID, NOTICE)).thenReturn(Optional.empty());
        when(trackQuery.findTracks(VERSION_ID, 0)).thenReturn(List.of(YOUTH, NEWLYWED));
        when(noticeQuery.findRankRules(VERSION_ID, 0)).thenReturn(List.of());
        when(noticeQuery.findSchedule(VERSION_ID, 0)).thenReturn(List.of());
    }

    @Test
    void oneMatchedApplicantTypeIsSuggestedFromAssessment() {
        givenVersion("COMPLEX", 0);
        givenAssessment(JudgmentStatus.JUDGED, Freshness.CURRENT, track(YOUTH, "MATCH"), track(NEWLYWED, "NO_MATCH"));

        HousingApplicationFormResponse form = service.getHousingApplicationForm(MEMBER_ID, NOTICE);

        assertThat(form.fields().applicantType())
            .isEqualTo(new Field(InputMode.PREFILLED, "YOUTH", SuggestedBasis.ASSESSMENT));
        // 공급구분은 일반공급 하나라 묻지 않는다. 판정으로는 추천하지 않는다
        assertThat(form.fields().supplyClass()).isEqualTo(HIDDEN);
    }

    @Test
    void severalMatchesOrNoCurrentAssessmentLeaveApplicantTypeToMember() {
        givenVersion("COMPLEX", 0);

        givenAssessment(JudgmentStatus.JUDGED, Freshness.CURRENT, track(YOUTH, "MATCH"), track(NEWLYWED, "MATCH"));
        assertThat(service.getHousingApplicationForm(MEMBER_ID, NOTICE).fields().applicantType()).isEqualTo(SELECT);

        givenAssessment(JudgmentStatus.NOT_EVALUATED, Freshness.CURRENT);
        assertThat(service.getHousingApplicationForm(MEMBER_ID, NOTICE).fields().applicantType()).isEqualTo(SELECT);

        when(assessmentService.getAssessment(MEMBER_ID, NOTICE)).thenThrow(new AssessmentNotFoundException(NOTICE));
        assertThat(service.getHousingApplicationForm(MEMBER_ID, NOTICE).fields().applicantType()).isEqualTo(SELECT);
    }

    @Test
    void myTrackMissingFromCurrentVersionFallsBackToAssessment() {
        givenVersion("COMPLEX", 0);
        when(myTrackService.findMyTrackId(MEMBER_ID, NOTICE)).thenReturn(Optional.of("AT-removed-by-correction"));
        givenAssessment(JudgmentStatus.JUDGED, Freshness.CURRENT, track(NEWLYWED, "MATCH"));

        HousingApplicationFormResponse form = service.getHousingApplicationForm(MEMBER_ID, NOTICE);

        assertThat(form.fields().applicantType())
            .isEqualTo(new Field(InputMode.PREFILLED, "NEWLYWED", SuggestedBasis.ASSESSMENT));
    }

    @Test
    void noticeWithoutPublishedAnalysisHidesEveryField() {
        givenVersion("UNIT", null);
        givenAssessment(JudgmentStatus.NOT_EVALUATED, Freshness.CURRENT);

        HousingApplicationFormResponse form = service.getHousingApplicationForm(MEMBER_ID, NOTICE);

        assertThat(form.statusFlow()).isEqualTo("STANDARD");
        assertThat(form.tracks()).isEmpty();
        assertThat(form.priorityCategoryOptions()).isEmpty();
        assertThat(form.fields().applicantType()).isEqualTo(HIDDEN);
        assertThat(form.fields().supplyClass()).isEqualTo(HIDDEN);
        assertThat(form.fields().priorityCategory()).isEqualTo(HIDDEN);
        verify(trackQuery, never()).findTracks(anyLong(), anyInt());
    }

    @Test
    void winnerFirstScheduleIsStandardWithoutDocTargetAndUnmappedFrameIsNull() {
        givenAssessment(JudgmentStatus.NOT_EVALUATED, Freshness.CURRENT);
        when(noticeQuery.findSchedule(VERSION_ID, 0)).thenReturn(List.of(
            schedule("APPLY", LocalDate.of(2026, 11, 3)),
            schedule("WINNER_ANNOUNCE", LocalDate.of(2026, 11, 20)),
            schedule("DOC_SUBMIT", LocalDate.of(2026, 11, 25))));

        givenVersion("UNIT", 0);
        assertThat(service.getHousingApplicationForm(MEMBER_ID, NOTICE).statusFlow())
            .isEqualTo("STANDARD_NO_DOC_TARGET");

        givenVersion(null, 0);
        assertThat(service.getHousingApplicationForm(MEMBER_ID, NOTICE).statusFlow()).isNull();
    }

    @Test
    void priorityCategoryIsHiddenWhenEachTrackHasOneOptionAndCommonRulesAreDropped() {
        givenVersion("COMPLEX", 0);
        givenAssessment(JudgmentStatus.NOT_EVALUATED, Freshness.CURRENT);
        when(noticeQuery.findRankRules(VERSION_ID, 0)).thenReturn(List.of(
            new RankRule("AT-youth", 1, "R-1", "RESIDENCE", "청년 1순위", null, List.of(), false),
            new RankRule("AT-newlywed", 1, "R-2", "RESIDENCE", "신혼부부 1순위", null, List.of(), false),
            new RankRule(null, 2, "R-3", "INCOME", "공고 공통 규칙", null, List.of(), false)));

        HousingApplicationFormResponse form = service.getHousingApplicationForm(MEMBER_ID, NOTICE);

        assertThat(form.priorityCategoryOptions())
            .extracting(HousingApplicationFormResponse.PriorityCategoryOption::optionId)
            .containsExactly("AT-youth:R-1", "AT-newlywed:R-2");
        assertThat(form.fields().priorityCategory()).isEqualTo(HIDDEN);
    }

    @Test
    void sameRankOptionsCarryTheResidenceRegionOfTheRule() {
        givenVersion("COMPLEX", 0);
        givenAssessment(JudgmentStatus.NOT_EVALUATED, Freshness.CURRENT);
        when(noticeQuery.findRankRules(VERSION_ID, 0)).thenReturn(List.of(
            new RankRule("AT-youth", 2, "R-1", "RESIDENCE", "선정방법 2순위", null, List.of("대전광역시 유성구"), false),
            new RankRule("AT-youth", 2, "R-2", "OTHER_NEARBY", "선정방법 2순위",
                null, List.of("충청남도 천안시", "충청남도 아산시", "충청남도 계룡시"), false),
            new RankRule("AT-youth", 3, "R-3", "OTHER_REMAINDER", "선정방법 3순위", null, List.of(), true),
            new RankRule("AT-newlywed", 1, "R-4", "INCOME", "신혼부부 1순위", null, List.of(), false)));

        HousingApplicationFormResponse form = service.getHousingApplicationForm(MEMBER_ID, NOTICE);

        assertThat(form.priorityCategoryOptions())
            .extracting(HousingApplicationFormResponse.PriorityCategoryOption::regionLabel)
            .containsExactly("대전광역시 유성구 거주", "천안시·아산시 외 1곳 거주", "그 밖의 지역 거주", null);
    }

    @Test
    void sameRankOptionsCarryTheShortenedSubjectOfTheRule() {
        // 광주오치1: 원문 표기가 번호뿐이고 대상 이름에 괄호 설명이 붙는다. 순위만 말하는 대상 이름은 쓰지 않는다
        givenVersion("COMPLEX", 0);
        givenAssessment(JudgmentStatus.NOT_EVALUATED, Freshness.CURRENT);
        when(noticeQuery.findRankRules(VERSION_ID, 0)).thenReturn(List.of(
            new RankRule("AT-youth", 1, "R-1", "OTHER_NATIONAL_MERIT", "일반공급 1순위 나.",
                "국가유공자 등 또는 그 유족(소득·자산 충족)", List.of(), false),
            new RankRule("AT-youth", 1, "R-2", "DISABLED", "일반공급 1순위 바.", "장애인(소득·자산 충족)", List.of(), false),
            new RankRule("AT-youth", 1, "R-3", "INCOME", "일반공급 1순위 차.", "2순위 신청자", List.of(), false)));

        HousingApplicationFormResponse form = service.getHousingApplicationForm(MEMBER_ID, NOTICE);

        assertThat(form.priorityCategoryOptions())
            .extracting(HousingApplicationFormResponse.PriorityCategoryOption::subjectLabel)
            .containsExactly("국가유공자 등 또는 그 유족", "장애인", null);
    }

    private void givenVersion(@Nullable String supplyFrame, @Nullable Integer ruleRevision) {
        when(noticeQuery.findCurrentVersion(NOTICE)).thenReturn(Optional.of(new NoticeVersion(1L, NOTICE,
            "https://example.test", VERSION_ID, "NV-1", 1, LocalDate.of(2026, 11, 1), ruleRevision, "COMPLETE",
            "ACTIVE", "COMPLETE", supplyFrame)));
    }

    private void givenAssessment(JudgmentStatus state, Freshness freshness, AssessmentTrack... tracks) {
        when(assessmentService.getAssessment(MEMBER_ID, NOTICE))
            .thenReturn(new AssessmentResponse(state, freshness, null, null, null, List.of(tracks)));
    }

    private static AssessmentTrack track(NoticeTrack track, String idStatus) {
        return new AssessmentTrack(track.trackId(), track.applicantType(), track.supplyClass(), idStatus, "ELIGIBLE",
            new AssessmentTrack.TrackRank("RANKED", 1), null, 0, 0, false, null,
            new TrackResult("HOUSE", null, List.of(), null));
    }

    private static ScheduleItem schedule(String event, LocalDate date) {
        return new ScheduleItem("S-" + event, event, null, null, "FIXED", date, null, null, null, event);
    }
}
