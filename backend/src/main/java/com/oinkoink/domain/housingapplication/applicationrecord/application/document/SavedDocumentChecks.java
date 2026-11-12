package com.oinkoink.domain.housingapplication.applicationrecord.application.document;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckQueryRepository.Check;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentListQueryRepository.Requirement;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;

/**
 * 저장한 체크를 공고 현재 차수의 서류 요건에 붙인다(-378).
 *
 * <p>요건 id({@code DR-…})는 AI가 낸 순서로 매겨 같은 공고를 다시 분석하면 밀릴 수 있다. 그래서 다시 분석해도 같은 서류면 같은
 * {@code natural_key}(서류명·대상자·단계)로 찾고, 그 키의 행이 여러 차수에 있으면 가장 최근 차수의 행을 쓴다. 다시 분석한 뒤
 * 새로 저장한 값이 이기고, 이전 차수의 행은 그대로 남는다. 키가 겹쳐 서류 하나로 정할 수 없는 요건은 지금 차수의 행만 요건 id로
 * 찾는다. 다른 서류에 잘못 붙는 것보다 미체크로 보이는 편이 낫다.
 */
final class SavedDocumentChecks {
    private final Map<CheckKey, Check> byRequirementId = new HashMap<>();
    private final Map<CheckKey, Check> byNaturalKey = new HashMap<>();

    /**
     * @param checks 현재 판본에 저장한 체크 행
     * @param ruleRevision 지금 공개한 규칙 차수. 이보다 뒤 차수의 행은 쓰지 않는다
     */
    SavedDocumentChecks(List<Check> checks, int ruleRevision) {
        for (Check check : checks) {
            if (check.ruleRevision() == ruleRevision) {
                byRequirementId.putIfAbsent(new CheckKey(check.requirementId(), check.stage(), check.targetKey()),
                    check);
            }
            String naturalKey = check.naturalKey();
            if (naturalKey != null && check.ruleRevision() <= ruleRevision) {
                byNaturalKey.merge(new CheckKey(naturalKey, check.stage(), check.targetKey()), check,
                    (kept, other) -> other.ruleRevision() > kept.ruleRevision() ? other : kept);
            }
        }
    }

    /** 그 요건·사람의 체크. 저장한 적 없으면 null이고 미준비로 본다. */
    @Nullable Check find(Requirement requirement, DocumentTargetKey target) {
        String naturalKey = requirement.naturalKey();
        if (naturalKey == null) {
            return byRequirementId.get(new CheckKey(requirement.requirementId(), requirement.stage(), target));
        }
        return byNaturalKey.get(new CheckKey(naturalKey, requirement.stage(), target));
    }

    /**
     * @param requirement 요건 id 또는 {@code natural_key}
     */
    private record CheckKey(String requirement, DocumentStage stage, DocumentTargetKey target) {
    }
}
