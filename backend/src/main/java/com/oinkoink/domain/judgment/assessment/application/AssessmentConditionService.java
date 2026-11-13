package com.oinkoink.domain.judgment.assessment.application;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionResolverFactory;
import com.oinkoink.domain.judgment.assessment.application.AssessmentRecordLookup.FoundAssessment;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Comparison;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.ConditionsResponse.Basis;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentRecordNotFoundException;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BaseDate;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.Judged;
import com.oinkoink.domain.judgment.directcheck.application.DirectCheckQueryRepository;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeVersionDates;

/**
 * 선택 신청 구분의 조건별 판정(A3, -251, 명세 A3). 저장된 판정 기록만 읽고 판정 API를 부르지 않는다.
 */
@Service
public class AssessmentConditionService {

    private final AssessmentRecordLookup recordLookup;
    private final NoticeTrackQueryRepository trackQueryRepository;
    private final MemberProfileQueryService memberProfiles;
    private final QuestionResolverFactory questionResolverFactory;
    private final DirectCheckQueryRepository directCheckQueryRepository;

    public AssessmentConditionService(AssessmentRecordLookup recordLookup,
        NoticeTrackQueryRepository trackQueryRepository, MemberProfileQueryService memberProfiles,
        QuestionResolverFactory questionResolverFactory, DirectCheckQueryRepository directCheckQueryRepository) {
        this.recordLookup = recordLookup;
        this.trackQueryRepository = trackQueryRepository;
        this.memberProfiles = memberProfiles;
        this.questionResolverFactory = questionResolverFactory;
        this.directCheckQueryRepository = directCheckQueryRepository;
    }

    /**
     * 직접 확인 줄의 {@code checked}는 판정 기록의 공고 버전에서 회원이 체크한 규칙으로 채운다(-665).
     *
     * @throws AssessmentRecordNotFoundException 없는 판정 id, 본인 판정이 아님, 기록에 없는 신청 구분
     */
    public ConditionsResponse getConditions(long memberId, String assessmentId) {
        FoundAssessment found = recordLookup.getAssessment(memberId, assessmentId);
        Judged judged = found.response().judged();
        List<BaseDate> baseDates = judged == null || judged.baseDates() == null ? List.of() : judged.baseDates();
        long noticeVersionId = found.record().getNoticeVersionId();
        return new ConditionsResponse(
            found.id().format(),
            createBasis(memberId, found, judged, baseDates),
            ConditionAssembler.createRankGroups(found.track()),
            ConditionAssembler.createConditions(found.track(), found.request(), baseDates,
                questionResolverFactory.createLinks(memberId, found.record().getNoticeId(), noticeVersionId,
                    found.record().getRuleRevision(), found.response()),
                directCheckQueryRepository.findCheckedRuleIds(memberId, noticeVersionId)),
            ConditionAssembler.createPostApplyConditions(found.track()));
    }

    /**
     * 공고일·정정 여부는 판정에 쓴 공고 버전, 최신 공고일은 그 버전이 현재 버전이 아닐 때만.
     */
    private Basis createBasis(long memberId, FoundAssessment found, Judged judged, List<BaseDate> baseDates) {
        Optional<NoticeVersionDates> dates = trackQueryRepository.findVersionDates(found.record().getNoticeVersionId());
        return new Basis(
            dates.map(NoticeVersionDates::noticeDate).orElse(null),
            dates.map(NoticeVersionDates::corrected).orElse(false),
            baseDates.stream().map(date -> new Comparison.BaseDate(date.kind(), date.date())).toList(),
            judged != null && judged.usesApplyDate(),
            memberProfiles.findProfileUpdatedAt(memberId).orElse(null),
            dates.filter(version -> !version.current()).map(NoticeVersionDates::currentNoticeDate).orElse(null));
    }
}
