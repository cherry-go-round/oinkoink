package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.Field;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.Fields;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.InputMode;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.PriorityCategoryOption;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.SuggestedBasis;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.HousingApplicationFormResponse.Track;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.choice.PriorityRegionRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.choice.PrioritySubjectRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;
import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Freshness;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackService;
import com.oinkoink.domain.notice.detail.application.NoticeDetailService;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RankRule;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeTrack;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeBasicsResponse;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;

/**
 * 신청 기록 입력 정보(명세 B9, -241). 07-3 ② 진입 때 한 번 부른다. 판정을 실행하지 않고 공고 데이터·내 신청 구분(A6)·
 * 재사용할 수 있는 판정 기록(A1)만 읽는다.
 */
@Service
public class HousingApplicationFormService {

    private static final String MATCH = "MATCH";

    private final NoticeQueryRepository noticeQueryRepository;
    private final NoticeTrackQueryRepository trackQueryRepository;
    private final NoticeDetailService noticeDetailService;
    private final MyTrackService myTrackService;
    private final NoticeAssessmentService assessmentService;

    public HousingApplicationFormService(NoticeQueryRepository noticeQueryRepository,
        NoticeTrackQueryRepository trackQueryRepository,
        NoticeDetailService noticeDetailService, MyTrackService myTrackService,
        NoticeAssessmentService assessmentService) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.trackQueryRepository = trackQueryRepository;
        this.noticeDetailService = noticeDetailService;
        this.myTrackService = myTrackService;
        this.assessmentService = assessmentService;
    }

    /**
     * 공개한 분석 결과가 없는 공고는 신청 구분·선정순위 선택지가 비고 칸 셋이 모두 HIDDEN이다.
     *
     * @param noticeId 추출 계약의 공고 id
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public HousingApplicationFormResponse getHousingApplicationForm(long memberId, String noticeId) {
        NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        NoticeBasicsResponse notice = noticeDetailService.getNoticeBasics(noticeId);
        NoticeData data = findNoticeData(version);

        ApplicationFlow flow = ApplicationFlowRule.decide(version.supplyFrame(), data.schedule());
        List<PriorityCategoryOption> options = toOptions(data.tracks(), data.rankRules());
        Suggestion suggestion = findSuggestion(memberId, noticeId, data.tracks());
        return new HousingApplicationFormResponse(
            notice,
            flow == null ? null : flow.name(),
            data.tracks().stream()
                .map(track -> new Track(track.trackId(), track.applicantType(), track.supplyClass()))
                .toList(),
            toFields(data.tracks(), options, suggestion),
            options);
    }

    /**
     * 등록(B10)이 고른 값을 검사할 공고 현재 버전과 선택지. 신청 구분·선정순위 선택지는 B9 응답과 같다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    FormChoices findChoices(String noticeId) {
        NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        NoticeData data = findNoticeData(version);
        return new FormChoices(version, data.tracks(), toOptions(data.tracks(), data.rankRules()));
    }

    private NoticeData findNoticeData(NoticeVersion version) {
        Integer revision = version.ruleRevision();
        if (revision == null) {
            return new NoticeData(List.of(), List.of(), List.of());
        }
        long versionId = version.noticeVersionId();
        List<ScheduleEntry> schedule = noticeQueryRepository.findSchedule(versionId, revision).stream()
            .map(item -> new ScheduleEntry(item.event(), item.trackId(), item.dateStatus(), item.startDate(),
                item.startTime(), item.endDate(), item.endTime(), item.sourceLabel()))
            .toList();
        return new NoticeData(
            trackQueryRepository.findTracks(versionId, revision),
            noticeQueryRepository.findRankRules(versionId, revision),
            schedule);
    }

    /**
     * 신청 구분 순서대로, 그 안은 순위 오름차순(같은 순위는 공고 기재 순서). 공고 공통 순위 규칙은 A5처럼 뺀다.
     */
    private static List<PriorityCategoryOption> toOptions(List<NoticeTrack> tracks, List<RankRule> rankRules) {
        Map<String, List<RankRule>> rulesByTrack = new HashMap<>();
        for (RankRule rule : rankRules) {
            String trackId = rule.trackId();
            if (trackId != null) {
                rulesByTrack.computeIfAbsent(trackId, _ -> new ArrayList<>()).add(rule);
            }
        }
        return tracks.stream()
            .flatMap(track -> rulesByTrack.getOrDefault(track.trackId(), List.of()).stream()
                .sorted(Comparator.comparingInt(RankRule::rank))
                .map(rule -> new PriorityCategoryOption(
                    track.trackId() + ":" + rule.conditionId(),
                    track.trackId(),
                    rule.rank(),
                    rule.conditionId(),
                    rule.itemCode(),
                    rule.sourceLabel(),
                    PriorityRegionRule.describe(rule.residenceRegions(), rule.residenceExcluded()),
                    PrioritySubjectRule.shorten(rule.subjectLabel()))))
            .toList();
    }

    /**
     * 신청자 유형 추천은 내 신청 구분(A6) → 지금 기준 판정에서 MATCH인 신청자 유형이 하나일 때 순서다. 공급구분은 A6일
     * 때만 추천한다. 선정순위는 신청 후 바꿀 수 없어 예상 순위로 채우지 않는다.
     */
    private Suggestion findSuggestion(long memberId, String noticeId, List<NoticeTrack> tracks) {
        Optional<NoticeTrack> myTrack = myTrackService.findMyTrackId(memberId, noticeId)
            .flatMap(trackId -> tracks.stream().filter(track -> track.trackId().equals(trackId)).findFirst());
        if (myTrack.isPresent()) {
            NoticeTrack track = myTrack.get();
            return new Suggestion(track.applicantType(), track.supplyClass(), SuggestedBasis.MY_TRACK);
        }
        List<String> matched = findMatchedApplicantTypes(memberId, noticeId);
        if (matched.size() == 1) {
            return new Suggestion(matched.getFirst(), null, SuggestedBasis.ASSESSMENT);
        }
        return Suggestion.NONE;
    }

    /**
     * 판정을 새로 실행하지 않는다. A1 재사용 기준으로 지금 기준 판정 기록이 없으면 빈 목록이다.
     */
    private List<String> findMatchedApplicantTypes(long memberId, String noticeId) {
        AssessmentResponse assessment;
        try {
            assessment = assessmentService.getAssessment(memberId, noticeId);
        } catch (AssessmentNotFoundException exception) {
            return List.of();
        }
        if (assessment.assessmentState() != JudgmentStatus.JUDGED || assessment.freshness() != Freshness.CURRENT) {
            return List.of();
        }
        return assessment.tracks().stream()
            .filter(track -> MATCH.equals(track.idStatus()))
            .map(AssessmentTrack::applicantType)
            .distinct()
            .toList();
    }

    private static Fields toFields(List<NoticeTrack> tracks, List<PriorityCategoryOption> options,
        Suggestion suggestion) {
        long applicantTypeCount = tracks.stream().map(NoticeTrack::applicantType).distinct().count();
        long supplyClassCount = tracks.stream().map(NoticeTrack::supplyClass).distinct().count();
        boolean priorityAsked = options.stream()
            .collect(Collectors.groupingBy(PriorityCategoryOption::trackId, Collectors.counting()))
            .values().stream()
            .anyMatch(count -> count > 1);
        return new Fields(
            toField(applicantTypeCount > 1, suggestion.applicantType(), suggestion.basis()),
            toField(supplyClassCount > 1, suggestion.supplyClass(), suggestion.basis()),
            toField(priorityAsked, null, null));
    }

    private static Field toField(boolean asked, @Nullable String suggested, @Nullable SuggestedBasis basis) {
        if (!asked) {
            return Field.hidden();
        }
        if (suggested == null) {
            return new Field(InputMode.SELECT, null, null);
        }
        return new Field(InputMode.PREFILLED, suggested, basis);
    }

    record FormChoices(NoticeVersion version, List<NoticeTrack> tracks, List<PriorityCategoryOption> options) {
    }

    /**
     * @param schedule 공고 전체 일정. 공고 기재 순서대로
     */
    private record NoticeData(List<NoticeTrack> tracks, List<RankRule> rankRules, List<ScheduleEntry> schedule) {
    }

    private record Suggestion(
        @Nullable String applicantType,
        @Nullable String supplyClass,
        @Nullable SuggestedBasis basis) {

        static final Suggestion NONE = new Suggestion(null, null, null);
    }
}
