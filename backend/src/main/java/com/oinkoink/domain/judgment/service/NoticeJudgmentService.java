package com.oinkoink.domain.judgment.service;

import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.client.JudgmentClient;
import com.oinkoink.domain.judgment.client.JudgmentRequestFactory;
import com.oinkoink.domain.judgment.client.JudgmentResult;
import com.oinkoink.domain.judgment.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.dto.response.JudgmentFailureReason;
import com.oinkoink.domain.judgment.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.dto.response.NoticeJudgmentResponse;
import com.oinkoink.domain.judgment.service.DevProfileStore.DevNoticeAnswers;
import com.oinkoink.domain.judgment.service.DevProfileStore.DevProfile;

/**
 * 공고 1건의 "내 판정 결과"를 만든다(-176 1차). 지금은 저장 없이 매번 판정 API에 새로 묻는다.
 *
 * <p>판정 기록 재사용(-236)은 판정 API를 부르기 전에 기록을 먼저 보고, 없을 때만 새로 판정하도록 이 흐름에 끼운다.
 */
@Service
public class NoticeJudgmentService {

    private final DevProfileStore profileStore;
    private final JudgmentRequestFactory requestFactory;
    private final JudgmentClient judgmentClient;

    public NoticeJudgmentService(DevProfileStore profileStore, JudgmentRequestFactory requestFactory,
        JudgmentClient judgmentClient) {
        this.profileStore = profileStore;
        this.requestFactory = requestFactory;
        this.judgmentClient = judgmentClient;
    }

    /**
     * 판정 상태와 상관없이 응답을 돌려준다. 판정 API 실패도 예외가 아니라 {@link JudgmentStatus#FAILED}다.
     */
    public NoticeJudgmentResponse getNoticeJudgment(String userId, String noticeVersionId) {
        Optional<DevProfile> profile = profileStore.findProfile(userId);
        if (profile.isEmpty()) {
            return NoticeJudgmentResponse.withoutResult(noticeVersionId, JudgmentStatus.NOT_EVALUATED);
        }
        DevNoticeAnswers answers = profile.get().findNoticeAnswers(noticeVersionId);
        JudgmentDetailRequest request = requestFactory.createDetailRequest(
            UUID.randomUUID().toString(),
            profile.get().toProfileSnapshot(),
            answers.toNoticeContext(noticeVersionId),
            answers.toNoticeAnswers());
        return toResponse(noticeVersionId, judgmentClient.judgeDetail(request));
    }

    private static NoticeJudgmentResponse toResponse(String noticeVersionId,
        JudgmentResult<JudgmentDetailResponse> result) {
        return switch (result) {
            case JudgmentResult.Success<JudgmentDetailResponse> success ->
                NoticeJudgmentResponse.judged(noticeVersionId, success.response());
            case JudgmentResult.NotReady<JudgmentDetailResponse> notReady ->
                NoticeJudgmentResponse.withoutResult(noticeVersionId, JudgmentStatus.UPDATING);
            case JudgmentResult.NotSupported<JudgmentDetailResponse> notSupported ->
                NoticeJudgmentResponse.withoutResult(noticeVersionId, JudgmentStatus.NOT_SUPPORTED);
            case JudgmentResult.JudgmentError<JudgmentDetailResponse> error ->
                NoticeJudgmentResponse.failed(noticeVersionId, JudgmentFailureReason.JUDGMENT_ERROR);
            case JudgmentResult.RequestFailure<JudgmentDetailResponse> failure ->
                NoticeJudgmentResponse.failed(noticeVersionId, JudgmentFailureReason.from(failure.reason()));
        };
    }

}
