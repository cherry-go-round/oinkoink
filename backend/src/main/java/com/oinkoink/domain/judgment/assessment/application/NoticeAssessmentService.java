package com.oinkoink.domain.judgment.assessment.application;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionLinks;
import com.oinkoink.domain.judgment.additionalquestion.application.QuestionResolverFactory;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentFailureReason;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentTrack;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Freshness;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.exception.NoticeNotFoundException;
import com.oinkoink.domain.judgment.assessment.domain.AssessmentRecord;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordMapper.RecordTarget;
import com.oinkoink.domain.judgment.assessment.infrastructure.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.assessment.infrastructure.ReuseKeyCalculator;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeAnswers;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeContext;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.noticeanswer.application.MyTrackQueryRepository;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.CurrentNoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.JudgmentVersion;

/**
 * 공고 상세 「내 분석」의 판정 조회(A1)·실행(A2)(-355, 명세 A1·A2). 판정 기록 재사용·저장 규칙은 -236과 같다.
 *
 * <ul>
 *     <li>A1 {@link #getAssessment}: 판정 API를 부르지 않는다. 재사용할 기록이 없으면 {@link AssessmentNotFoundException}</li>
 *     <li>A2 {@link #createAssessment}: 재사용할 기록이 있으면 그것을, 없으면 판정 API를 동기로 불러 JUDGED만 기록한다</li>
 * </ul>
 * 회원이 없거나 온보딩을 마치지 않았으면 NOT_EVALUATED, 판정을 열지 않은 상품이면 NOT_SUPPORTED로 바로 답한다(-352, -402).
 * 사람 스냅샷은 회원 저장 프로필(B1)에서 읽는다({@link MemberProfileSnapshotService}).
 * 판정 API 호출 동안 DB 트랜잭션을 잡지 않는다.
 */
@Service
public class NoticeAssessmentService {

    /** UPDATING일 때 다시 부를 간격(-352) */
    static final int RETRY_AFTER_SECONDS = 30;

    private final NoticeTrackQueryRepository trackQueryRepository;
    private final MemberProfileSnapshotService profileSnapshots;
    private final JudgmentRequestFactory requestFactory;
    private final JudgmentClient judgmentClient;
    private final MemberProfileQueryService memberProfiles;
    private final MyTrackQueryRepository myTrackQueryRepository;
    private final AssessmentRecordMapper recordMapper;
    private final AssessmentRecordReuse recordReuse;
    private final NoticeAnswerDao noticeAnswerRepository;
    private final QuestionResolverFactory questionResolverFactory;
    private final Clock clock;

    /**
     * @param engineVersion 지금 판정 API가 쓰는 엔진 버전(Python {@code ENGINE_VERSION}과 같은 값). 재사용 판단에만 쓴다
     */
    public NoticeAssessmentService(NoticeTrackQueryRepository trackQueryRepository,
        MemberProfileSnapshotService profileSnapshots,
        JudgmentRequestFactory requestFactory, JudgmentClient judgmentClient, MemberProfileQueryService memberProfiles,
        MyTrackQueryRepository myTrackQueryRepository,
        AssessmentRecordRepository recordRepository, AssessmentRecordMapper recordMapper,
        ReuseKeyCalculator reuseKeyCalculator, NoticeAnswerDao noticeAnswerRepository,
        QuestionResolverFactory questionResolverFactory, Clock clock,
        @Value("${oinkoink.judgment.engine-version}") String engineVersion) {
        this.trackQueryRepository = trackQueryRepository;
        this.profileSnapshots = profileSnapshots;
        this.requestFactory = requestFactory;
        this.judgmentClient = judgmentClient;
        this.memberProfiles = memberProfiles;
        this.myTrackQueryRepository = myTrackQueryRepository;
        this.recordMapper = recordMapper;
        this.recordReuse = new AssessmentRecordReuse(recordRepository, recordMapper, reuseKeyCalculator, clock,
            engineVersion);
        this.noticeAnswerRepository = noticeAnswerRepository;
        this.questionResolverFactory = questionResolverFactory;
        this.clock = clock;
    }

    /**
     * A1. 재사용할 수 있는 판정 기록을 돌려준다.
     *
     * @throws NoticeNotFoundException 없는 공고
     * @throws AssessmentNotFoundException 판정할 수 있지만 지금 기준 판정 기록이 없다(A2로 판정한다)
     */
    public AssessmentResponse getAssessment(long memberId, String noticeId) {
        return switch (prepare(memberId, noticeId)) {
            case Answered answered -> AssessmentResponse.withoutResult(answered.state());
            case Ready target -> findReusableRecord(target)
                .map(record -> createJudged(target, record))
                .orElseThrow(() -> new AssessmentNotFoundException(noticeId));
        };
    }

