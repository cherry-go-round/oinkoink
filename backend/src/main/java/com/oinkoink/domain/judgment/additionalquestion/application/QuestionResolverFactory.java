package com.oinkoink.domain.judgment.additionalquestion.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao;
import com.oinkoink.domain.member.profile.application.HouseholdMemberService;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService.CompletedProfile;
import com.oinkoink.domain.member.profile.domain.HouseholdPerson;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;

/**
 * {@link QuestionResolver}에 필요한 값(저장 프로필·세대원 이름·공고 전용 답·공고 지역)을 모은다(-309).
 */
@Component
public class QuestionResolverFactory {

    private final QuestionCatalog questionCatalog;
    private final MemberProfileQueryService profileQuery;
    private final HouseholdMemberService householdMemberService;
    private final NoticeAnswerDao noticeAnswerRepository;
    private final NoticeTrackQueryRepository trackQueryRepository;
    private final Clock clock;

    QuestionResolverFactory(QuestionCatalog questionCatalog, MemberProfileQueryService profileQuery,
        HouseholdMemberService householdMemberService, NoticeAnswerDao noticeAnswerRepository,
        NoticeTrackQueryRepository trackQueryRepository, Clock clock) {
        this.questionCatalog = questionCatalog;
        this.profileQuery = profileQuery;
        this.householdMemberService = householdMemberService;
        this.noticeAnswerRepository = noticeAnswerRepository;
        this.trackQueryRepository = trackQueryRepository;
        this.clock = clock;
    }

    /**
     * 판정 기록(또는 방금 받은 판정 응답)의 질문 계산기. 온보딩을 마치지 않았으면 빈 결과다.
     *
     * @param noticeVersionId 판정에 쓴 공고 버전(DB id)
     */
    Optional<QuestionResolver> createResolver(long memberId, long noticeId, long noticeVersionId, int ruleRevision,
        JudgmentDetailResponse response) {
        return profileQuery.findCompletedProfile(memberId).map(profile -> new QuestionResolver(
            questionCatalog,
            profile.answers(),
            profile.persons(),
            createPersonLabels(memberId, profile),
            noticeAnswerRepository.findAnswers(memberId, noticeId, noticeVersionId),
            trackQueryRepository.findRegions(noticeVersionId, ruleRevision),
            LocalDate.now(clock),
            response));
    }

    /** 질문 ID 연결. 계산기를 만들 수 없으면 질문 없이 「정보 필요」다 */
    public QuestionLinks createLinks(long memberId, long noticeId, long noticeVersionId, int ruleRevision,
        JudgmentDetailResponse response) {
        return createResolver(memberId, noticeId, noticeVersionId, ruleRevision, response)
            .<QuestionLinks>map(resolver -> new QuestionLinks.Resolved(resolver, questionCatalog))
            .orElse(QuestionLinks.NONE);
    }

    QuestionCatalog getQuestionCatalog() {
        return questionCatalog;
    }

    // 세대원은 카드 이름(「부모 1」), 자녀는 등록 순서로 「자녀 n」
    private Map<String, String> createPersonLabels(long memberId, CompletedProfile profile) {
        Map<String, String> labels = new LinkedHashMap<>();
        householdMemberService.findHouseholdMembers(memberId).members()
            .forEach(card -> labels.put(card.memberId(), card.label()));
        List<HouseholdPerson> children = profile.persons().stream()
            .filter(person -> person.type() == HouseholdPerson.Type.CHILD)
            .toList();
        for (int i = 0; i < children.size(); i++) {
            labels.put(String.valueOf(children.get(i).personId()), "자녀 " + (i + 1));
        }
        return labels;
    }
}
