package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionLinks;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.CauseMember;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.MissingField;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.Scope;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Comparison;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse.PostApplyCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse.RankGroup;
import com.oinkoink.domain.judgment.assessment.application.dto.response.LinkAction;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.History;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeAnswers;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Person;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BaseDate;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.DisplayPart;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Threshold;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnitResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;

/**
 * 명세 A3 조건·순위 묶음·계약 단계 조건 조립(-251), 직접 확인 줄의 체크(-665)와 assessmentId 모양.
 */
class ConditionAssemblerTest {

    private static final LocalDate NOTICE_DATE = LocalDate.of(2026, 10, 2);
    private static final List<BaseDate> BASE_DATES = List.of(new BaseDate("NOTICE_DATE", NOTICE_DATE));
    private static final JudgmentDetailRequest REQUEST = request(
        new Member("M1", "PARENT", Map.of(), List.of(), List.of()),
        new Member("M2", "SPOUSE", Map.of(), List.of(), List.of()));

    @Test
    void conditionCarriesCodesComparisonAndEvidenceCount() {
        Display display = new Display("신청자", "무주택 세대구성원", "SELF", "owns_house_self", null, false,
            new Threshold("==", false, null, null), NOTICE_DATE, List.of(), List.of());
        Condition condition = condition("R-1", null, "APPLY", "MET", null, List.of(), display, "HOUSING");

        AssessmentCondition result = ConditionAssembler.createConditions(track(condition), REQUEST, BASE_DATES)
            .getFirst();

        assertThat(result.conditionId()).isEqualTo("R-1");
        assertThat(result.scope()).isEqualTo(Scope.common());
        assertThat(result.itemCode()).isEqualTo("HOUSING");
        assertThat(result.sourceLabel()).isEqualTo("무주택 세대구성원");
        assertThat(result.reasonCode()).isNull();
        assertThat(result.comparison()).isEqualTo(new Comparison("owns_house_self", null,
            new Comparison.Threshold("==", false, null, null), false,
            new Comparison.BaseDate("NOTICE_DATE", NOTICE_DATE)));
        assertThat(result.parts()).isEmpty();
        assertThat(result.tags()).containsExactly("INPUT_BASED");
        assertThat(result.linkAction()).isEqualTo(LinkAction.viewEvidence());
        assertThat(result.checkGuide()).isNull();
        assertThat(result.evidenceCount()).isEqualTo(2);
        assertThat(result.checked()).isNull();
    }

    @Test
    void needsInputCarriesMembersMissingFieldsAndInputLink() {
        DisplayPart part = new DisplayPart("monthly_income", "sum", null,
            new Threshold("<=", 8168429, "KRW/month", null), "NEEDS_INPUT");
        Display display = new Display("2순위 신청자", "소득·자산", "HOUSEHOLD", null, null, null, null, NOTICE_DATE,
            List.of("M1", "M9"), List.of(part));
        Condition condition = condition("R-9", new ScopeUnit("RANK", 2), "APPLY", "NEEDS_INPUT",
            "FIELD_MISSING", List.of("M1.monthly_income", "monthly_income", "X.car_value"), display, "INCOME_ASSET");

        AssessmentCondition result = ConditionAssembler.createConditions(track(condition), REQUEST, BASE_DATES)
            .getFirst();

        assertThat(result.scope()).isEqualTo(new Scope("RANK", 2));
        assertThat(result.reasonCode()).isEqualTo("FIELD_MISSING");
        assertThat(result.comparison()).isNull();
        assertThat(result.parts()).extracting(Comparison.Part::field).containsExactly("monthly_income");
        assertThat(result.causeMembers()).containsExactly(new CauseMember("M1", "PARENT"),
            new CauseMember("M9", "HOUSEHOLD_MEMBER"));
        assertThat(result.missingFields()).containsExactly(new MissingField("monthly_income", "PARENT"),
            new MissingField("monthly_income", null), new MissingField("X.car_value", null));
        assertThat(result.linkAction()).isEqualTo(LinkAction.input());
    }

    @Test
    void onlyDirectCheckLinesCarryChecked() {
        Display display = new Display("외국인 신청 불가", "외국인은 신청할 수 없습니다", "SELF", null, null, null, null,
            null, List.of(), List.of());
        Condition checked = condition("R-15", null, "APPLY", "NEEDS_REVIEW", "DIRECT_CHECK", List.of(), display,
            "FOREIGNER");
        Condition unchecked = condition("R-16", null, "APPLY", "NEEDS_REVIEW", "DIRECT_CHECK", List.of(), display,
            "FOREIGNER");
        Condition review = condition("R-17", null, "APPLY", "NEEDS_REVIEW", "CLAUSE_UNCERTAIN", List.of(), display,
            "FOREIGNER");

        // 일반 줄의 규칙 id가 체크 목록에 있어도 checked를 주지 않는다
        List<AssessmentCondition> result = ConditionAssembler.createConditions(track(checked, unchecked, review),
            REQUEST, BASE_DATES, QuestionLinks.NONE, Set.of("R-15", "R-17"));

        assertThat(result).extracting(AssessmentCondition::checked).containsExactly(true, false, null);
        assertThat(result).extracting(AssessmentCondition::result)
            .containsOnly("NEEDS_REVIEW");
        assertThat(ConditionAssembler.createConditions(track(checked), REQUEST, BASE_DATES).getFirst().checked())
            .isFalse();
    }

