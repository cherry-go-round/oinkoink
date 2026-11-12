package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.MissingField;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.BasisCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.PendingHigherRank;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.Rank;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.History;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeAnswers;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Person;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.AskField;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnitResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;

/**
 * 명세 A4 rank 조립(-356).
 */
class RankingAssemblerTest {

    private static final JudgmentDetailRequest REQUEST = request(
        new Member("M1", "PARENT", Map.of(), List.of(), List.of()));
    private static final List<ScopeUnitResult> UNITS = List.of(
        unit(1, "INELIGIBLE"), unit(2, "NEEDS_INPUT"), unit(3, "ELIGIBLE"), unit(4, "NEEDS_INPUT"));

    @Test
    void rankedCarriesBasisConditionsAndHigherPendingRanks() {
        Track track = track(new com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Rank(
            "RANKED", 3, List.of("R-10", "R-UNKNOWN"), List.of("C-1", "C-2", "C-3")), UNITS, List.of(
                ask("RANK", "MEMBER_FIELD", "monthly_income", "M1", 2),
                ask("RANK", "MEMBER_FIELD", "monthly_income", "M9", 2),
                ask("RANK", "SELF_CHECK", null, null, 2),
                ask("ELIGIBILITY", "FIELD", "birth_date", null, 2),
                ask("RANK", "FIELD", "car_value", null, 4)),
            List.of(condition("R-10", "INCOME", "본인 월평균소득 100% 이하")));

        Rank rank = RankingAssembler.createRank(track, REQUEST);

        assertThat(rank.state()).isEqualTo("RANKED");
        assertThat(rank.value()).isEqualTo(3);
        assertThat(rank.basisConditions())
            .containsExactly(new BasisCondition("R-10", "INCOME", "본인 월평균소득 100% 이하"));
        // 지금 순위(3)보다 높은 2순위만. 4순위는 낮아서 빠진다
        assertThat(rank.pendingHigherRanks()).containsExactly(new PendingHigherRank(2, List.of(
            new MissingField("monthly_income", "PARENT"), new MissingField("monthly_income", "HOUSEHOLD_MEMBER"))));
        assertThat(rank.evidenceCount()).isEqualTo(3);
    }

    @Test
    void undeterminedRankListsAllPendingRanks() {
        Track track = track(
            new com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Rank(
                "UNDETERMINED", null, List.of(), List.of()),
            UNITS, List.of(ask("RANK", "FIELD", "car_value", null, 4)), List.of());

        Rank rank = RankingAssembler.createRank(track, REQUEST);

        assertThat(rank.value()).isNull();
        assertThat(rank.pendingHigherRanks()).extracting(PendingHigherRank::rank).containsExactly(2, 4);
        assertThat(rank.pendingHigherRanks().get(1).missingFields())
            .containsExactly(new MissingField("car_value", null));
    }

    @Test
    void lotteryHasNoValueAndMissingRankIsNoRankStep() {
        Track lottery = track(new com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Rank(
            "LOTTERY", 1, List.of(), List.of()), List.of(), List.of(), List.of());
        Track empty = track(null, List.of(), List.of(), List.of());

        assertThat(RankingAssembler.createRank(lottery, REQUEST).value()).isNull();
        assertThat(RankingAssembler.createRank(empty, REQUEST))
            .isEqualTo(new Rank("NO_RANK_STEP", null, List.of(), List.of(), 0));
    }

    private static Track track(
        com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Rank rank,
        List<ScopeUnitResult> units, List<AskField> asks, List<Condition> conditions) {
        return new Track("AT-1", null, "ELIGIBLE", new ScopeUnit("RANK", 3), null, List.of(), units, List.of(),
            conditions, asks, rank, null, null, List.of());
    }

    private static ScopeUnitResult unit(int rank, String result) {
        return new ScopeUnitResult(new ScopeUnit("RANK", rank), result, null);
    }

    private static AskField ask(String purpose, String kind, String field, String memberId, int rank) {
        return new AskField(1, purpose, kind, field, memberId, List.of("R-1"), new ScopeUnit("RANK", rank));
    }

    private static Condition condition(String ruleId, String topicCode, String sourceLabel) {
        Display display = new Display("신청자", sourceLabel, "SELF", null, null, null, null, null, List.of(),
            List.of());
        return new Condition(ruleId, topicCode, new ScopeUnit("RANK", 3), null, "APPLY", "REQUIRED", true, "MET",
            List.of(), null, List.of(), null, List.of("C-1"), List.of(), null, display);
    }

    private static JudgmentDetailRequest request(Member... members) {
        Person person = new Person(7, Map.of(), List.of(), List.of(), List.of(members),
            new History("NONE", List.of()), null);
        return new JudgmentDetailRequest("req-1", LocalDate.of(2026, 10, 2), "NV-1", null, null, List.of(),
            List.of(), Map.of(), NoticeAnswers.empty(), person, null);
    }
}
