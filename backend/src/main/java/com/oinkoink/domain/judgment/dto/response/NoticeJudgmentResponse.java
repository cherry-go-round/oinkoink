package com.oinkoink.domain.judgment.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import com.oinkoink.domain.judgment.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.dto.NoticeAskField;
import com.oinkoink.domain.judgment.dto.NoticeResult;

/**
 * 공고 1건의 "내 판정 결과" 응답(-176, -236).
 *
 * <p>판정 결과 칸(notice·tracks·fieldsToAsk)은 {@link JudgmentStatus#JUDGED}이거나, {@link JudgmentStatus#UPDATING}·
 * {@link JudgmentStatus#FAILED}인데 이전 판정 기록이 있을 때만 채운다(이때 {@code previousResult = true}).
 * 그 밖의 실패·미지원·분석 중에 결과 칸이 비어 있어야 화면이 "지원 불가"를 띄우지 않는다.
 *
 * @param failureReason {@link JudgmentStatus#FAILED}일 때만 채운다
 * @param notice 공고 대표 결과와 "지원 가능 n / 전체 m"
 * @param tracks 신청 경로별 결과
 * @param fieldsToAsk 공고 단위로 묶은 물을 칸
 * @param previousResult 결과 칸이 지금 기준이 아니라 이전 기준 결과면 true. 화면은 흐리게 표시한다
 * @param judgedAt 결과 칸을 계산한 시각. 결과 칸이 없으면 null
 * @param usesApplyDate 신청일(오늘) 기준 규칙으로 판정했으면 true("오늘 신청 기준"). 결과 칸이 없으면 null
 */
public record NoticeJudgmentResponse(
    String noticeVersionId,
    JudgmentStatus judgmentStatus,
    JudgmentFailureReason failureReason,
    NoticeResult notice,
    List<TrackJudgment> tracks,
    List<NoticeAskField> fieldsToAsk,
    boolean previousResult,
    OffsetDateTime judgedAt,
    Boolean usesApplyDate) {

    public static NoticeJudgmentResponse judged(String noticeVersionId, JudgmentDetailResponse response,
        OffsetDateTime judgedAt) {
        return withResult(noticeVersionId, JudgmentStatus.JUDGED, null, response, false, judgedAt);
    }

    /**
     * 지금 판정하지 못해(UPDATING·FAILED) 이전 판정 기록을 함께 내린다.
     */
    public static NoticeJudgmentResponse previous(String noticeVersionId, JudgmentStatus status,
        JudgmentFailureReason reason, JudgmentDetailResponse previous, OffsetDateTime judgedAt) {
        return withResult(noticeVersionId, status, reason, previous, true, judgedAt);
    }

    public static NoticeJudgmentResponse failed(String noticeVersionId, JudgmentFailureReason reason) {
        return new NoticeJudgmentResponse(noticeVersionId, JudgmentStatus.FAILED, reason, null, null, null, false,
            null, null);
    }

    /** 결과 칸이 없는 상태(NOT_EVALUATED·UPDATING·NOT_SUPPORTED) */
    public static NoticeJudgmentResponse withoutResult(String noticeVersionId, JudgmentStatus status) {
        return new NoticeJudgmentResponse(noticeVersionId, status, null, null, null, null, false, null, null);
    }

    private static NoticeJudgmentResponse withResult(String noticeVersionId, JudgmentStatus status,
        JudgmentFailureReason reason, JudgmentDetailResponse response, boolean previousResult,
        OffsetDateTime judgedAt) {
        List<TrackJudgment> tracks = response.tracks() == null
            ? List.of()
            : response.tracks().stream().map(TrackJudgment::from).toList();
        List<NoticeAskField> fieldsToAsk = response.fieldsToAsk() == null ? List.of() : response.fieldsToAsk();
        Boolean usesApplyDate = response.judged() == null ? null : response.judged().usesApplyDate();
        return new NoticeJudgmentResponse(noticeVersionId, status, reason, response.notice(), tracks, fieldsToAsk,
            previousResult, judgedAt, usesApplyDate);
    }

}
