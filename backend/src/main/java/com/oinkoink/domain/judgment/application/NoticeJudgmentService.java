package com.oinkoink.domain.judgment.application;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.application.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentSummary;
import com.oinkoink.domain.judgment.application.dto.response.TrackJudgment;
import com.oinkoink.domain.judgment.application.exception.NoticeVersionNotFoundException;
import com.oinkoink.domain.judgment.domain.entity.AssessmentRecord;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.infrastructure.client.dto.BatchItem;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Member;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeAnswers;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeContext;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper.RecordTarget;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentMember;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentNoticeVersion;
import com.oinkoink.domain.judgment.infrastructure.persistence.NoticeAnswerRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.ReuseKeyCalculator;

/**
 * 공고 1건의 "내 판정 결과"를 만든다(-176). "재판정은 읽을 때" 정책으로 판정 기록을 재사용하거나 새로 남긴다(-236).
 *
 * <ol>
 *     <li>회원이 없거나 온보딩을 마치지 않았으면 NOT_EVALUATED, 판정을 열지 않은 상품이면 판정 API를 부르지 않고
 *     NOT_SUPPORTED(-402)</li>
 *     <li>재사용 키가 같은 기록이 있고 재사용 시간 범위 안이면 그 기록을 쓴다</li>
 *     <li>아니면 판정 API를 부르고, JUDGED만 새 기록으로 남긴다. ERROR·요청 실패는 남기지 않는다(-249)</li>
 *     <li>NOT_READY(→ UPDATING)·실패(→ FAILED)면 같은 공고의 가장 최근 기록을 "이전 기준 결과"로 함께 내린다</li>
 * </ol>
 * 경로 칸은 02 화면 값을 붙여 내린다(-280, {@link TrackJudgmentAssembler}). 01 목록·Home용 다건 조회도 여기 있다.
 * 단건 조회({@link #getNoticeJudgment})는 화면 API가 없고(-355가 지움) 판정 기록 재사용 회귀 테스트가 쓴다.
 * 사람 스냅샷은 회원 저장 프로필(B1)에서 읽는다({@link MemberProfileSnapshotService}, -402).
 * 판정 API 호출 동안 DB 트랜잭션을 잡지 않는다. 조회·저장은 저장소 메서드마다 따로 끝난다.
 */
@Service
public class NoticeJudgmentService {

    private final MemberProfileSnapshotService profileSnapshots;
    private final JudgmentRequestFactory requestFactory;
    private final JudgmentClient judgmentClient;
    private final JudgmentTargetReader targetReader;
    private final AssessmentRecordMapper recordMapper;
    private final AssessmentRecordReuse recordReuse;
    private final NoticeAnswerRepository noticeAnswerRepository;
    private final Clock clock;

    /**
     * @param engineVersion 지금 판정 API가 쓰는 엔진 버전(Python {@code ENGINE_VERSION}과 같은 값). 재사용 판단에만 쓴다
     */
    public NoticeJudgmentService(MemberProfileSnapshotService profileSnapshots, JudgmentRequestFactory requestFactory,
        JudgmentClient judgmentClient, JudgmentTargetReader targetReader, AssessmentRecordRepository recordRepository,
        AssessmentRecordMapper recordMapper, ReuseKeyCalculator reuseKeyCalculator,
        NoticeAnswerRepository noticeAnswerRepository, Clock clock,
        @Value("${oinkoink.judgment.engine-version}") String engineVersion) {
        this.profileSnapshots = profileSnapshots;
        this.requestFactory = requestFactory;
        this.judgmentClient = judgmentClient;
        this.targetReader = targetReader;
        this.recordMapper = recordMapper;
        this.recordReuse = new AssessmentRecordReuse(recordRepository, recordMapper, reuseKeyCalculator, clock,
            engineVersion);
        this.noticeAnswerRepository = noticeAnswerRepository;
        this.clock = clock;
    }

