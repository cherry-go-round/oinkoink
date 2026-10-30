package com.oinkoink.domain.judgment.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.application.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentSummary;
import com.oinkoink.domain.judgment.application.dto.response.TrackJudgment;
import com.oinkoink.domain.judgment.domain.entity.AssessmentRecord;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentClient;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.infrastructure.client.JudgmentResult;
import com.oinkoink.domain.judgment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.infrastructure.client.dto.BatchItem;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Judged;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeContext;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordMapper.RecordTarget;
import com.oinkoink.domain.judgment.infrastructure.persistence.AssessmentRecordRepository;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentMember;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader.JudgmentNoticeVersion;
import com.oinkoink.domain.judgment.infrastructure.persistence.ReuseKeyCalculator;
import com.oinkoink.domain.judgment.infrastructure.persistence.ReuseKeyCalculator.ReuseKeySource;
import com.oinkoink.domain.judgment.infrastructure.profile.DevProfileStore;
import com.oinkoink.domain.judgment.infrastructure.profile.DevProfileStore.DevNoticeAnswers;
import com.oinkoink.domain.judgment.infrastructure.profile.DevProfileStore.DevProfile;

/**
 * 공고 1건의 "내 판정 결과"를 만든다(-176). "재판정은 읽을 때" 정책으로 판정 기록을 재사용하거나 새로 남긴다(-236).
 *
 * <ol>
 *     <li>프로필·회원이 없으면 NOT_EVALUATED, 판정을 열지 않은 상품이면 판정 API를 부르지 않고 NOT_SUPPORTED</li>
 *     <li>재사용 키가 같은 기록이 있고 재사용 시간 범위 안이면 그 기록을 쓴다</li>
 *     <li>아니면 판정 API를 부르고, JUDGED만 새 기록으로 남긴다. ERROR·요청 실패는 남기지 않는다(-249)</li>
 *     <li>NOT_READY(→ UPDATING)·실패(→ FAILED)면 같은 공고의 가장 최근 기록을 "이전 기준 결과"로 함께 내린다</li>
 * </ol>
 * 경로 칸은 02 화면 값을 붙여 내린다(-280, {@link TrackJudgmentAssembler}). 01 목록·Home용 다건 조회도 여기 있다.
 * 판정 API 호출 동안 DB 트랜잭션을 잡지 않는다. 조회·저장은 저장소 메서드마다 따로 끝난다.
 */
@Service
public class NoticeJudgmentService {

    private static final Logger log = LoggerFactory.getLogger(NoticeJudgmentService.class);

    private final DevProfileStore profileStore;
    private final JudgmentRequestFactory requestFactory;
    private final JudgmentClient judgmentClient;
    private final JudgmentTargetReader targetReader;
    private final AssessmentRecordRepository recordRepository;
    private final AssessmentRecordMapper recordMapper;
    private final ReuseKeyCalculator reuseKeyCalculator;
    private final Clock clock;
    private final String engineVersion;

    /**
     * @param engineVersion 지금 판정 API가 쓰는 엔진 버전(Python {@code ENGINE_VERSION}과 같은 값). 재사용 판단에만 쓴다
     */
    public NoticeJudgmentService(DevProfileStore profileStore, JudgmentRequestFactory requestFactory,
        JudgmentClient judgmentClient, JudgmentTargetReader targetReader, AssessmentRecordRepository recordRepository,
        AssessmentRecordMapper recordMapper, ReuseKeyCalculator reuseKeyCalculator, Clock clock,
        @Value("${oinkoink.judgment.engine-version}") String engineVersion) {
        this.profileStore = profileStore;
        this.requestFactory = requestFactory;
        this.judgmentClient = judgmentClient;
        this.targetReader = targetReader;
        this.recordRepository = recordRepository;
        this.recordMapper = recordMapper;
        this.reuseKeyCalculator = reuseKeyCalculator;
        this.clock = clock;
        this.engineVersion = engineVersion;
    }

