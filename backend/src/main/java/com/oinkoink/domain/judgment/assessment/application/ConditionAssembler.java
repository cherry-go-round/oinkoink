package com.oinkoink.domain.judgment.assessment.application;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionLinks;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.CauseMember;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.MissingField;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.Scope;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse.PostApplyCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse.RankGroup;
import com.oinkoink.domain.judgment.assessment.application.dto.response.LinkAction;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BaseDate;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnitResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;

/**
 * 판정 기록의 신청 구분 결과 → 명세 A3 조건·순위 묶음·계약 단계 조건(-251). 문장은 만들지 않는다.
 */
public final class ConditionAssembler {

    /** 당첨 뒤 단계. 이 단계 조건은 신청 자격 줄이 아니라 postApplyConditions로 보낸다 */
    private static final Set<String> POST_APPLY_STAGES = Set.of("CONTRACT", "MOVE_IN");
    private static final String RANK = "RANK";
    private static final String NEEDS_INPUT = "NEEDS_INPUT";
    private static final String NEEDS_REVIEW = "NEEDS_REVIEW";
    private static final String USER_UNKNOWN = "USER_UNKNOWN";
    /** 종합에서 빠져 사용자가 공고문으로 직접 확인하는 결격 줄의 사유(-392). 「해당 없음」 체크를 받는다(-665) */
    private static final String DIRECT_CHECK = "DIRECT_CHECK";
    // 요청 세대원 표에 없는 id의 관계(-352)
    private static final String UNKNOWN_RELATION = "HOUSEHOLD_MEMBER";
    /** 엔진이 만드는 배우자의 세대원 id이자 관계 코드(-414 D3) */
    static final String SPOUSE = "SPOUSE";

    private ConditionAssembler() {
    }

    static List<AssessmentCondition> createConditions(Track track, JudgmentDetailRequest request,
        List<BaseDate> baseDates) {
        return createConditions(track, request, baseDates, QuestionLinks.NONE, Set.of());
    }

    /**
     * @param links 빠진 칸·모름 칸 → 추가 질문 id(-309)
     * @param checkedRuleIds 회원이 판정 기록의 공고 버전에서 「해당 없음」으로 체크한 규칙 id(-665). 직접 확인 줄의
     *     {@code checked}만 정한다
     */
    static List<AssessmentCondition> createConditions(Track track, JudgmentDetailRequest request,
        List<BaseDate> baseDates, QuestionLinks links, Set<String> checkedRuleIds) {
        Map<String, String> relations = findRelations(request);
        return conditions(track).stream()
            .filter(condition -> !isPostApply(condition))
            .map(condition -> createCondition(condition, relations, baseDates, links, checkedRuleIds))
            .toList();
    }

    static List<PostApplyCondition> createPostApplyConditions(Track track) {
        return conditions(track).stream()
            .filter(ConditionAssembler::isPostApply)
            .map(condition -> new PostApplyCondition(condition.ruleId(), condition.topicCode(),
                display(condition).sourceLabel(), evidenceCount(condition)))
            .toList();
    }

    /**
     * 순위 묶음(scope_units 중 RANK). 순위 값이 숫자가 아니면 뺀다.
     */
    static List<RankGroup> createRankGroups(Track track) {
        List<ScopeUnitResult> units = track.scopeUnits() == null ? List.of() : track.scopeUnits();
        return units.stream()
            .filter(unit -> unit.scopeUnit() != null && RANK.equals(unit.scopeUnit().kind()))
            .filter(unit -> toRank(unit.scopeUnit()) != null)
            .map(unit -> new RankGroup(Objects.requireNonNull(toRank(unit.scopeUnit())), unit.result(),
                isSameUnit(unit.scopeUnit(), track.bestScopeUnit())))
            .toList();
    }

    private static AssessmentCondition createCondition(Condition condition, Map<String, String> relations,
        List<BaseDate> baseDates, QuestionLinks links, Set<String> checkedRuleIds) {
        Display display = display(condition);
        LinkAction linkAction = createLinkAction(condition, links);
        @Nullable Boolean checked = isDirectCheck(condition) ? checkedRuleIds.contains(condition.ruleId()) : null;
        return new AssessmentCondition(
            condition.ruleId(),
            scope(condition.scopeUnit()),
            condition.topicCode(),
            display.subjectLabel(),
            display.sourceLabel(),
            display.target(),
            condition.result(),
            condition.mainReason(),
            ComparisonMapper.toComparison(display, baseDates),
            ComparisonMapper.toParts(display),
            causeMembers(display, relations),
            missingFields(condition, relations),
            condition.tags() == null ? List.of() : condition.tags(),
            linkAction,
            links.findCheckGuide(linkAction.questionIds()).orElse(null),
            evidenceCount(condition),
            checked);
    }

