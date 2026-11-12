package com.oinkoink.domain.housingapplication.applicationrecord.application.document;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssueCriteria;

/** 서류 체크가 읽는 공고 요건·세대원과, 서류 목록·진행률이 읽는 현재 체크 값. */
public interface DocumentCheckQueryRepository {
    /** 신청 기록이 연결된 공고의 현재 판본·현재 규칙 차수에서 찾는다. 직접 입력 기록이면 비어 있다. */
    Optional<Requirement> findRequirement(long applicationId, String requirementId, DocumentStage stage);

    boolean existsHouseholdPerson(long memberId, long personId);

    /**
     * 현재 공고 판본의 체크 값. 같은 판본의 다른 규칙 차수(다시 분석하기 전)에 저장한 행도 현재 항목 여부와 상관없이 담는다.
     * 저장 순서대로.
     * 저장한 적 없는 항목은 없고, 미준비로 본다. 본인 기록인지는 호출자가 확인한다.
     */
    List<Check> findChecks(long applicationId);

    /**
     * @param docRequirementId 서류 요건의 내부 id
     * @param myMyAvailable 공고 서류표에 MyMy 대체 가능으로 표시됐는지
     */
    record Requirement(long docRequirementId, boolean myMyAvailable, IssueCriteria issueCriteria) { }

    /**
     * 저장한 체크 한 행.
     *
     * @param requirementId 저장할 때의 서류 요건 id. 다시 분석하면 같은 서류라도 바뀔 수 있다
     * @param needsReconfirmation 공고 정정으로 다시 확인해야 하는지
     * @param ruleRevision 저장할 때의 규칙 차수
     * @param naturalKey 저장할 때 요건의 {@code natural_key}(서류명·대상자·단계). 다시 분석해도 같은 서류면 같다.
     *     그 차수에 같은 키의 요건이 또 있어 서류 하나로 정할 수 없으면 null
     */
    record Check(
        String requirementId,
        DocumentStage stage,
        DocumentTargetKey targetKey,
        DocumentCheckState state,
        @Nullable LocalDate issuedOn,
        boolean needsReconfirmation,
        int ruleRevision,
        @Nullable String naturalKey) {
    }
}