    /**
     * A2. 재사용할 기록이 없으면 판정 API를 부른다. 판정 API 실패도 예외가 아니라 FAILED다.
     *
     * @throws NoticeNotFoundException 없는 공고
     */
    public AssessmentResponse createAssessment(long memberId, String noticeId) {
        return switch (prepare(memberId, noticeId)) {
            case Answered answered -> AssessmentResponse.withoutResult(answered.state());
            case Ready target -> judge(target);
        };
    }

    /**
     * 지금 기준 판정 기록(A22·A23 추가 질문, -309). A1과 같은 재사용 규칙으로 찾고 판정 API를 부르지 않는다.
     *
     * @throws NoticeNotFoundException 없는 공고
     */
    public CurrentAssessment findCurrentAssessment(long memberId, String noticeId) {
        return switch (prepare(memberId, noticeId)) {
            case Answered answered -> new CurrentAssessment.Unavailable(answered.state());
            case Ready target -> findReusableRecord(target)
                .<CurrentAssessment>map(record -> new CurrentAssessment.Found(target.version().noticeId(),
                    record.getNoticeVersionId(), record.getRuleRevision(), recordMapper.toResponse(record)))
                .orElseGet(CurrentAssessment.NotFound::new);
        };
    }

    private AssessmentResponse judge(Ready target) {
        Optional<AssessmentRecord> reusable = findReusableRecord(target);
        if (reusable.isPresent()) {
            return createJudged(target, reusable.get());
        }

        JudgmentDetailRequest request = target.request();
        RecordTarget recordTarget = new RecordTarget(target.member().memberId(), target.member().inputVersion(),
            target.version().noticeId(), target.version().noticeVersionId());
        return switch (judgmentClient.judgeDetail(request)) {
            case JudgmentResult.Success<JudgmentDetailResponse> success -> {
                Optional<AssessmentRecord> saved = recordReuse.save(recordTarget, request, success.response(),
                    OffsetDateTime.now(clock));
                int ruleRevision = success.response().judged() != null
                    ? success.response().judged().ruleRevision()
                    : Optional.ofNullable(target.notice().ruleRevision()).orElse(0);
                yield createResponse(target, JudgmentStatus.JUDGED, Freshness.CURRENT, null, success.response(),
                    target.version().noticeVersionId(), ruleRevision,
                    saved.map(AssessmentRecord::getAssessmentRecordId).orElse(null));
            }
            case JudgmentResult.NotReady<JudgmentDetailResponse> notReady ->
                trackQueryRepository.isAnalysisFailed(target.version().noticeVersionId())
                    ? withPreviousResult(target, JudgmentStatus.FAILED, AssessmentFailureReason.ANALYSIS_FAILED)
                    : withPreviousResult(target, JudgmentStatus.UPDATING, null);
            case JudgmentResult.NotSupported<JudgmentDetailResponse> notSupported ->
                AssessmentResponse.withoutResult(JudgmentStatus.NOT_SUPPORTED);
            // 판정 요청 실패에는 이전 결과를 대신 보이지 않는다(COM-04, -574)
            case JudgmentResult.JudgmentError<JudgmentDetailResponse> error -> requestFailed();
            case JudgmentResult.RequestFailure<JudgmentDetailResponse> failure -> requestFailed();
        };
    }

