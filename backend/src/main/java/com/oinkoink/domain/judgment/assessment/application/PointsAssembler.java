package com.oinkoink.domain.judgment.assessment.application;

import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionLinks;
import com.oinkoink.domain.judgment.assessment.application.dto.response.LinkAction;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.Points;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.PointsItem;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.PointsTier;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.PointItem;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.PointsRule;

/**
 * 판정 기록의 신청 구분 가점 → 명세 A4 {@code points}(-275). 문장은 만들지 않는다.
 */
final class PointsAssembler {

    private static final String SCORED = "SCORED";
    private static final String UNDETERMINED = "UNDETERMINED";

    private PointsAssembler() {
    }

    /**
     * 가점제가 없거나({@code applicable: false}) 엔진이 가점을 비웠으면(선정 방식 없음·지원 불가) null.
     *
     * @param docLabels 서류 요건 id → 공고 원문 이름
     * @param pointsRules 규칙 id → 구간 재료. 없는 규칙은 구간에서 빠진다
     */
    static @Nullable Points createPoints(Track track, JudgmentDetailRequest request, Map<String, String> docLabels,
        Map<String, PointsRule> pointsRules) {
        return createPoints(track, request, docLabels, pointsRules, QuestionLinks.NONE);
    }

    /**
     * @param links 빠진 칸 → 추가 질문 id(-309)
     */
    static @Nullable Points createPoints(Track track, JudgmentDetailRequest request, Map<String, String> docLabels,
        Map<String, PointsRule> pointsRules, QuestionLinks links) {
        var points = track.points();
        if (points == null || !points.applicable()) {
            return null;
        }
        List<PointItem> items = orEmpty(points.items());
        Map<String, String> relations = ConditionAssembler.findRelations(request);
        return new Points(
            points.totalKnown() == null ? 0 : points.totalKnown(),
            points.max(),
            (int) items.stream().filter(item -> UNDETERMINED.equals(item.state())).count(),
            items.stream().map(item -> createItem(item, relations, docLabels, pointsRules, links)).toList());
    }

    /**
     * 항목 id는 항목 코드다. 한 신청 구분에서 항목 코드는 하나라서다(순위별 규칙도 가점 기준 순위 하나만 남는다).
     */
    private static PointsItem createItem(PointItem item, Map<String, String> relations,
        Map<String, String> docLabels, Map<String, PointsRule> pointsRules, QuestionLinks links) {
        var missingFields = ConditionAssembler.splitMissingFields(orEmpty(item.missingFields()), relations)
            .stream()
            .distinct()
            .toList();
        boolean undetermined = UNDETERMINED.equals(item.state());
        List<PointsRule> rules = orEmpty(item.ruleIds()).stream().map(pointsRules::get).filter(Objects::nonNull)
            .toList();
        return new PointsItem(
            item.itemCode(),
            item.itemCode(),
            item.label(),
            item.state(),
            SCORED.equals(item.state()) ? item.points() : null,
            item.maxPoints(),
            undetermined ? item.mainReason() : null,
            missingFields,
            orEmpty(item.proofDocRequirementIds()).stream().map(docLabels::get).filter(Objects::nonNull).toList(),
            missingFields.isEmpty() ? LinkAction.viewEvidence() : links.createInput(orEmpty(item.missingFields())),
            orEmpty(item.evidenceClauseIds()).size(),
            rules.stream().map(rule -> new PointsTier(rule.label(), rule.points())).distinct().toList(),
            rules.stream().map(PointsRule::exclusiveGroup).filter(Objects::nonNull).findFirst().orElse(null));
    }

    static List<String> listRuleIds(Track track) {
        if (track.points() == null) {
            return List.of();
        }
        return orEmpty(track.points().items()).stream()
            .flatMap(item -> orEmpty(item.ruleIds()).stream())
            .distinct()
            .toList();
    }

    static List<String> listProofDocIds(Track track) {
        if (track.points() == null) {
            return List.of();
        }
        return orEmpty(track.points().items()).stream()
            .flatMap(item -> orEmpty(item.proofDocRequirementIds()).stream())
            .distinct()
            .toList();
    }

    private static <T> List<T> orEmpty(@Nullable List<T> values) {
        return values == null ? List.of() : values.stream().filter(Objects::nonNull).toList();
    }
}
