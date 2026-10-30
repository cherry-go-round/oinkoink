package com.oinkoink.domain.judgment.dto.response;

import java.util.List;

import com.oinkoink.domain.judgment.dto.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.dto.NoticeAskField;
import com.oinkoink.domain.judgment.dto.NoticeResult;

/**
 * 공고 1건의 "내 판정 결과" 응답(-176).
 *
 * <p>판정 결과 칸(notice·tracks·fieldsToAsk)은 {@link JudgmentStatus#JUDGED}일 때만 채운다.
 * 실패·미지원·분석 중에 결과 칸이 비어 있어야 화면이 "지원 불가"를 띄우지 않는다.
 *
 * @param notice 공고 대표 결과와 "지원 가능 n / 전체 m"
 * @param tracks 신청 경로별 결과
 * @param fieldsToAsk 공고 단위로 묶은 물을 칸
 * @param failureReason {@link JudgmentStatus#FAILED}일 때만 채운다
 */
public record NoticeJudgmentResponse(
    String noticeVersionId,
    JudgmentStatus judgmentStatus,
    JudgmentFailureReason failureReason,
    NoticeResult notice,
    List<TrackJudgment> tracks,
    List<NoticeAskField> fieldsToAsk) {

    public static NoticeJudgmentResponse judged(String noticeVersionId, JudgmentDetailResponse response) {
        List<TrackJudgment> tracks = response.tracks() == null
            ? List.of()
            : response.tracks().stream().map(TrackJudgment::from).toList();
        List<NoticeAskField> fieldsToAsk = response.fieldsToAsk() == null ? List.of() : response.fieldsToAsk();
        return new NoticeJudgmentResponse(noticeVersionId, JudgmentStatus.JUDGED, null, response.notice(), tracks,
            fieldsToAsk);
    }

    public static NoticeJudgmentResponse failed(String noticeVersionId, JudgmentFailureReason reason) {
        return new NoticeJudgmentResponse(noticeVersionId, JudgmentStatus.FAILED, reason, null, null, null);
    }

    /** 결과 칸이 없는 상태(NOT_EVALUATED·UPDATING·NOT_SUPPORTED) */
    public static NoticeJudgmentResponse withoutResult(String noticeVersionId, JudgmentStatus status) {
        return new NoticeJudgmentResponse(noticeVersionId, status, null, null, null, null);
    }

}
