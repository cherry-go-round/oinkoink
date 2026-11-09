package com.oinkoink.domain.judgment.application;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.application.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentSummary;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.infrastructure.client.dto.BatchItem;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Member;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeContext;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentMember;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentNoticeVersion;
import com.oinkoink.domain.judgment.infrastructure.persistence.NoticeAnswerRepository;

/**
 * 01 목록·Home용 공고 여러 건의 대표 판정 결과(-280). 공고 1건의 판정은 A1·A2({@link NoticeAssessmentService})다.
 *
 * <p>회원이 없거나 온보딩을 마치지 않았으면 NOT_EVALUATED, 판정을 열지 않은 상품이면 판정 API를 부르지 않고
 * NOT_SUPPORTED다(-402). 사람 스냅샷은 회원 저장 프로필(B1)에서 읽는다({@link MemberProfileSnapshotService}).
 */
@Service
public class NoticeJudgmentService {

    private final MemberProfileSnapshotService profileSnapshots;
    private final JudgmentRequestFactory requestFactory;
    private final JudgmentClient judgmentClient;
    private final JudgmentTargetReader targetReader;
    private final NoticeAnswerRepository noticeAnswerRepository;

    public NoticeJudgmentService(MemberProfileSnapshotService profileSnapshots, JudgmentRequestFactory requestFactory,
        JudgmentClient judgmentClient, JudgmentTargetReader targetReader,
        NoticeAnswerRepository noticeAnswerRepository) {
        this.profileSnapshots = profileSnapshots;
        this.requestFactory = requestFactory;
        this.judgmentClient = judgmentClient;
        this.targetReader = targetReader;
        this.noticeAnswerRepository = noticeAnswerRepository;
    }

    /**
     * 01 목록·Home용 공고 여러 건의 대표 결과(-280). 받은 id 순서대로 돌려주고, DB에 없는 공고 버전은 뺀다.
     *
     * <p>판정을 연 공고만 판정 API 묶음 요청 한 번으로 보낸다(100건 나눔·시간 초과·재시도는 {@link JudgmentClient}).
     * 실패한 공고만 결과 칸 없이 {@link JudgmentStatus#FAILED}다. 목록·Home은 이전 기준 결과를 보이지 않으므로(-249)
     * 판정 기록을 재사용하거나 남기지 않는다. 사람 스냅샷·내 신청 구분은 A1·A2와 같은 출처다(-402).
     *
     * @param memberId 토큰의 회원 id. 외부 요청의 프로필 키는 받지 않는다
     */
    public List<NoticeJudgmentSummary> findNoticeJudgmentSummaries(long memberId, List<String> noticeVersionIds) {
        List<JudgmentNoticeVersion> notices = targetReader.findNoticeVersions(noticeVersionIds);
        Optional<JudgmentMember> member = targetReader.findMemberById(memberId);
        Optional<ProfileSnapshot> profile = member.flatMap(found -> profileSnapshots.findSnapshot(found.memberId()));
        if (member.isEmpty() || profile.isEmpty()) {
            return notices.stream()
                .map(notice -> NoticeJudgmentSummary.withoutResult(notice.sourceNoticeVersionId(),
                    JudgmentStatus.NOT_EVALUATED))
                .toList();
        }

        List<JudgmentNoticeVersion> enabled = notices.stream().filter(JudgmentNoticeVersion::judgmentEnabled).toList();
        Map<String, NoticeJudgmentSummary> judged = new HashMap<>();
        if (!enabled.isEmpty()) {
            Map<Long, String> myTrackIds = targetReader.findMyTrackIds(member.get().memberId(),
                enabled.stream().map(JudgmentNoticeVersion::noticeId).distinct().toList());
            Set<String> personIds = listPersonIds(profile.get());
            List<NoticeContext> items = enabled.stream()
                .map(notice -> requestFactory.createNoticeContext(notice.sourceNoticeVersionId(),
                    myTrackIds.get(notice.noticeId()), NoticeAnswerRepository.toNoticeAnswers(
                        noticeAnswerRepository.findAnswers(member.get().memberId(), notice.noticeId(),
                            notice.noticeVersionId()), personIds)))
                .toList();
            JudgmentBatchRequest request = requestFactory.createBatchRequest(UUID.randomUUID().toString(),
                profile.get(), items);
            List<JudgmentResult<BatchItem>> results = judgmentClient.judgeBatch(request);
            for (int i = 0; i < enabled.size(); i++) {
                String id = enabled.get(i).sourceNoticeVersionId();
                judged.put(id, toSummary(id, results.get(i)));
            }
        }
        return notices.stream()
            .map(notice -> judged.getOrDefault(notice.sourceNoticeVersionId(),
                NoticeJudgmentSummary.withoutResult(notice.sourceNoticeVersionId(), JudgmentStatus.NOT_SUPPORTED)))
            .toList();
    }

    private static Set<String> listPersonIds(ProfileSnapshot profile) {
        return profile.members().stream().map(Member::memberId).collect(Collectors.toSet());
    }

    private static NoticeJudgmentSummary toSummary(String noticeVersionId, JudgmentResult<BatchItem> result) {
        return switch (result) {
            case JudgmentResult.Success<BatchItem> success ->
                NoticeJudgmentSummary.judged(noticeVersionId, success.response().notice(),
                    success.response().tracksSummary());
            case JudgmentResult.NotReady<BatchItem> notReady ->
                NoticeJudgmentSummary.withoutResult(noticeVersionId, JudgmentStatus.UPDATING);
            case JudgmentResult.NotSupported<BatchItem> notSupported ->
                NoticeJudgmentSummary.withoutResult(noticeVersionId, JudgmentStatus.NOT_SUPPORTED);
            case JudgmentResult.JudgmentError<BatchItem> error ->
                NoticeJudgmentSummary.failed(noticeVersionId, JudgmentFailureReason.JUDGMENT_ERROR);
            case JudgmentResult.RequestFailure<BatchItem> failure ->
                NoticeJudgmentSummary.failed(noticeVersionId, JudgmentFailureReason.from(failure.reason()));
        };
    }

}
