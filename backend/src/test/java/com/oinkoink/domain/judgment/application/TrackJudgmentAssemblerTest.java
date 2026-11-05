package com.oinkoink.domain.judgment.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.application.dto.response.ConditionLine;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
import com.oinkoink.domain.judgment.application.dto.response.TrackJudgment;
import com.oinkoink.domain.judgment.application.dto.response.TrackView;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.infrastructure.client.dto.AskField;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Condition;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Display;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeResult;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Person;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Rank;
import com.oinkoink.domain.judgment.infrastructure.client.dto.ScopeUnit;
import com.oinkoink.domain.judgment.infrastructure.client.dto.ScopeUnitResult;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Track;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 02 경로 결과 변형 값(-280 해야 할 일 3). 정답 JSON(U4-08 민수, MT-02 여러 경로)과 직접 만든 경로로 본다.
 */
class TrackJudgmentAssemblerTest {

    private final JsonMapper mapper = JudgmentJsonMapper.create();

    @Test
    void minsuIsEligibleThirdRankWithSecondRankHint() throws IOException {
        JsonNode judgmentCase = readCase("U4-08.json");

        List<TrackJudgment> tracks = TrackJudgmentAssembler.createTrackJudgments(expected(judgmentCase),
            request(judgmentCase));

        TrackView view = tracks.getFirst().view();
        assertThat(view.headline()).isEqualTo("지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인");
        assertThat(view.summary()).isEqualTo("지원 가능 (3순위)");
        assertThat(view.otherRankHint()).isEqualTo("부모 소득을 입력하면 2순위 가능 여부 확인");
        assertThat(view.rankCardOpen()).isTrue();
        assertThat(view.metConditions()).isNull();
        assertThat(view.askCount()).isNull();
    }

    @Test
    void needsInputShowsMetConditionsAndAskCount() throws IOException {
        JsonNode judgmentCase = readCase("MT-02.json");

        TrackJudgment youth = findTrack(TrackJudgmentAssembler.createTrackJudgments(expected(judgmentCase),
            request(judgmentCase)), "AT-SH428-youth-general");

        TrackView view = youth.view();
        assertThat(view.summary()).isEqualTo("추가 확인이 필요해요 (3)");
        assertThat(view.headline()).isEqualTo(view.summary());
        assertThat(view.askCount()).isEqualTo(3);
        assertThat(view.rankCardOpen()).isFalse();
        assertThat(view.metConditions()).extracting(ConditionLine::ruleId)
            .containsExactly("R-SH428-10", "R-SH428-11", "R-SH428-12", "R-SH428-13", "R-SH428-14", "R-SH428-15",
                "R-SH428-16", "R-SH428-17");
        assertThat(view.metConditions().getFirst().sourceLabel()).isEqualTo("공고일 현재 무주택자");
    }

    @Test
    void needsReviewShowsReasonLine() throws IOException {
        JsonNode judgmentCase = readCase("MT-02.json");

        TrackJudgment priority = findTrack(TrackJudgmentAssembler.createTrackJudgments(expected(judgmentCase),
            request(judgmentCase)), "AT-SH428-youth-priority");

        assertThat(priority.view().reviewReason()).isEqualTo("공고문에서 이 기준을 찾지 못했어요");
        assertThat(priority.view().summary()).isEqualTo("공고문에서 이 기준을 찾지 못했어요");
        assertThat(priority.view().unmetCondition()).isNull();
    }

    @Test
    void uncertainClauseHasOwnReasonLine() {
        // 확정도 확인 필요 규칙으로 덮인 경로(-180 CLAUSE_UNCERTAIN)는 "근거를 못 찾음"과 다른 문구를 쓴다
        Track track = track("NEEDS_REVIEW", null, List.of(), List.of(), List.of(), "CLAUSE_UNCERTAIN", List.of());

        TrackView view = TrackJudgmentAssembler.createTrackJudgment(track, Map.of()).view();

        assertThat(view.reviewReason()).isEqualTo("공고문 해석이 확실하지 않아 원문 확인이 필요해요");
        assertThat(view.summary()).isEqualTo(view.reviewReason());
    }

    @Test
    void ineligibleShowsDecisiveUnmetCondition() {
        Condition rankOne = condition("R-05", new ScopeUnit("RANK", 1), "NOT_MET", "1순위 수급자 가구", "수급자 가구");
        Condition age = condition("R-03", null, "NOT_MET", "신청자", "19~39세");
        Track track = track("INELIGIBLE", null, List.of("R-03"), List.of(rankOne, age), List.of(), null, List.of());

        TrackView view = TrackJudgmentAssembler.createTrackJudgment(track, Map.of()).view();

        assertThat(view.unmetCondition().ruleId()).isEqualTo("R-03");
        assertThat(view.summary()).isEqualTo("충족하지 못한 조건: 19~39세");
        assertThat(view.rankCardOpen()).isFalse();
    }