    /**
     * 판정 상태와 상관없이 응답을 돌려준다. 판정 API 실패도 예외가 아니라 {@link JudgmentStatus#FAILED}다.
     *
     * @throws NoticeVersionNotFoundException DB에 없는 공고 버전 id
     */
    public NoticeJudgmentResponse getNoticeJudgment(String userId, String noticeVersionId) {
        Optional<DevProfile> profile = profileStore.findProfile(userId);
        Optional<JudgmentMember> member = targetReader.findMember(userId);
        if (profile.isEmpty() || member.isEmpty()) {
            return NoticeJudgmentResponse.withoutResult(noticeVersionId, JudgmentStatus.NOT_EVALUATED);
        }
        JudgmentNoticeVersion notice = targetReader.findNoticeVersion(noticeVersionId)
            .orElseThrow(() -> new NoticeVersionNotFoundException(noticeVersionId));
        if (!notice.judgmentEnabled()) {
            return NoticeJudgmentResponse.withoutResult(noticeVersionId, JudgmentStatus.NOT_SUPPORTED);
        }

        JudgmentDetailRequest request = createRequest(profile.get(), member.get(), noticeVersionId);
        Optional<AssessmentRecord> reusable = findReusableRecord(member.get(), notice, request);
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

    /**
     * 프로필 값은 개발용 프로필에서, 프로필 버전은 회원의 입력 버전에서 가져온다.
     */
    private JudgmentDetailRequest createRequest(DevProfile profile, JudgmentMember member, String noticeVersionId) {
        DevNoticeAnswers answers = profile.findNoticeAnswers(noticeVersionId);
        return requestFactory.createDetailRequest(
            UUID.randomUUID().toString(),
            createProfileSnapshot(profile, member),
            answers.toNoticeContext(noticeVersionId),
            answers.toNoticeAnswers());
    }

    private static ProfileSnapshot createProfileSnapshot(DevProfile profile, JudgmentMember member) {
        ProfileSnapshot snapshot = profile.toProfileSnapshot();
        return new ProfileSnapshot(
            Math.toIntExact(member.inputVersion()),
            snapshot.facts(),
            snapshot.unknownFields(),
            snapshot.members(),
            snapshot.history());
    }

    /**
     * 키가 같아도 원래 비교 칸을 다시 확인하고(키는 유일키가 아님), 판정을 다시 연 시각 이후 기록만,
     * 신청일 기준 기록은 오늘(서울) 판정한 것만 쓴다.
     */
    private Optional<AssessmentRecord> findReusableRecord(JudgmentMember member, JudgmentNoticeVersion notice,
        JudgmentDetailRequest request) {
        if (notice.ruleRevision() == null) {
            return Optional.empty();
        }
        String reuseKey = reuseKeyCalculator.calculate(new ReuseKeySource(member.memberId(), member.inputVersion(),
            notice.sourceNoticeVersionId(), notice.ruleRevision(), notice.schemaVersion(), engineVersion, request));
        LocalDate today = LocalDate.now(clock);
        return recordRepository.findFirstByReuseKeyOrderByAssessedAtDescAssessmentRecordIdDesc(reuseKey)
            .filter(record -> record.getMemberId() == member.memberId()
                && record.getInputVersion() == member.inputVersion()
                && record.getNoticeVersionId() == notice.noticeVersionId()
                && record.getRuleRevision() == notice.ruleRevision()
                && engineVersion.equals(record.getEngineVersion())
                && notice.schemaVersion().equals(record.getEngineSchemaVersion()))
            // 판정을 다시 연 뒤에는 그 전 기록을 쓰지 않는다(DDL judgment_enabled_at 주석)
            .filter(record -> notice.judgmentEnabledAt() == null
                || !record.getAssessedAt().isBefore(notice.judgmentEnabledAt()))
            .filter(record -> !recordMapper.readJudged(record).usesApplyDate()
                || today.equals(record.getAssessedOnKst()));
    }

    private NoticeJudgmentResponse saveJudged(RecordTarget target, String noticeVersionId,
        JudgmentDetailRequest request, JudgmentDetailResponse response) {
        OffsetDateTime assessedAt = OffsetDateTime.now(clock);
        List<TrackJudgment> tracks = TrackJudgmentAssembler.createTrackJudgments(response, request);
        Judged judged = response.judged();
        if (judged == null || response.notice() == null) {
            log.warn("판정 기록을 남기지 않음: judged 또는 공고 대표 결과가 없다. noticeVersionId={}", noticeVersionId);
            return NoticeJudgmentResponse.judged(noticeVersionId, response, tracks, assessedAt);
        }
        // 저장 키는 판정 API가 실제로 쓴 값으로 만든다. 조회 전 값과 다르면 다음 조회에서 다시 판정한다
        String reuseKey = reuseKeyCalculator.calculate(new ReuseKeySource(target.memberId(), target.inputVersion(),
            judged.noticeVersionId(), judged.ruleRevision(), judged.schemaVersion(), judged.engineVersion(), request));
        try {
            recordRepository.save(recordMapper.toRecord(target, request, response, reuseKey, assessedAt));
        } catch (DataIntegrityViolationException exception) {
            // 예: 응답의 rule_revision이 DB에 없는 분석 차수. 판정 결과는 그대로 보여 주고 기록만 남기지 않는다
            log.warn("판정 기록 저장 실패. noticeVersionId={}, ruleRevision={}", noticeVersionId,
                judged.ruleRevision(), exception);
        }
        return NoticeJudgmentResponse.judged(noticeVersionId, response, tracks, assessedAt);
    }

    /**
     * 이전 기록의 공고 버전 공고일로 "MM.DD 공고 기준"을 붙인다. 경로 칸 이름은 그 기록을 만든 요청의 세대원으로 붙인다.
     */
    private NoticeJudgmentResponse withPreviousResult(RecordTarget target, String noticeVersionId,
        JudgmentStatus status, JudgmentFailureReason reason) {
        return recordRepository
            .findFirstByMemberIdAndNoticeIdOrderByAssessedAtDescAssessmentRecordIdDesc(target.memberId(),
                target.noticeId())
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
     * 판정 기록을 재사용하거나 남기지 않는다.
     */
    public List<NoticeJudgmentSummary> findNoticeJudgmentSummaries(String userId, List<String> noticeVersionIds) {
        List<JudgmentNoticeVersion> notices = targetReader.findNoticeVersions(noticeVersionIds);
        Optional<DevProfile> profile = profileStore.findProfile(userId);
        Optional<JudgmentMember> member = targetReader.findMember(userId);
        if (profile.isEmpty() || member.isEmpty()) {
            return notices.stream()
                .map(notice -> NoticeJudgmentSummary.withoutResult(notice.sourceNoticeVersionId(),
                    JudgmentStatus.NOT_EVALUATED))
                .toList();
        }

        List<JudgmentNoticeVersion> enabled = notices.stream().filter(JudgmentNoticeVersion::judgmentEnabled).toList();
        Map<String, NoticeJudgmentSummary> judged = new HashMap<>();
        if (!enabled.isEmpty()) {
            List<NoticeContext> items = enabled.stream()
                .map(notice -> profile.get().findNoticeAnswers(notice.sourceNoticeVersionId())
                    .toNoticeContext(notice.sourceNoticeVersionId()))
                .toList();
            JudgmentBatchRequest request = requestFactory.createBatchRequest(UUID.randomUUID().toString(),
                createProfileSnapshot(profile.get(), member.get()), items);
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