    /**
     * 입력 필요는 빠진 칸, 모름 때문의 확인 필요(USER_UNKNOWN)는 모름 칸의 질문을 연다(-309). 조건마다 근거 조항이
     * 1개 이상이라 나머지는 근거 보기다.
     */
    private static LinkAction createLinkAction(Condition condition, QuestionLinks links) {
        if (NEEDS_INPUT.equals(condition.result())) {
            return links.createInput(condition.missingFields() == null ? List.of() : condition.missingFields());
        }
        if (NEEDS_REVIEW.equals(condition.result()) && USER_UNKNOWN.equals(condition.mainReason())
            && condition.unknownFields() != null && !condition.unknownFields().isEmpty()) {
            return links.createInput(condition.unknownFields());
        }
        return LinkAction.viewEvidence();
    }

    /**
     * RANK면 순위 조건, 그 밖(범위 없음·TIER·OTHER)은 공통 조건으로 본다. 명세·FE에 TIER 칸이 아직 없다.
     */
    private static Scope scope(@Nullable ScopeUnit unit) {
        if (unit == null || !RANK.equals(unit.kind())) {
            return Scope.common();
        }
        Integer rank = toRank(unit);
        return rank == null ? Scope.common() : new Scope(RANK, rank);
    }

    private static List<CauseMember> causeMembers(Display display, Map<String, String> relations) {
        List<String> memberIds = display.memberIds() == null ? List.of() : display.memberIds();
        return memberIds.stream()
            .map(memberId -> new CauseMember(memberId, relations.getOrDefault(memberId, UNKNOWN_RELATION)))
            .toList();
    }

    /**
     * {@code M1.monthly_income}처럼 앞부분이 요청 세대원 id면 나누고, 아니면 본인 칸으로 본다(-352).
     */
    static List<MissingField> missingFields(Condition condition, Map<String, String> relations) {
        return splitMissingFields(condition.missingFields() == null ? List.of() : condition.missingFields(),
            relations);
    }

    /**
     * 판정 응답의 칸 이름 목록을 {@code {field, relation}}으로 나눈다. 조건·임대조건 해당 여부(A17)가 같이 쓴다.
     */
    static List<MissingField> splitMissingFields(List<String> fields, Map<String, String> relations) {
        return fields.stream()
            .map(field -> {
                int dot = field.indexOf('.');
                if (dot > 0 && relations.containsKey(field.substring(0, dot))) {
                    return new MissingField(field.substring(dot + 1), relations.get(field.substring(0, dot)));
                }
                return new MissingField(field, null);
            })
            .toList();
    }

    /**
     * 판정 응답의 세대원 id → 관계. 요청 세대원 표에 더해, 엔진이 본인 칸 {@code spouse_*}로 만드는 배우자
     * ({@value #SPOUSE})를 관계 SPOUSE로 둔다(-414 D3). 배우자는 요청 {@code members}에 없다.
     */
    static Map<String, String> findRelations(@Nullable JudgmentDetailRequest request) {
        Map<String, String> relations = new LinkedHashMap<>();
        if (request != null && request.person() != null && request.person().members() != null) {
            for (Member member : request.person().members()) {
                if (member.memberId() != null && member.relation() != null) {
                    relations.put(member.memberId(), member.relation());
                }
            }
        }
        relations.putIfAbsent(SPOUSE, SPOUSE);
        return relations;
    }

    public static boolean isPostApply(Condition condition) {
        return POST_APPLY_STAGES.contains(condition.stage());
    }

    /**
     * 직접 확인 줄인지. 판정 응답의 대표 사유가 {@value #DIRECT_CHECK}면 그렇다. A3 {@code checked}와 체크 저장(A31·A32)이
     * 같은 기준을 쓴다.
     */
    public static boolean isDirectCheck(Condition condition) {
        return DIRECT_CHECK.equals(condition.mainReason());
    }

    private static Display display(Condition condition) {
        // 계약상 항상 온다. 없으면 원문 표시를 비운 재료로 본다
        return condition.display() != null
            ? condition.display()
            : new Display("", "", "SELF", null, null, null, null, null, List.of(), List.of());
    }

    private static int evidenceCount(Condition condition) {
        return condition.evidenceClauseIds() == null ? 0 : condition.evidenceClauseIds().size();
    }

    private static List<Condition> conditions(Track track) {
        return track.conditions() == null ? List.of() : track.conditions();
    }

    private static @Nullable Integer toRank(ScopeUnit unit) {
        return unit.value() instanceof Number number ? number.intValue() : null;
    }

    private static boolean isSameUnit(ScopeUnit unit, @Nullable ScopeUnit best) {
        return best != null && Objects.equals(unit.kind(), best.kind()) && Objects.equals(toRank(unit), toRank(best));
    }
}
