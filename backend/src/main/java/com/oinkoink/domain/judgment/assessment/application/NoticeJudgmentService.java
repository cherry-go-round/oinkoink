package com.oinkoink.domain.judgment.assessment.application;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeContext;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BatchItem;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.NoticeResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.TrackSummary;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackQueryRepository;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.JudgmentVersion;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort;

/**
 * 공고 목록(A11·A13)용 공고 여러 건의 대표 판정 결과(-280). 공고 모듈의 계약 {@link NoticeJudgmentPort}를 구현한다.
 * 공고 1건의 판정은 A1·A2({@link NoticeAssessmentService})다.
 *
 * <p>회원이 없거나 온보딩을 마치지 않았으면 NOT_EVALUATED, 판정을 열지 않은 상품이면 판정 API를 부르지 않고
 * NOT_SUPPORTED다(-402). 사람 스냅샷은 회원 저장 프로필(B1)에서 읽는다({@link MemberProfileSnapshotService}).
 */
@Service
public class NoticeJudgmentService implements NoticeJudgmentPort {

    private final MemberProfileSnapshotService profileSnapshots;
    private final JudgmentRequestFactory requestFactory;
    private final JudgmentClient judgmentClient;
    private final NoticeTrackQueryRepository trackQueryRepository;
    private final MemberProfileQueryService memberProfiles;
    private final MyTrackQueryRepository myTrackQueryRepository;
    private final NoticeAnswerDao noticeAnswerRepository;

    public NoticeJudgmentService(MemberProfileSnapshotService profileSnapshots, JudgmentRequestFactory requestFactory,
        JudgmentClient judgmentClient, NoticeTrackQueryRepository trackQueryRepository,
        MemberProfileQueryService memberProfiles, MyTrackQueryRepository myTrackQueryRepository,
        NoticeAnswerDao noticeAnswerRepository) {
        this.profileSnapshots = profileSnapshots;
        this.requestFactory = requestFactory;
        this.judgmentClient = judgmentClient;
        this.trackQueryRepository = trackQueryRepository;
        this.memberProfiles = memberProfiles;
        this.myTrackQueryRepository = myTrackQueryRepository;
        this.noticeAnswerRepository = noticeAnswerRepository;
    }

    /**
     * 공고 목록(A11·A13)용 공고 여러 건의 대표 결과(-280). 받은 id 순서대로 돌려주고, DB에 없는 공고 버전은 뺀다.
     *
     * <p>판정을 연 공고만 판정 API 묶음 요청 한 번으로 보낸다(100건 나눔·시간 초과·재시도는 {@link JudgmentClient}).
     * 실패한 공고만 결과 칸 없이 {@link Status#FAILED}다. 목록은 이전 기준 결과를 보이지 않으므로(-249)
     * 판정 기록을 재사용하거나 남기지 않는다. 사람 스냅샷·내 신청 구분은 A1·A2와 같은 출처다(-402).
     *
     * @param memberId 토큰의 회원 id. 외부 요청의 프로필 키는 받지 않는다
     */
    @Override
    public List<Judgment> findJudgments(long memberId, List<String> noticeVersionIds) {
        List<JudgmentVersion> notices = trackQueryRepository.findJudgmentVersions(noticeVersionIds);
        Optional<JudgmentMember> member = memberProfiles.findInputVersion(memberId)
            .map(inputVersion -> new JudgmentMember(memberId, inputVersion));
        Optional<ProfileSnapshot> profile = member.flatMap(found -> profileSnapshots.findSnapshot(found.memberId()));
        if (member.isEmpty() || profile.isEmpty()) {
            return notices.stream()
                .map(notice -> Judgment.withoutResult(notice.sourceNoticeVersionId(), Status.NOT_EVALUATED))
                .toList();
        }

        List<JudgmentVersion> enabled = notices.stream().filter(JudgmentVersion::judgmentEnabled).toList();
        Map<String, Judgment> judged = new HashMap<>();
        if (!enabled.isEmpty()) {
            Map<Long, String> myTrackIds = myTrackQueryRepository.findMyTrackIds(member.get().memberId(),
                enabled.stream().map(JudgmentVersion::noticeId).distinct().toList());
            Set<String> personIds = listPersonIds(profile.get());
            List<NoticeContext> items = enabled.stream()
                .map(notice -> requestFactory.createNoticeContext(notice.sourceNoticeVersionId(),
                    myTrackIds.get(notice.noticeId()), NoticeAnswerDao.toNoticeAnswers(
                        noticeAnswerRepository.findAnswers(member.get().memberId(), notice.noticeId(),
                            notice.noticeVersionId()), personIds)))
                .toList();
            JudgmentBatchRequest request = requestFactory.createBatchRequest(UUID.randomUUID().toString(),
                profile.get(), items);
            List<JudgmentResult<BatchItem>> results = judgmentClient.judgeBatch(request);
            for (int i = 0; i < enabled.size(); i++) {
                String id = enabled.get(i).sourceNoticeVersionId();
                judged.put(id, toJudgment(id, results.get(i)));
            }
        }
        return notices.stream()
            .map(notice -> judged.getOrDefault(notice.sourceNoticeVersionId(),
                Judgment.withoutResult(notice.sourceNoticeVersionId(), Status.NOT_SUPPORTED)))
            .toList();
    }

    private static Set<String> listPersonIds(ProfileSnapshot profile) {
        return profile.members().stream().map(Member::memberId).collect(Collectors.toSet());
    }

    private static Judgment toJudgment(String noticeVersionId, JudgmentResult<BatchItem> result) {
        return switch (result) {
            case JudgmentResult.Success<BatchItem> success -> judged(noticeVersionId, success.response());
            case JudgmentResult.NotReady<BatchItem> notReady ->
                Judgment.withoutResult(noticeVersionId, Status.UPDATING);
            case JudgmentResult.NotSupported<BatchItem> notSupported ->
                Judgment.withoutResult(noticeVersionId, Status.NOT_SUPPORTED);
            case JudgmentResult.JudgmentError<BatchItem> error ->
                Judgment.withoutResult(noticeVersionId, Status.FAILED);
            case JudgmentResult.RequestFailure<BatchItem> failure ->
                Judgment.withoutResult(noticeVersionId, Status.FAILED);
        };
    }

    /** 경로 요약이 없는 응답은 빈 목록으로 본다. */
    private static Judgment judged(String noticeVersionId, BatchItem item) {
        List<TrackSummary> tracks = item.tracksSummary() == null ? List.of() : item.tracksSummary();
        NoticeResult notice = item.notice();
        Outcome outcome = notice == null ? null : new Outcome(notice.result(), notice.eligibleCount(),
            notice.totalCount(), bestRank(tracks, notice.bestApplyTrackId()));
        List<TrackIdentity> identities = tracks.stream()
            .map(track -> new TrackIdentity(track.applyTrackId(), track.idStatus()))
            .toList();
        return new Judgment(noticeVersionId, Status.JUDGED, outcome, identities);
    }

    /** 대표 경로의 가장 좋은 범위 단위가 순위({@code RANK})이고 값이 숫자일 때만 순위다. */
    private static @Nullable Integer bestRank(List<TrackSummary> tracks, String bestApplyTrackId) {
        return tracks.stream().filter(track -> track.applyTrackId().equals(bestApplyTrackId))
            .map(TrackSummary::bestScopeUnit).filter(Objects::nonNull)
            .filter(unit -> "RANK".equals(unit.kind())).map(ScopeUnit::value)
            .filter(Number.class::isInstance).map(value -> ((Number)value).intValue()).findFirst().orElse(null);
    }

}