    /**
     * 판정에 필요한 값을 모은다. 판정 전에 답이 정해지면(NOT_EVALUATED·NOT_SUPPORTED) {@link Answered}다.
     * 회원이 없거나 온보딩을 마치지 않았으면 NOT_EVALUATED다(-402).
     */
    private Prepared prepare(long memberId, String noticeId) {
        CurrentNoticeVersion version = trackQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeNotFoundException(noticeId));
        Optional<JudgmentMember> member = memberProfiles.findInputVersion(memberId)
            .map(inputVersion -> new JudgmentMember(memberId, inputVersion));
        Optional<ProfileSnapshot> profile = member.flatMap(found -> profileSnapshots.findSnapshot(found.memberId()));
        if (member.isEmpty() || profile.isEmpty()) {
            return new Answered(JudgmentStatus.NOT_EVALUATED);
        }
        JudgmentVersion notice = trackQueryRepository.findJudgmentVersion(version.sourceNoticeVersionId())
            .orElseThrow(() -> new NoticeNotFoundException(noticeId));
        if (!notice.judgmentEnabled()) {
            return new Answered(JudgmentStatus.NOT_SUPPORTED);
        }
        String myTrackId = myTrackQueryRepository.findMyTrackId(member.get().memberId(), version.noticeId())
            .orElse(null);
        // 공고 전용 답은 이 공고 버전의 답만 싣는다(-309). 지워진 자녀의 답은 뺀다
        NoticeAnswers noticeAnswers = NoticeAnswerDao.toNoticeAnswers(
            noticeAnswerRepository.findAnswers(member.get().memberId(), version.noticeId(), version.noticeVersionId()),
            profile.get().members().stream().map(Member::memberId).collect(Collectors.toSet()));
        NoticeContext context = requestFactory.createNoticeContext(version.sourceNoticeVersionId(), myTrackId,
            noticeAnswers);
        JudgmentDetailRequest request = requestFactory.createDetailRequest(UUID.randomUUID().toString(),
            profile.get(), context);
        return new Ready(version, notice, member.get(), myTrackId, request);
    }

    private Optional<AssessmentRecord> findReusableRecord(Ready target) {
        return recordReuse.findReusable(target.member(), target.notice(), target.request());
    }

    private AssessmentResponse createJudged(Ready target, AssessmentRecord record) {
        return createResponse(target, JudgmentStatus.JUDGED, Freshness.CURRENT, null, recordMapper.toResponse(record),
            record.getNoticeVersionId(), record.getRuleRevision(), record.getAssessmentRecordId());
    }

    private static AssessmentResponse requestFailed() {
        return new AssessmentResponse(JudgmentStatus.FAILED, Freshness.CURRENT, null,
            AssessmentFailureReason.REQUEST_FAILED, null, List.of());
    }

    /**
     * 공고 분석·정정 반영 중(UPDATING)이거나 공고 분석에 실패하면(6.4) 이전 기준 결과를 함께 내린다.
     * 이전 기록은 {@link AssessmentRecordReuse#findPrevious}의 조건을 따르고, 없으면 결과 칸 없이 상태만이다.
     */
    private AssessmentResponse withPreviousResult(Ready target, JudgmentStatus state,
        @Nullable AssessmentFailureReason reason) {
        Integer retryAfter = state == JudgmentStatus.UPDATING ? RETRY_AFTER_SECONDS : null;
        return recordReuse.findPrevious(target.member(), target.notice())
            .map(record -> createResponse(target, state, Freshness.PREVIOUS, reason, recordMapper.toResponse(record),
                record.getNoticeVersionId(), record.getRuleRevision(), record.getAssessmentRecordId()))
            .orElseGet(() -> new AssessmentResponse(state, Freshness.CURRENT, retryAfter, reason, null, List.of()));
    }

    /**
     * 신청 구분 정보는 그 응답을 낸 공고 버전·규칙 차수에서 읽는다(이전 기록은 이전 버전).
     * 경로 식별 칸의 질문 id도 같은 응답으로 채운다(-309).
     */
    private AssessmentResponse createResponse(Ready target, JudgmentStatus state, Freshness freshness,
        @Nullable AssessmentFailureReason reason, JudgmentDetailResponse response, long noticeVersionId,
        int ruleRevision, @Nullable Long recordId) {
        QuestionLinks links = questionResolverFactory.createLinks(target.member().memberId(),
            target.version().noticeId(), noticeVersionId, ruleRevision, response);
        List<AssessmentTrack> tracks = AssessmentAssembler.createTracks(response,
            trackQueryRepository.findTracks(noticeVersionId, ruleRevision), recordId, target.myTrackId(), links);
        Integer retryAfter = state == JudgmentStatus.UPDATING ? RETRY_AFTER_SECONDS : null;
        return new AssessmentResponse(state, freshness, retryAfter, reason,
            AssessmentAssembler.chooseDefaultTrack(tracks), tracks);
    }

    private sealed interface Prepared permits Answered, Ready {
    }

    /**
     * 지금 기준 판정 기록을 찾은 결과(-309).
     */
    public sealed interface CurrentAssessment {

        /** 판정 전(NOT_EVALUATED)·판정 미지원(NOT_SUPPORTED) */
        record Unavailable(JudgmentStatus state) implements CurrentAssessment {
        }

        /** 판정할 수 있지만 지금 기준 기록이 없다(A2로 판정) */
        record NotFound() implements CurrentAssessment {
        }

        /**
         * @param noticeId 공고 DB id
         * @param noticeVersionId 기록의 공고 버전 DB id
         */
        record Found(long noticeId, long noticeVersionId, int ruleRevision, JudgmentDetailResponse response)
            implements CurrentAssessment {
        }
    }

    /**
     * 판정 없이 정해진 답(NOT_EVALUATED·NOT_SUPPORTED).
     */
    private record Answered(JudgmentStatus state) implements Prepared {
    }

    /**
     * @param myTrackId 내가 지정한 신청 구분. 지정하지 않았으면 null
     */
    private record Ready(
        CurrentNoticeVersion version,
        JudgmentVersion notice,
        JudgmentMember member,
        @Nullable String myTrackId,
        JudgmentDetailRequest request) implements Prepared {
    }
}
