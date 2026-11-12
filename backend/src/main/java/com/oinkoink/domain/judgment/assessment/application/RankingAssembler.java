package com.oinkoink.domain.judgment.assessment.application;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.MissingField;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.BasisCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.PendingHigherRank;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.Rank;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.AskField;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnitResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;

/**
 * 판정 기록의 신청 구분 결과 → 명세 A4 {@code rank}(-356). 문장은 만들지 않는다.
 */
final class RankingAssembler {

    private static final String RANK = "RANK";
    private static final String RANKED = "RANKED";
    private static final String NEEDS_INPUT = "NEEDS_INPUT";
    // 엔진이 순위를 비워 두었을 때(계약상 드묾) 순위 단계가 없는 것으로 본다
    private static final String NO_RANK_STEP = "NO_RANK_STEP";
    /** 칸을 입력하면 확인되는 물을 칸 종류. 자가 확인 질문·선택값·이력은 사실 칸이 아니라 뺀다 */
    private static final Set<String> FIELD_KINDS = Set.of("FIELD", "MEMBER_FIELD");

    private RankingAssembler() {
    }

    static Rank createRank(Track track, JudgmentDetailRequest request) {
        var rank = track.rank();
        if (rank == null) {
            return new Rank(NO_RANK_STEP, null, List.of(), List.of(), 0);
        }
        Integer value = RANKED.equals(rank.state()) ? rank.value() : null;
        return new Rank(
            rank.state(),
            value,
            basisConditions(track, rank.basisRuleIds()),
            pendingHigherRanks(track, value, ConditionAssembler.findRelations(request)),
            rank.evidenceClauseIds() == null ? 0 : rank.evidenceClauseIds().size());
    }

    /**
     * 순위를 정한 규칙 id를 같은 신청 구분의 조건에서 찾는다. 조건에 없는 규칙 id는 뺀다.
     */
    private static List<BasisCondition> basisConditions(Track track, @Nullable List<String> ruleIds) {
        if (ruleIds == null || track.conditions() == null) {
            return List.of();
        }
        return ruleIds.stream()
            .map(ruleId -> track.conditions().stream()
                .filter(condition -> ruleId.equals(condition.ruleId()))
                .findFirst()
                .orElse(null))
            .filter(Objects::nonNull)
            .map(RankingAssembler::toBasisCondition)
            .toList();
    }

    private static BasisCondition toBasisCondition(Condition condition) {
        String sourceLabel = condition.display() == null ? "" : condition.display().sourceLabel();
        return new BasisCondition(condition.ruleId(), condition.topicCode(), sourceLabel);
    }

    /**
     * 정보가 부족한(NEEDS_INPUT) 순위 묶음 중 지금 순위보다 높은 것. 순위가 정해지지 않았으면 그런 묶음 전부.
     */
    private static List<PendingHigherRank> pendingHigherRanks(Track track, @Nullable Integer currentRank,
        Map<String, String> relations) {
        List<ScopeUnitResult> units = track.scopeUnits() == null ? List.of() : track.scopeUnits();
        List<AskField> asks = track.fieldsToAsk() == null ? List.of() : track.fieldsToAsk();
        return units.stream()
            .filter(unit -> NEEDS_INPUT.equals(unit.result()) && unit.scopeUnit() != null)
            .filter(unit -> RANK.equals(unit.scopeUnit().kind()))
            .map(unit -> toRank(unit.scopeUnit()))
            .filter(Objects::nonNull)
            .filter(rank -> currentRank == null || rank < currentRank)
            .sorted()
            .map(rank -> new PendingHigherRank(rank, missingFields(asks, rank, relations)))
            .toList();
    }

    /**
     * 그 순위를 확인하려고 물을 칸(purpose RANK, 같은 순위 묶음). 세대원 칸은 관계를 붙인다(A3과 같은 규칙).
     */
    private static List<MissingField> missingFields(List<AskField> asks, int rank, Map<String, String> relations) {
        return asks.stream()
            .filter(ask -> RANK.equals(ask.purpose()) && FIELD_KINDS.contains(ask.kind()) && ask.field() != null)
            .filter(ask -> ask.scopeUnit() != null && RANK.equals(ask.scopeUnit().kind())
                && Objects.equals(toRank(ask.scopeUnit()), rank))
            .map(ask -> new MissingField(ask.field(),
                ask.memberId() == null ? null : relations.getOrDefault(ask.memberId(), "HOUSEHOLD_MEMBER")))
            .distinct()
            .toList();
    }

    private static @Nullable Integer toRank(ScopeUnit unit) {
        return unit.value() instanceof Number number ? number.intValue() : null;
    }
}
