package com.oinkoink.domain.judgment.assessment.application;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionResolverFactory;
import com.oinkoink.domain.judgment.assessment.application.AssessmentRecordLookup.FoundAssessment;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentRecordNotFoundException;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.PointsRule;

/**
 * 선택 신청 구분의 예상 순위·가점(A4, -356·-275, 명세 A4). 저장된 판정 기록만 읽고 판정 API를 부르지 않는다.
 *
 * <p>가점 증빙 서류 이름은 판정 기록 당시 공고 버전·규칙 차수의 서류 요건에서 읽는다.
 */
@Service
public class AssessmentRankingService {

    private final AssessmentRecordLookup recordLookup;
    private final NoticeTrackQueryRepository trackQueryRepository;
    private final QuestionResolverFactory questionResolverFactory;

    public AssessmentRankingService(AssessmentRecordLookup recordLookup,
        NoticeTrackQueryRepository trackQueryRepository, QuestionResolverFactory questionResolverFactory) {
        this.recordLookup = recordLookup;
        this.trackQueryRepository = trackQueryRepository;
        this.questionResolverFactory = questionResolverFactory;
    }

    /**
     * @throws AssessmentRecordNotFoundException 없는 판정 id, 본인 판정이 아님, 기록에 없는 신청 구분
     */
    public RankingResponse getRanking(long memberId, String assessmentId) {
        FoundAssessment found = recordLookup.getAssessment(memberId, assessmentId);
        List<String> proofDocIds = PointsAssembler.listProofDocIds(found.track());
        Map<String, String> docLabels = proofDocIds.isEmpty() ? Map.of()
            : trackQueryRepository.findDocRequirementLabels(found.record().getNoticeVersionId(),
                found.record().getRuleRevision(), proofDocIds);
        Map<String, PointsRule> pointsRules = trackQueryRepository.findPointsRules(found.record().getNoticeVersionId(),
            found.record().getRuleRevision(), PointsAssembler.listRuleIds(found.track())).stream()
            .collect(Collectors.toMap(PointsRule::ruleId, Function.identity(), (first, _) -> first));
        return new RankingResponse(found.id().format(),
            RankingAssembler.createRank(found.track(), found.request()),
            PointsAssembler.createPoints(found.track(), found.request(), docLabels, pointsRules,
                questionResolverFactory.createLinks(memberId, found.record().getNoticeId(),
                    found.record().getNoticeVersionId(), found.record().getRuleRevision(), found.response())));
    }
}
