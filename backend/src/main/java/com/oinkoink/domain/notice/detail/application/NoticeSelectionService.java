package com.oinkoink.domain.notice.detail.application;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RankRule;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.SelectionMethod;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse.RankLevel;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse.Track;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse.WaitlistValidity;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;

/**
 * 공고의 선정 방식(A5, -357). 현재 공고 버전의 추출 {@code selection_method}를 신청 구분별로 내린다. 판정 API를 부르지
 * 않는다. 공개한 분석 결과가 아직 없으면 신청 구분 목록이 비어 있다.
 */
@Service
public class NoticeSelectionService {

    /** 선정 단계 고정 목록(-352). 추출이 이미 맞춰 내지만 밖의 값이 오면 OTHER로 내린다 */
    private static final Set<String> STEP_CODES = Set.of("ELIGIBILITY", "PRIORITY", "RANK", "POINTS", "LOTTERY",
        "APPLY_ORDER", "UNTIL_QUOTA", "OTHER");

    private final NoticeQueryRepository noticeQueryRepository;
    private final NoticeTrackQueryRepository trackQueryRepository;

    public NoticeSelectionService(NoticeQueryRepository noticeQueryRepository,
        NoticeTrackQueryRepository trackQueryRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.trackQueryRepository = trackQueryRepository;
    }

    /**
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public SelectionMethodsResponse getSelectionMethods(String noticeId) {
        NoticeVersion version = noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        Integer revision = version.ruleRevision();
        if (revision == null) {
            return new SelectionMethodsResponse(noticeId, version.noticeDate(), List.of());
        }
        long versionId = version.noticeVersionId();
        Map<String, List<RankRule>> rulesByTrack = new HashMap<>();
        for (RankRule rule : noticeQueryRepository.findRankRules(versionId, revision)) {
            String trackId = rule.trackId();
            if (trackId != null) {
                rulesByTrack.computeIfAbsent(trackId, _ -> new ArrayList<>()).add(rule);
            }
        }
        Set<String> trackIds = trackQueryRepository.findTracks(versionId, revision).stream()
            .map(NoticeTrackQueryRepository.NoticeTrack::trackId)
            .collect(Collectors.toSet());
        List<Track> tracks = noticeQueryRepository.findSelectionMethods(versionId, revision).stream()
            .map(method -> toTrack(method, rulesByTrack.getOrDefault(method.trackId(), List.of()), trackIds))
            .toList();
        return new SelectionMethodsResponse(noticeId, version.noticeDate(), tracks);
    }

    /**
     * @param trackIds 같은 공고 버전·차수의 신청 구분 id. 전환 대상이 이 안에 있을 때만 내린다
     */
    private static Track toTrack(SelectionMethod method, List<RankRule> rules, Set<String> trackIds) {
        NoticeQueryRepository.WaitlistValidity validity = method.waitlistValidity();
        String shortfall = method.shortfallTransferTrackId();
        return new Track(
            method.trackId(),
            method.steps().stream().map(step -> STEP_CODES.contains(step) ? step : "OTHER").toList(),
            rankLevels(rules),
            method.tieBreaker(),
            method.priorityRatio(),
            shortfall != null && trackIds.contains(shortfall) ? shortfall : null,
            validity == null ? null
                : new WaitlistValidity(validity.value(), validity.unit(), validity.startEvent(), validity.noLimit()),
            method.evidenceClauseIds().size());
    }

    /**
     * 순위별로 묶고 순위 오름차순. 묶음 안은 규칙이 온 순서(공고 기재 순서)다.
     */
    private static List<RankLevel> rankLevels(List<RankRule> rules) {
        return rules.stream()
            .collect(Collectors.groupingBy(RankRule::rank, TreeMap::new,
                Collectors.mapping(RankRule::sourceLabel, Collectors.toList())))
            .entrySet().stream()
            .map(level -> new RankLevel(level.getKey(), level.getValue()))
            .toList();
    }
}
