package com.oinkoink.domain.judgment.assessment.application;

import java.util.List;
import java.util.Objects;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.assessment.application.AssessmentRecordLookup.FoundAssessment;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentRecordNotFoundException;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.PointItem;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceService;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.domain.notice.document.application.exception.EvidenceSubjectNotFoundException;
import com.oinkoink.domain.notice.document.application.exception.InvalidEvidenceSubjectException;

/**
 * 내 판정 근거(A7, -301, 명세 A7). 판정 기록의 그 신청 구분에서 판정에 쓴 근거 조항 id를 고르고, 조항·파일 조립은 공고
 * 모듈({@link NoticeEvidenceService})이 한다. 판정 API를 부르지 않는다. 근거는 판정 기록 당시 공고 버전의 것이다.
 */
@Service
public class AssessmentEvidenceService {

    private final AssessmentRecordLookup recordLookup;
    private final NoticeEvidenceService noticeEvidenceService;

    public AssessmentEvidenceService(AssessmentRecordLookup recordLookup,
        NoticeEvidenceService noticeEvidenceService) {
        this.recordLookup = recordLookup;
        this.noticeEvidenceService = noticeEvidenceService;
    }

    /**
     * @param subjectType CONDITION·POST_APPLY_CONDITION(값은 A3 conditionId)·RANK(값 없음)·POINTS_ITEM(값은 A4 itemId
     *     = 항목 코드)
     * @throws AssessmentRecordNotFoundException 없는 판정 id, 본인 판정 아님, 기록에 없는 신청 구분
     * @throws InvalidEvidenceSubjectException 모르는 대상 종류이거나 필요한 대상 id 없음
     * @throws EvidenceSubjectNotFoundException 그 판정에 대상이 없음
     */
    public EvidencesResponse getEvidences(long memberId, String assessmentId, String subjectType,
        @Nullable String subjectId) {
        FoundAssessment found = recordLookup.getAssessment(memberId, assessmentId);
        List<String> clauseIds = findClauseIds(found.track(), subjectType, subjectId);
        return noticeEvidenceService.createEvidences(found.record().getNoticeVersionId(), clauseIds);
    }

    private static List<String> findClauseIds(Track track, String subjectType, @Nullable String subjectId) {
        if ("RANK".equals(subjectType)) {
            if (track.rank() == null) {
                throw new EvidenceSubjectNotFoundException(subjectType, "");
            }
            return orEmpty(track.rank().evidenceClauseIds());
        }
        if (!List.of("CONDITION", "POST_APPLY_CONDITION", "POINTS_ITEM").contains(subjectType)
            || subjectId == null || subjectId.isBlank()) {
            throw new InvalidEvidenceSubjectException(subjectType);
        }
        if ("POINTS_ITEM".equals(subjectType)) {
            return pointItems(track).stream()
                .filter(item -> subjectId.equals(item.itemCode()))
                .findFirst()
                .map(item -> orEmpty(item.evidenceClauseIds()))
                .orElseThrow(() -> new EvidenceSubjectNotFoundException(subjectType, subjectId));
        }
        boolean postApply = "POST_APPLY_CONDITION".equals(subjectType);
        return orEmpty(track.conditions()).stream()
            .filter(condition -> subjectId.equals(condition.ruleId()))
            .filter(condition -> ConditionAssembler.isPostApply(condition) == postApply)
            .findFirst()
            .map(Condition::evidenceClauseIds)
            .map(AssessmentEvidenceService::orEmpty)
            .orElseThrow(() -> new EvidenceSubjectNotFoundException(subjectType, subjectId));
    }

    private static List<PointItem> pointItems(Track track) {
        return track.points() == null ? List.of() : orEmpty(track.points().items());
    }

    private static <T> List<T> orEmpty(@Nullable List<T> values) {
        return values == null ? List.of() : values.stream().filter(Objects::nonNull).toList();
    }
}
