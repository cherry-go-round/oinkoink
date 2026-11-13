package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.BlockingCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Comparison;
import com.oinkoink.domain.judgment.assessment.application.dto.response.DefaultTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.LinkAction;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BaseDate;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.Judged;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.NoticeStatus;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.DisplayPart;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Threshold;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.ThresholdRef;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Identification;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Rank;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.UnitResult;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeTrack;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.TrackAllocation;

/**
 * 명세 A1·A2 tracks[]·defaultTrack 조립과 공통 비교 모델 변환(-355).
 */
class AssessmentAssemblerTest {

    private static final LocalDate NOTICE_DATE = LocalDate.of(2026, 8, 28);
    private static final List<BaseDate> BASE_DATES = List.of(new BaseDate("NOTICE_DATE", NOTICE_DATE),
        new BaseDate("FIXED", LocalDate.of(2026, 9, 1)));

    @Test
    void noMatchTrackCarriesBlockingConditionFromTypeCondition() {
        Display display = new Display("대학생 신청 일반공급", "대학생 신청 일반공급", "SELF", "study_work_status", null,
            "EMPLOYED", new Threshold("in", List.of("UNIVERSITY", "JOB_SEEKER"), null, null), NOTICE_DATE,
            List.of(), List.of());
        Track track = track("AT-student", "INELIGIBLE", identification("NO_MATCH", display), List.of());

        AssessmentTrack result = createOne(track, noticeTrack("AT-student", "STUDENT", null));

        assertThat(result.idStatus()).isEqualTo("NO_MATCH");
        assertThat(result.trackResult().blockingConditions()).containsExactly(new BlockingCondition(
            "TYPE:AT-student", "STUDENT", "대학생 신청 일반공급", "대학생 신청 일반공급", "SELF",
            new Comparison("study_work_status", null,
                new Comparison.Threshold("in", List.of("UNIVERSITY", "JOB_SEEKER"), null, null), "EMPLOYED",
                new Comparison.BaseDate("NOTICE_DATE", NOTICE_DATE))));
        assertThat(result.trackResult().linkAction()).isNull();
    }

    @Test
    void applicantTypeOutsideItemCodesIsOther() {
        Display display = new Display("청년", "청년", "SELF", "birth_date", null, "1980-01-01",
            new Threshold("between", List.of("1986-08-29", "2007-08-28"), null, null), NOTICE_DATE, List.of(),
            List.of());
        Track track = track("AT-youth", "INELIGIBLE", identification("NO_MATCH", display), List.of());

        AssessmentTrack result = createOne(track, noticeTrack("AT-youth", "YOUTH", null));

        assertThat(result.trackResult().blockingConditions().getFirst().itemCode()).isEqualTo("OTHER_YOUTH");
    }

    @Test
    void matchTrackHasNoBlockingConditionAndNeedUserInfoAsksInput() {
        AssessmentTrack match = createOne(track("AT-1", "ELIGIBLE", identification("MATCH", null), List.of()),
            noticeTrack("AT-1", "YOUTH", null));
        AssessmentTrack needInfo = createOne(
            track("AT-1", "NEEDS_INPUT", identification("NEED_USER_INFO", null), List.of()),
            noticeTrack("AT-1", "YOUTH", null));

        assertThat(match.trackResult().blockingConditions()).isEmpty();
        assertThat(match.trackResult().linkAction()).isNull();
        assertThat(needInfo.trackResult().linkAction()).isEqualTo(new LinkAction("INPUT", List.of()));
    }

    @Test
    void unitCountsComeFromRecruitUnitResults() {
        Track withUnits = track("AT-1", "ELIGIBLE", identification("MATCH", null),
            List.of(new UnitResult("RU-1", "ELIGIBLE"), new UnitResult("RU-2", "INELIGIBLE")));
        Track withoutUnitsEligible = track("AT-2", "ELIGIBLE", identification("MATCH", null), List.of());
        Track withoutUnitsIneligible = track("AT-3", "INELIGIBLE", identification("MATCH", null), List.of());

        List<AssessmentTrack> tracks = AssessmentAssembler.createTracks(response(withUnits, withoutUnitsEligible,
            withoutUnitsIneligible), List.of(), 7L, null);

        assertThat(tracks).extracting(AssessmentTrack::eligibleUnitCount, AssessmentTrack::totalUnitCount)
            .containsExactly(
                org.assertj.core.groups.Tuple.tuple(1, 2),
                org.assertj.core.groups.Tuple.tuple(1, 1),
                org.assertj.core.groups.Tuple.tuple(0, 1));
    }

    @Test
    void trackFieldsComeFromNoticeTrackAndRecord() {
        Track track = track("AT-1", "ELIGIBLE", identification("MATCH", null), List.of());

        AssessmentTrack result = AssessmentAssembler.createTracks(response(track),
            List.of(noticeTrack("AT-1", "YOUTH", new TrackAllocation("HOUSE", 2, 23))), 1024L, "AT-1").getFirst();
        AssessmentTrack withoutRecord = AssessmentAssembler.createTracks(response(track), List.of(), null, null)
            .getFirst();

        assertThat(result.assessmentId()).isEqualTo("1024:AT-1");
        assertThat(result.isMyTrack()).isTrue();
        assertThat(result.allocation()).isEqualTo(new AssessmentTrack.TrackAllocation("HOUSE", 2, 23));
        assertThat(result.rank()).isEqualTo(new AssessmentTrack.TrackRank("RANKED", 3));
        assertThat(withoutRecord.assessmentId()).isNull();
        assertThat(withoutRecord.applicantType()).isEqualTo("OTHER");
        assertThat(withoutRecord.trackResult().applyUnit()).isEqualTo("NONE");
    }

