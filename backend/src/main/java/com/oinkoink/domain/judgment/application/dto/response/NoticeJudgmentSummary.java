package com.oinkoink.domain.judgment.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeResult;
import com.oinkoink.domain.judgment.infrastructure.client.dto.TrackSummary;

/**
 * 01 목록·Home 카드용 공고 한 건의 대표 판정 결과(-280). 판정 API 묶음 요청의 결과다.
 *
 * <p>결과 칸(notice·unitCountLabel·tracksSummary)은 {@link JudgmentStatus#JUDGED}일 때만 채운다.
 * 목록·Home은 이전 기준 결과를 보이지 않는다(-249). 그래서 판정 기록을 재사용하거나 남기지 않는다.
 *
 * @param failureReason {@link JudgmentStatus#FAILED}일 때만 채운다
 * @param unitCountLabel "지원 가능 n / 전체 m". 모집단위가 하나면 null
 * @param tracksSummary 경로별 결과 요약
 */
public record NoticeJudgmentSummary(
    String noticeVersionId,
    JudgmentStatus judgmentStatus,
    @Nullable JudgmentFailureReason failureReason,
    @Nullable NoticeResult notice,
    @Nullable String unitCountLabel,
    @Nullable List<TrackSummary> tracksSummary) {

    public static NoticeJudgmentSummary judged(String noticeVersionId, NoticeResult notice,
        @Nullable List<TrackSummary> tracksSummary) {
        return new NoticeJudgmentSummary(noticeVersionId, JudgmentStatus.JUDGED, null, notice,
            unitCountLabel(notice), tracksSummary == null ? List.of() : tracksSummary);
    }

    /** "지원 가능 n / 전체 m". m이 1 이하면 null */
    static @Nullable String unitCountLabel(NoticeResult notice) {
        if (notice.totalCount() <= 1) {
            return null;
        }
        return "지원 가능 " + notice.eligibleCount() + " / 전체 " + notice.totalCount();
    }

    public static NoticeJudgmentSummary failed(String noticeVersionId, JudgmentFailureReason reason) {
        return new NoticeJudgmentSummary(noticeVersionId, JudgmentStatus.FAILED, reason, null, null, null);
    }

    /** 결과 칸이 없는 상태(NOT_EVALUATED·UPDATING·NOT_SUPPORTED) */
    public static NoticeJudgmentSummary withoutResult(String noticeVersionId, JudgmentStatus status) {
        return new NoticeJudgmentSummary(noticeVersionId, status, null, null, null, null);
    }

}