    @Test
    void eligibleWithoutHigherNeedsInputRankHasNoHint() {
        // 2순위가 확인 필요(부모 소득 "모름")면 다른 순위 안내를 내지 않는다
        Track track = track("ELIGIBLE", new Rank("RANKED", 3, List.of("R-10"), List.of()), List.of("R-10"),
            List.of(), List.of(askField(new ScopeUnit("RANK", 2), "MEMBER_FIELD", "monthly_income", "M1", null)),
            null, List.of(new ScopeUnitResult(new ScopeUnit("RANK", 2), "NEEDS_REVIEW", "USER_UNKNOWN"),
                new ScopeUnitResult(new ScopeUnit("RANK", 3), "ELIGIBLE", null)));

        TrackView view = TrackJudgmentAssembler.createTrackJudgment(track, Map.of("M1", "PARENT")).view();

        assertThat(view.otherRankHint()).isNull();
        assertThat(view.headline()).isEqualTo("지원 가능 (3순위)");
    }

    @Test
    void hintUsesHighestNeedsInputRankOnly() {
        Track track = track("ELIGIBLE", new Rank("RANKED", 3, List.of(), List.of()), List.of(), List.of(),
            List.of(askField(new ScopeUnit("RANK", 1), "FIELD", "is_basic_livelihood", null, null),
                askField(new ScopeUnit("RANK", 2), "FIELD", "monthly_income", null, null)),
            null, List.of(new ScopeUnitResult(new ScopeUnit("RANK", 1), "NEEDS_INPUT", "FIELD_MISSING"),
                new ScopeUnitResult(new ScopeUnit("RANK", 2), "NEEDS_INPUT", "FIELD_MISSING")));

        TrackView view = TrackJudgmentAssembler.createTrackJudgment(track, Map.of()).view();

        assertThat(view.otherRankHint()).isEqualTo("수급자 여부를 입력하면 1순위 가능 여부 확인");
    }

    @Test
    void unknownFieldFallsBackToQuestionThenKey() {
        Map<String, String> relations = Map.of("M1", "PARENT");

        assertThat(AskFieldLabeler.label(askField(null, "FIELD", "pet_count", null, "반려동물 수"), relations))
            .isEqualTo("반려동물 수");
        assertThat(AskFieldLabeler.label(askField(null, "FIELD", "pet_count", null, null), relations))
            .isEqualTo("pet_count");
        assertThat(AskFieldLabeler.label(askField(null, "MEMBER_FIELD", "total_asset", "M1", null), relations))
            .isEqualTo("부모 자산");
        assertThat(AskFieldLabeler.label(askField(null, "MEMBER_FIELD", "total_asset", "M9", null), relations))
            .isEqualTo("세대원 자산");
    }

    @Test
    void objectParticleFollowsLastSyllable() {
        assertThat(JudgmentPhrases.objectParticle("부모 소득")).isEqualTo("을");
        assertThat(JudgmentPhrases.objectParticle("수급자 여부")).isEqualTo("를");
        assertThat(JudgmentPhrases.objectParticle("pet_count")).isEqualTo("을(를)");
    }

    @Test
    void unitCountIsOmittedForSingleUnit() {
        assertThat(NoticeJudgmentResponse.unitCountLabel(new NoticeResult("ELIGIBLE", 1, 1, "AT"))).isNull();
        assertThat(NoticeJudgmentResponse.unitCountLabel(new NoticeResult("ELIGIBLE", 1, 2, "AT")))
            .isEqualTo("지원 가능 1 / 전체 2");
    }

    private static Track track(String result, Rank rank, List<String> decisive, List<Condition> conditions,
        List<AskField> fieldsToAsk, String mainReason, List<ScopeUnitResult> scopeUnits) {
        return new Track("AT-1", null, result, null, mainReason, decisive, scopeUnits, List.of(), conditions,
            fieldsToAsk, rank, null, null);
    }

    private static Condition condition(String ruleId, ScopeUnit scopeUnit, String result, String subjectLabel,
        String sourceLabel) {
        return new Condition(ruleId, null, scopeUnit, null, "APPLICATION", "REQUIRED", true, result, List.of(), null,
            List.of(), null, List.of("C-1"), List.of(), null,
            new Display(subjectLabel, sourceLabel, "SELF", null, null, null, null, null, null, null));
    }

    private static AskField askField(ScopeUnit scopeUnit, String kind, String field, String memberId,
        String question) {
        return new AskField(1, "RANK", kind, field, memberId, null, question, null, null, List.of(), scopeUnit);
    }

    private static TrackJudgment findTrack(List<TrackJudgment> tracks, String applyTrackId) {
        return tracks.stream().filter(track -> track.applyTrackId().equals(applyTrackId)).findFirst().orElseThrow();
    }

    private JudgmentDetailResponse expected(JsonNode judgmentCase) {
        return mapper.treeToValue(judgmentCase.get("expected"), JudgmentDetailResponse.class);
    }

    private JudgmentDetailRequest request(JsonNode judgmentCase) {
        Person person = mapper.treeToValue(judgmentCase.get("request").get("person"), Person.class);
        return new JudgmentDetailRequest(null, null, null, null, null, null, null, null, null, person, null);
    }

    private JsonNode readCase(String file) throws IOException {
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/cases/" + file)) {
            assertThat(input).isNotNull();
            return mapper.readTree(input);
        }
    }

}
