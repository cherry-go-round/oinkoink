package com.oinkoink.domain.judgment.directcheck.application;

import java.util.List;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.assessment.application.AssessmentRecordLookup;
import com.oinkoink.domain.judgment.assessment.application.AssessmentRecordLookup.FoundAssessment;
import com.oinkoink.domain.judgment.assessment.application.ConditionAssembler;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentRecordNotFoundException;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.directcheck.application.dto.response.DirectCheckResponse;
import com.oinkoink.domain.judgment.directcheck.application.exception.DirectCheckNotFoundException;
import com.oinkoink.domain.judgment.directcheck.infrastructure.DirectCheckWriter;
import com.oinkoink.domain.judgment.directcheck.infrastructure.DirectCheckWriter.CheckedRule;

/**
 * 직접 확인 조건의 「해당 없음」 체크·체크 풀기(A31·A32, -665). 판정 API를 부르지 않고 판정 기록·판정 요청을 바꾸지 않는다.
 * 체크는 판정 기록의 공고 버전과 규칙 id에 묶여 같은 버전에서 규칙을 다시 뽑아도 남는다(계획서 D2).
 */
@Service
public class DirectCheckService {

    private final AssessmentRecordLookup recordLookup;
    private final DirectCheckWriter directCheckWriter;

    public DirectCheckService(AssessmentRecordLookup recordLookup, DirectCheckWriter directCheckWriter) {
        this.recordLookup = recordLookup;
        this.directCheckWriter = directCheckWriter;
    }

    /**
     * 이미 체크했으면 그대로 둔다.
     *
     * @throws AssessmentRecordNotFoundException 없는 판정 id, 본인 판정이 아님, 기록에 없는 신청 구분
     * @throws DirectCheckNotFoundException 그 신청 구분에 체크할 수 있는 직접 확인 조건이 없음
     */
    public DirectCheckResponse checkCondition(long memberId, String assessmentId, String conditionId) {
        directCheckWriter.saveCheck(findCheckedRule(memberId, assessmentId, conditionId));
        return new DirectCheckResponse(conditionId, true);
    }

    /**
     * 체크하지 않았으면 아무것도 하지 않는다.
     *
     * @throws AssessmentRecordNotFoundException 없는 판정 id, 본인 판정이 아님, 기록에 없는 신청 구분
     * @throws DirectCheckNotFoundException 그 신청 구분에 체크할 수 있는 직접 확인 조건이 없음
     */
    public DirectCheckResponse uncheckCondition(long memberId, String assessmentId, String conditionId) {
        directCheckWriter.deleteCheck(findCheckedRule(memberId, assessmentId, conditionId));
        return new DirectCheckResponse(conditionId, false);
    }

    /**
     * A3 {@code conditions[]}에 직접 확인 줄로 보이는 조건만 체크 대상이다. 계약·입주 단계 조건은 A3에서 따로 나가므로 뺀다.
     */
    private CheckedRule findCheckedRule(long memberId, String assessmentId, String conditionId) {
        FoundAssessment found = recordLookup.getAssessment(memberId, assessmentId);
        List<Condition> conditions = found.track().conditions() == null ? List.of() : found.track().conditions();
        boolean checkable = conditions.stream()
            .filter(condition -> conditionId.equals(condition.ruleId()))
            .anyMatch(condition -> !ConditionAssembler.isPostApply(condition)
                && ConditionAssembler.isDirectCheck(condition));
        if (!checkable) {
            throw new DirectCheckNotFoundException(assessmentId, conditionId);
        }
        return new CheckedRule(memberId, found.record().getNoticeVersionId(), conditionId);
    }
}
