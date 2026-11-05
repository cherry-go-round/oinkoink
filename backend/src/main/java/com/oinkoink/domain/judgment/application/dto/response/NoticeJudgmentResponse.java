package com.oinkoink.domain.judgment.application.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeAskField;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeResult;

/**
 * 공고 1건의 "내 판정 결과" 응답(-176, -236, -280).
 *
 * <p>판정 결과 칸(notice·unitCountLabel·tracks·fieldsToAsk)은 {@link JudgmentStatus#JUDGED}이거나,
 * {@link JudgmentStatus#UPDATING}·{@link JudgmentStatus#FAILED}인데 이전 판정 기록이 있을 때만 채운다
 * (이때 {@code previousResult = true}). 그 밖의 실패·미지원·분석 중에 결과 칸이 비어 있어야 화면이 "지원 불가"를 띄우지 않는다.
 *
 * @param failureReason {@link JudgmentStatus#FAILED}일 때만 채운다
 * @param notice 공고 대표 결과와 "지원 가능 n / 전체 m"의 숫자
 * @param unitCountLabel "지원 가능 n / 전체 m". 모집단위가 하나면 null(화면에서 생략)
 * @param tracks 신청 경로별 결과와 화면 값
 * @param fieldsToAsk 공고 단위로 묶은 물을 칸
 * @param previousResult 결과 칸이 지금 기준이 아니라 이전 기준 결과면 true. 화면은 흐리게 표시한다
 * @param previousBasisLabel 이전 기준 결과의 "MM.DD 공고 기준". 그 공고 버전의 공고일을 모르면 null
 * @param judgedAt 결과 칸을 계산한 시각. 결과 칸이 없으면 null
 * @param usesApplyDate 신청일(오늘) 기준 규칙으로 판정했으면 true("오늘 신청 기준"). 결과 칸이 없으면 null
 */
public record NoticeJudgmentResponse(
    String noticeVersionId,
    JudgmentStatus judgmentStatus,
    @Nullable JudgmentFailureReason failureReason,
    @Nullable NoticeResult notice,
    @Nullable String unitCountLabel,
    @Nullable List<TrackJudgment> tracks,
    @Nullable List<NoticeAskField> fieldsToAsk,
    boolean previousResult,
    @Nullable String previousBasisLabel,
    @Nullable OffsetDateTime judgedAt,
    @Nullable Boolean usesApplyDate) {

    /**
     * @param tracks {@code response}의 경로 칸을 화면 값으로 바꾼 것
     */
    public static NoticeJudgmentResponse judged(String noticeVersionId, JudgmentDetailResponse response,
        List<TrackJudgment> tracks, OffsetDateTime judgedAt) {
        return withResult(noticeVersionId, JudgmentStatus.JUDGED, null, response, tracks, null, judgedAt);
    }

    /**
     * 지금 판정하지 못해(UPDATING·FAILED) 이전 판정 기록을 함께 내린다.
     */
    public static NoticeJudgmentResponse previous(String noticeVersionId, JudgmentStatus status,
        @Nullable JudgmentFailureReason reason, JudgmentDetailResponse previous, List<TrackJudgment> tracks,
        @Nullable String previousBasisLabel, OffsetDateTime judgedAt) {
        return withResult(noticeVersionId, status, reason, previous, tracks, previousBasisLabel, judgedAt);
    }

    public static NoticeJudgmentResponse failed(String noticeVersionId, JudgmentFailureReason reason) {
        return new NoticeJudgmentResponse(noticeVersionId, JudgmentStatus.FAILED, reason, null, null, null, null,
            false, null, null, null);
    }

    /** 결과 칸이 없는 상태(NOT_EVALUATED·UPDATING·NOT_SUPPORTED) */
    public static NoticeJudgmentResponse withoutResult(String noticeVersionId, JudgmentStatus status) {
        return new NoticeJudgmentResponse(noticeVersionId, status, null, null, null, null, null, false, null, null,
            null);
    }

    private static NoticeJudgmentResponse withResult(String noticeVersionId, JudgmentStatus status,
        @Nullable JudgmentFailureReason reason, JudgmentDetailResponse response, List<TrackJudgment> tracks,
        @Nullable String previousBasisLabel, OffsetDateTime judgedAt) {
        List<NoticeAskField> fieldsToAsk = response.fieldsToAsk() == null ? List.of() : response.fieldsToAsk();
        Boolean usesApplyDate = response.judged() == null ? null : response.judged().usesApplyDate();
        boolean previousResult = status != JudgmentStatus.JUDGED;
        return new NoticeJudgmentResponse(noticeVersionId, status, reason, response.notice(),
            unitCountLabel(response.notice()), tracks, fieldsToAsk, previousResult, previousBasisLabel, judgedAt,
            usesApplyDate);
    }

    /** "지원 가능 n / 전체 m". m이 1 이하면 null */
    public static @Nullable String unitCountLabel(@Nullable NoticeResult notice) {
        if (notice == null || notice.totalCount() <= 1) {
            return null;
        }
        return "지원 가능 " + notice.eligibleCount() + " / 전체 " + notice.totalCount();
    }

}
