package com.oinkoink.domain.judgment.assessment.application;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionLinks;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack.TrackAllocation;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack.TrackRank;
import com.oinkoink.domain.judgment.assessment.application.dto.response.BlockingCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.DefaultTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.LinkAction;
import com.oinkoink.domain.judgment.assessment.application.dto.response.TrackResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BaseDate;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Identification;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.UnitResult;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeTrack;

/**
 * 판정 응답 + 공고 신청 구분 → 명세 A1·A2 {@code tracks[]}·{@code defaultTrack}(-355). 문장은 만들지 않는다.
 */
final class AssessmentAssembler {

    private static final Logger log = LoggerFactory.getLogger(AssessmentAssembler.class);

    /** 명세 A3 itemCode 목록 중 신청자 유형과 이름이 같은 것. 나머지 유형은 OTHER_{유형}이다 */
    private static final Set<String> ITEM_CODE_APPLICANT_TYPES = Set.of("STUDENT", "JOB_SEEKER");
    private static final String TYPE_CONDITION_PREFIX = "TYPE:";
    private static final String ELIGIBLE = "ELIGIBLE";
    private static final String NO_MATCH = "NO_MATCH";
    private static final String NEED_USER_INFO = "NEED_USER_INFO";
    // 공고 신청 구분을 DB에서 찾지 못했을 때(이전 버전 기록 등) 채우는 값
    private static final String UNKNOWN_CODE = "OTHER";
    private static final String UNKNOWN_APPLY_UNIT = "NONE";

    private AssessmentAssembler() {
    }

    /**
     * 판정 응답의 신청 구분 순서대로 만든다.
     *
     * @param recordId 판정 기록 id. 기록이 없으면 null(assessmentId도 null)
     * @param myTrackId 내 신청 구분. 지정하지 않았으면 null
     */
    static List<AssessmentTrack> createTracks(JudgmentDetailResponse response, List<NoticeTrack> noticeTracks,
        @Nullable Long recordId, @Nullable String myTrackId) {
        return createTracks(response, noticeTracks, recordId, myTrackId, QuestionLinks.NONE);
    }

    /**
     * @param links 경로 식별 칸 → 추가 질문 id(-309)
     */
    static List<AssessmentTrack> createTracks(JudgmentDetailResponse response, List<NoticeTrack> noticeTracks,
        @Nullable Long recordId, @Nullable String myTrackId, QuestionLinks links) {
        Map<String, NoticeTrack> byId = noticeTracks.stream()
            .collect(Collectors.toMap(NoticeTrack::trackId, Function.identity(), (first, second) -> first));
        List<BaseDate> baseDates = response.judged() == null || response.judged().baseDates() == null
            ? List.of()
            : response.judged().baseDates();
        List<Track> tracks = response.tracks() == null ? List.of() : response.tracks();
        return tracks.stream()
            .map(track -> createTrack(track, byId.get(track.applyTrackId()), baseDates, recordId, myTrackId, links))
            .toList();
    }

    /**
     * 내가 지정한 신청 구분 → 지원 가능한 첫 신청 구분 → 첫 신청 구분 순. 신청 구분이 없으면 null.
     */
    static @Nullable DefaultTrack chooseDefaultTrack(List<AssessmentTrack> tracks) {
        if (tracks.isEmpty()) {
            return null;
        }
        return tracks.stream()
            .filter(AssessmentTrack::isMyTrack)
            .findFirst()
            .map(track -> new DefaultTrack(track.trackId(), DefaultTrack.Source.MY_TRACK))
            .or(() -> tracks.stream()
                .filter(track -> ELIGIBLE.equals(track.result()))
                .findFirst()
                .map(track -> new DefaultTrack(track.trackId(), DefaultTrack.Source.FIRST_MATCH)))
            .orElseGet(() -> new DefaultTrack(tracks.get(0).trackId(), DefaultTrack.Source.ALL));
    }

    private static AssessmentTrack createTrack(Track track, @Nullable NoticeTrack noticeTrack,
        List<BaseDate> baseDates, @Nullable Long recordId, @Nullable String myTrackId, QuestionLinks links) {
        String trackId = track.applyTrackId();
        if (noticeTrack == null) {
            log.warn("공고 신청 구분을 찾지 못함. trackId={}", trackId);
        }
        String applicantType = noticeTrack == null ? UNKNOWN_CODE : noticeTrack.applicantType();
        String idStatus = idStatus(track.identification());
        List<UnitResult> units = track.units() == null ? List.of() : track.units();
        // 모집단위별 결과가 없으면 신청 구분 결과 하나로 센다(-280 unitCountLabel과 같은 규칙)
        int total = units.isEmpty() ? 1 : units.size();
        int eligible = units.isEmpty()
            ? (ELIGIBLE.equals(track.result()) ? 1 : 0)
            : (int) units.stream().filter(unit -> ELIGIBLE.equals(unit.result())).count();
        TrackResult trackResult = new TrackResult(
            noticeTrack == null ? UNKNOWN_APPLY_UNIT : noticeTrack.applyUnit(),
            // 추출이 전환 대상 id를 채우기 전까지 비운다(-352)
            null,
            NO_MATCH.equals(idStatus)
                ? blockingConditions(trackId, applicantType, track.identification(), baseDates)
                : List.of(),
            NEED_USER_INFO.equals(idStatus) ? links.createTrackInput(track) : null);
        return new AssessmentTrack(
            trackId,
            applicantType,
            noticeTrack == null ? UNKNOWN_CODE : noticeTrack.supplyClass(),
            idStatus,
            track.result(),
            track.rank() == null ? null : new TrackRank(track.rank().state(), track.rank().value()),
            allocation(noticeTrack),
            eligible,
            total,
            trackId.equals(myTrackId),
            recordId == null ? null : new AssessmentId(recordId, trackId).format(),
            trackResult);
    }

    private static String idStatus(@Nullable Identification identification) {
        // 계약상 항상 오지만, 없으면 공고를 직접 확인할 신청 구분으로 본다
        return identification == null || identification.idStatus() == null
            ? "NEED_NOTICE_CHECK"
            : identification.idStatus();
    }

    private static List<BlockingCondition> blockingConditions(String trackId, String applicantType,
        @Nullable Identification identification, List<BaseDate> baseDates) {
        Display display = identification == null ? null : identification.display();
        if (display == null) {
            return List.of();
        }
        String itemCode = ITEM_CODE_APPLICANT_TYPES.contains(applicantType) ? applicantType : "OTHER_" + applicantType;
        return List.of(new BlockingCondition(TYPE_CONDITION_PREFIX + trackId, itemCode, display.subjectLabel(),
            display.sourceLabel(), display.target(), ComparisonMapper.toComparison(display, baseDates)));
    }

    private static @Nullable TrackAllocation allocation(@Nullable NoticeTrack noticeTrack) {
        if (noticeTrack == null || noticeTrack.allocation() == null) {
            return null;
        }
        var allocation = noticeTrack.allocation();
        return new TrackAllocation(allocation.targetKind(), allocation.targetCount(), allocation.units());
    }
}
