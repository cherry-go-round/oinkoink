package com.oinkoink.domain.judgment.application;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import com.oinkoink.domain.judgment.application.dto.response.ConditionLine;
import com.oinkoink.domain.judgment.application.dto.response.TrackJudgment;
import com.oinkoink.domain.judgment.application.dto.response.TrackView;
import com.oinkoink.domain.judgment.infrastructure.client.dto.AskField;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Condition;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Member;
import com.oinkoink.domain.judgment.infrastructure.client.dto.ScopeUnit;
import com.oinkoink.domain.judgment.infrastructure.client.dto.ScopeUnitResult;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Track;

/**
 * 판정 API 응답의 경로 칸을 02 화면 값으로 바꾼다(-280).
 *
 * <ul>
 *     <li>ELIGIBLE: "지원 가능 (k순위)", 순위·가점 카드 열림. 더 높은 순위 묶음이 정보 입력 필요면 그중 가장 높은 순위의
 *     물을 칸으로 "○○을 입력하면 j순위 가능 여부 확인"</li>
 *     <li>NEEDS_INPUT: 종합에 반영한 충족 조건 목록 + "추가 확인이 필요해요 (n)"</li>
 *     <li>NEEDS_REVIEW: 사유 코드의 문구 한 줄</li>
 *     <li>INELIGIBLE: 경로 결과를 낸 확정된 미충족 조건 하나</li>
 * </ul>
 * 세대원 칸 이름("부모 소득")은 판정 요청의 세대원 관계로 붙인다.
 */
final class TrackJudgmentAssembler {

    private static final String RANK = "RANK";

    private TrackJudgmentAssembler() {
    }

    /**
     * @param request 이 응답을 만든 판정 요청. 기록에서 되살린 응답이면 기록에 저장된 요청
     */
    static List<TrackJudgment> createTrackJudgments(JudgmentDetailResponse response, JudgmentDetailRequest request) {
        if (response.tracks() == null) {
            return List.of();
        }
        Map<String, String> relations = findRelations(request);
        return response.tracks().stream().map(track -> createTrackJudgment(track, relations)).toList();
    }

    static TrackJudgment createTrackJudgment(Track track, Map<String, String> relations) {
        List<AskField> fieldsToAsk = track.fieldsToAsk() == null ? List.of() : track.fieldsToAsk();
        return new TrackJudgment(
            track.applyTrackId(),
            track.identification() == null ? null : track.identification().idStatus(),
            track.result(),
            track.bestScopeUnit(),
            track.mainReason(),
            track.rank(),
            fieldsToAsk,
            createView(track, fieldsToAsk, relations));
    }

    private static TrackView createView(Track track, List<AskField> fieldsToAsk, Map<String, String> relations) {
        if (track.result() == null) {
            return new TrackView(null, null, false, null, null, null, null, null);
        }
        return switch (track.result()) {
            case "ELIGIBLE" -> {
                Integer rank = findRankedValue(track);
                String summary = JudgmentPhrases.eligible(rank);
                String hint = rank == null ? null : createOtherRankHint(track, rank, fieldsToAsk, relations);
                yield new TrackView(JudgmentPhrases.headline(summary, hint), summary, true, null, null, null, null,
                    hint);
            }
            case "NEEDS_INPUT" -> {
                String summary = JudgmentPhrases.needsInput(fieldsToAsk.size());
                List<ConditionLine> met = conditions(track).stream()
                    .filter(condition -> condition.counted() && "MET".equals(condition.result()))
                    .map(ConditionLine::from)
                    .toList();
                yield new TrackView(summary, summary, false, met, fieldsToAsk.size(), null, null, null);
            }
            case "NEEDS_REVIEW" -> {
                String reason = JudgmentPhrases.reviewReason(track.mainReason());
                yield new TrackView(reason, reason, false, null, null, reason, null, null);
            }
            case "INELIGIBLE" -> {
                Optional<ConditionLine> unmet = findUnmetCondition(track).map(ConditionLine::from);
                String summary = unmet
                    .map(line -> JudgmentPhrases.unmet(line.sourceLabel() != null ? line.sourceLabel()
                        : Objects.requireNonNullElse(line.subjectLabel(), line.ruleId())))
                    .orElse(JudgmentPhrases.ineligible());
                yield new TrackView(summary, summary, false, null, null, null, unmet.orElse(null), null);
            }
            default -> new TrackView(null, null, false, null, null, null, null, null);
        };
    }

    private static Integer findRankedValue(Track track) {
        if (track.rank() == null || !"RANKED".equals(track.rank().state())) {
            return null;
        }
        return track.rank().value();
    }

    /**
     * 예상 순위보다 높은(숫자가 작은) 순위 묶음 중 정보 입력 필요인 가장 높은 순위를 고른다. 확인 필요 묶음은 안내하지 않는다.
     */
    private static String createOtherRankHint(Track track, int rank, List<AskField> fieldsToAsk,
        Map<String, String> relations) {
        if (track.scopeUnits() == null) {
            return null;
        }
        Optional<Integer> higherRank = track.scopeUnits().stream()
            .filter(unit -> "NEEDS_INPUT".equals(unit.result()))
            .map(ScopeUnitResult::scopeUnit)
            .map(TrackJudgmentAssembler::findRankValue)
            .flatMap(Optional::stream)
            .filter(value -> value < rank)
            .min(Integer::compare);
        if (higherRank.isEmpty()) {
            return null;
        }
        Set<String> labels = new LinkedHashSet<>();
        fieldsToAsk.stream()
            .filter(field -> findRankValue(field.scopeUnit()).filter(higherRank.get()::equals).isPresent())
            .forEach(field -> labels.add(AskFieldLabeler.label(field, relations)));
        if (labels.isEmpty()) {
            return null;
        }
        return JudgmentPhrases.otherRankHint(List.copyOf(labels), higherRank.get());
    }

    private static Optional<Integer> findRankValue(ScopeUnit unit) {
        if (unit == null || !RANK.equals(unit.kind())) {
            return Optional.empty();
        }
        if (unit.value() instanceof Number number) {
            return Optional.of(number.intValue());
        }
        return Optional.empty();
    }

    /**
     * 경로 결과를 낸 규칙(decisive_rule_ids) 중 NOT_MET인 첫 조건, 없으면 종합에 반영한 첫 NOT_MET 조건.
     */
    private static Optional<Condition> findUnmetCondition(Track track) {
        List<String> decisive = track.decisiveRuleIds() == null ? List.of() : track.decisiveRuleIds();
        List<Condition> unmet = conditions(track).stream()
            .filter(condition -> condition.counted() && "NOT_MET".equals(condition.result()))
            .toList();
        return unmet.stream()
            .filter(condition -> decisive.contains(condition.ruleId()))
            .findFirst()
            .or(() -> unmet.stream().findFirst());
    }

    private static List<Condition> conditions(Track track) {
        return track.conditions() == null ? List.of() : track.conditions();
    }

    private static Map<String, String> findRelations(JudgmentDetailRequest request) {
        Map<String, String> relations = new LinkedHashMap<>();
        if (request == null || request.person() == null || request.person().members() == null) {
            return relations;
        }
        for (Member member : request.person().members()) {
            if (member.memberId() != null && member.relation() != null) {
                relations.put(member.memberId(), member.relation());
            }
        }
        return relations;
    }

}