    @Test
    void spouseMadeByEngineReadsAsSpouse() {
        // 배우자는 요청 members에 없고 엔진이 본인 칸 spouse_*로 만든다(-414 D3)
        assertThat(ConditionAssembler.findRelations(REQUEST))
            .containsEntry("M1", "PARENT")
            .containsEntry("SPOUSE", "SPOUSE");
        assertThat(ConditionAssembler.findRelations(null)).containsExactly(Map.entry("SPOUSE", "SPOUSE"));
    }

    @Test
    void contractStageGoesToPostApplyConditions() {
        Display display = new Display("계약자", "계약할 때까지 무주택을 유지해야 합니다", "SELF", null, null, null, null,
            null, List.of(), List.of());
        Condition apply = condition("R-1", null, "APPLY", "MET", null, List.of(), display, "HOUSING");
        Condition contract = condition("R-20", null, "CONTRACT", "MET", null, List.of(), display, "HOUSING");
        Condition moveIn = condition("R-21", null, "MOVE_IN", "MET", null, List.of(), display, null);
        Track track = track(apply, contract, moveIn);

        assertThat(ConditionAssembler.createConditions(track, REQUEST, BASE_DATES))
            .extracting(AssessmentCondition::conditionId).containsExactly("R-1");
        assertThat(ConditionAssembler.createPostApplyConditions(track)).containsExactly(
            new PostApplyCondition("R-20", "HOUSING", "계약할 때까지 무주택을 유지해야 합니다", 2),
            new PostApplyCondition("R-21", null, "계약할 때까지 무주택을 유지해야 합니다", 2));
    }

    @Test
    void tierScopeIsCommonForNow() {
        Display display = new Display("신청자", "1구간", "SELF", null, null, null, null, null, List.of(), List.of());
        Condition condition = condition("R-1", new ScopeUnit("TIER", "A"), "APPLY", "MET", null, List.of(),
            display, "INCOME");

        assertThat(ConditionAssembler.createConditions(track(condition), REQUEST, BASE_DATES).getFirst().scope())
            .isEqualTo(Scope.common());
    }

    @Test
    void rankGroupsMarkBestRank() {
        Track track = new Track("AT-1", null, "ELIGIBLE", new ScopeUnit("RANK", 3), null, List.of(),
            List.of(new ScopeUnitResult(new ScopeUnit("RANK", 2), "NEEDS_INPUT", "FIELD_MISSING"),
                new ScopeUnitResult(new ScopeUnit("RANK", 3), "ELIGIBLE", null),
                new ScopeUnitResult(new ScopeUnit("TIER", "A"), "ELIGIBLE", null)),
            List.of(), List.of(), List.of(), null, null, null, List.of());

        assertThat(ConditionAssembler.createRankGroups(track)).containsExactly(
            new RankGroup(2, "NEEDS_INPUT", false), new RankGroup(3, "ELIGIBLE", true));
    }

    @Test
    void assessmentIdRoundTripsAndRejectsBadShape() {
        AssessmentId id = new AssessmentId(1024L, "AT-M08-youth-general");

        assertThat(id.format()).isEqualTo("1024:AT-M08-youth-general");
        assertThat(AssessmentId.parse("1024:AT-M08-youth-general")).contains(id);
        assertThat(AssessmentId.parse("AT-1")).isEmpty();
        assertThat(AssessmentId.parse("x:AT-1")).isEmpty();
        assertThat(AssessmentId.parse("99999999999999999999:AT-1")).isEmpty();
    }

    private static Condition condition(String ruleId, ScopeUnit scopeUnit, String stage, String result,
        String mainReason, List<String> missingFields, Display display, String topicCode) {
        return new Condition(ruleId, topicCode, scopeUnit, null, stage, "REQUIRED", true, result,
            mainReason == null ? List.of() : List.of(mainReason), mainReason, List.of("INPUT_BASED"), null,
            List.of("C-1", "C-2"), missingFields, null, display);
    }

    private static Track track(Condition... conditions) {
        return new Track("AT-1", null, "ELIGIBLE", null, null, List.of(), List.of(), List.of(), List.of(conditions),
            List.of(), null, null, null, List.of());
    }

    private static JudgmentDetailRequest request(Member... members) {
        Person person = new Person(7, Map.of(), List.of(), List.of(), List.of(members),
            new History("NONE", List.of()), null);
        return new JudgmentDetailRequest("req-1", NOTICE_DATE, "NV-1", null, null, List.of(), List.of(), Map.of(),
            NoticeAnswers.empty(), person, null);
    }
}