    @Test
    void defaultTrackPrefersMyTrackThenFirstEligibleThenFirst() {
        Track ineligible = track("AT-1", "INELIGIBLE", identification("MATCH", null), List.of());
        Track eligible = track("AT-2", "ELIGIBLE", identification("MATCH", null), List.of());

        assertThat(AssessmentAssembler.chooseDefaultTrack(
            AssessmentAssembler.createTracks(response(ineligible, eligible), List.of(), 1L, "AT-1")))
            .isEqualTo(new DefaultTrack("AT-1", DefaultTrack.Source.MY_TRACK));
        assertThat(AssessmentAssembler.chooseDefaultTrack(
            AssessmentAssembler.createTracks(response(ineligible, eligible), List.of(), 1L, null)))
            .isEqualTo(new DefaultTrack("AT-2", DefaultTrack.Source.FIRST_MATCH));
        assertThat(AssessmentAssembler.chooseDefaultTrack(
            AssessmentAssembler.createTracks(response(ineligible), List.of(), 1L, null)))
            .isEqualTo(new DefaultTrack("AT-1", DefaultTrack.Source.ALL));
        assertThat(AssessmentAssembler.chooseDefaultTrack(List.of())).isNull();
    }

    @Test
    void comparisonCarriesLookupRefWithCamelCaseAxesAndBaseDateKind() {
        ThresholdRef ref = new ThresholdRef("LT-M08-income100", Map.of("household_size", 3), "소득기준 100%");
        Display display = new Display("신청자", "월평균소득 100% 이하", "HOUSEHOLD", "monthly_income", "sum", 2800000,
            new Threshold("<=", 3482964, "KRW/month", ref), LocalDate.of(2026, 9, 1), List.of(), List.of());

        Comparison comparison = ComparisonMapper.toComparison(display, BASE_DATES);

        assertThat(comparison).isEqualTo(new Comparison("monthly_income", "sum",
            new Comparison.Threshold("<=", 3482964, "KRW/month",
                new Comparison.Ref("LT-M08-income100", Map.of("householdSize", 3), "소득기준 100%")),
            2800000, new Comparison.BaseDate("FIXED", LocalDate.of(2026, 9, 1))));
    }

    @Test
    void comparisonIsEmptyForPartsAndBaseDateFallsBackToNoticeDate() {
        DisplayPart part = new DisplayPart("total_asset", "sum", 300000000,
            new Threshold("<=", 345000000, "KRW", null), "MET");
        Display parts = new Display("신청자", "소득·자산", "HOUSEHOLD", null, null, null, null,
            LocalDate.of(2026, 1, 1), List.of(), List.of(part));

        assertThat(ComparisonMapper.toComparison(parts, BASE_DATES)).isNull();
        assertThat(ComparisonMapper.toParts(parts)).containsExactly(new Comparison.Part("total_asset", "sum",
            new Comparison.Threshold("<=", 345000000, "KRW", null), 300000000, "MET"));
        Display single = new Display("신청자", "무주택", "SELF", "owns_house_self", null, false,
            new Threshold("==", false, null, null), LocalDate.of(2026, 1, 1), List.of(), List.of());
        var comparison = ComparisonMapper.toComparison(single, BASE_DATES);
        assertThat(comparison).isNotNull();
        assertThat(comparison.baseDate())
            .isEqualTo(new Comparison.BaseDate("NOTICE_DATE", LocalDate.of(2026, 1, 1)));
        assertThat(ComparisonMapper.toCamelCase("region_class_code")).isEqualTo("regionClassCode");
    }

    private static AssessmentTrack createOne(Track track, NoticeTrack noticeTrack) {
        return AssessmentAssembler.createTracks(response(track), List.of(noticeTrack), 1L, null).getFirst();
    }

    private static JudgmentDetailResponse response(Track... tracks) {
        Judged judged = new Judged("NV-1", 0, "1.5", "0.1.0", NOTICE_DATE, 7, false, BASE_DATES);
        return new JudgmentDetailResponse(NoticeStatus.JUDGED, judged, null, List.of(tracks), List.of(), List.of(),
            null);
    }

    private static Track track(String trackId, String result, Identification identification, List<UnitResult> units) {
        return new Track(trackId, identification, result, null, null, List.of(), List.of(), units, List.of(),
            List.of(), new Rank("RANKED", 3, List.of(), List.of()), null, null, List.of());
    }

    private static Identification identification(String idStatus, Display display) {
        return new Identification(idStatus, List.of(), List.of(), List.of("C-1"), display);
    }

    private static NoticeTrack noticeTrack(String trackId, String applicantType, TrackAllocation allocation) {
        return new NoticeTrack(trackId, applicantType, "GENERAL", "HOUSE", allocation);
    }
}