    /**
     * 판정 상태와 상관없이 응답을 돌려준다. 판정 API 실패도 예외가 아니라 {@link JudgmentStatus#FAILED}다.
     *
     * @throws NoticeVersionNotFoundException DB에 없는 공고 버전 id
     */
    public NoticeJudgmentResponse getNoticeJudgment(long memberId, String noticeVersionId) {
        Optional<JudgmentMember> member = targetReader.findMemberById(memberId);
        Optional<ProfileSnapshot> profile = member.flatMap(found -> profileSnapshots.findSnapshot(found.memberId()));
        if (member.isEmpty() || profile.isEmpty()) {
            return NoticeJudgmentResponse.withoutResult(noticeVersionId, JudgmentStatus.NOT_EVALUATED);
        }
        JudgmentNoticeVersion notice = targetReader.findNoticeVersion(noticeVersionId)
            .orElseThrow(() -> new NoticeVersionNotFoundException(noticeVersionId));
        if (!notice.judgmentEnabled()) {
            return NoticeJudgmentResponse.withoutResult(noticeVersionId, JudgmentStatus.NOT_SUPPORTED);
        }

        String myTrackId = targetReader.findMyTrackId(member.get().memberId(), notice.noticeId()).orElse(null);
        NoticeAnswers noticeAnswers = NoticeAnswerRepository.toNoticeAnswers(
            noticeAnswerRepository.findAnswers(member.get().memberId(), notice.noticeId(), notice.noticeVersionId()),
            listPersonIds(profile.get()));
        JudgmentDetailRequest request = requestFactory.createDetailRequest(UUID.randomUUID().toString(),
            profile.get(), requestFactory.createNoticeContext(noticeVersionId, myTrackId, noticeAnswers));
        Optional<AssessmentRecord> reusable = recordReuse.findReusable(member.get(), notice, request);
        if (reusable.isPresent()) {
            JudgmentDetailResponse reused = recordMapper.toResponse(reusable.get());
            return NoticeJudgmentResponse.judged(noticeVersionId, reused,
                TrackJudgmentAssembler.createTrackJudgments(reused, request), reusable.get().getAssessedAt());
        }

        JudgmentResult<JudgmentDetailResponse> result = judgmentClient.judgeDetail(request);
        RecordTarget target = new RecordTarget(member.get().memberId(), member.get().inputVersion(),
            notice.noticeId(), notice.noticeVersionId());
        return switch (result) {
            case JudgmentResult.Success<JudgmentDetailResponse> success ->
                saveJudged(target, noticeVersionId, request, success.response());
            case JudgmentResult.NotReady<JudgmentDetailResponse> notReady ->
                withPreviousResult(target, noticeVersionId, JudgmentStatus.UPDATING, null);
            case JudgmentResult.NotSupported<JudgmentDetailResponse> notSupported ->
                NoticeJudgmentResponse.withoutResult(noticeVersionId, JudgmentStatus.NOT_SUPPORTED);
            case JudgmentResult.JudgmentError<JudgmentDetailResponse> error ->
                withPreviousResult(target, noticeVersionId, JudgmentStatus.FAILED,
                    JudgmentFailureReason.JUDGMENT_ERROR);
            case JudgmentResult.RequestFailure<JudgmentDetailResponse> failure ->
                withPreviousResult(target, noticeVersionId, JudgmentStatus.FAILED,
                    JudgmentFailureReason.from(failure.reason()));
        };
    }

    private NoticeJudgmentResponse saveJudged(RecordTarget target, String noticeVersionId,
        JudgmentDetailRequest request, JudgmentDetailResponse response) {
        OffsetDateTime assessedAt = OffsetDateTime.now(clock);
        List<TrackJudgment> tracks = TrackJudgmentAssembler.createTrackJudgments(response, request);
        recordReuse.save(target, request, response, assessedAt);
        return NoticeJudgmentResponse.judged(noticeVersionId, response, tracks, assessedAt);
    }

    /**
     * 이전 기록의 공고 버전 공고일로 "MM.DD 공고 기준"을 붙인다. 경로 칸 이름은 그 기록을 만든 요청의 세대원으로 붙인다.
     */
    private NoticeJudgmentResponse withPreviousResult(RecordTarget target, String noticeVersionId,
        JudgmentStatus status, JudgmentFailureReason reason) {
        return recordReuse.findLatest(target.memberId(), target.noticeId())
            .map(record -> {
                JudgmentDetailResponse previous = recordMapper.toResponse(record);
                String basisLabel = targetReader.findNoticeDate(record.getNoticeVersionId())
                    .map(JudgmentPhrases::previousBasis)
                    .orElse(null);
                return NoticeJudgmentResponse.previous(noticeVersionId, status, reason, previous,
                    TrackJudgmentAssembler.createTrackJudgments(previous, recordMapper.readRequest(record)),
                    basisLabel, record.getAssessedAt());
            })
            .orElseGet(() -> reason == null
                ? NoticeJudgmentResponse.withoutResult(noticeVersionId, status)
                : NoticeJudgmentResponse.failed(noticeVersionId, reason));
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
