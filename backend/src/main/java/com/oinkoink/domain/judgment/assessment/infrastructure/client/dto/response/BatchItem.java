package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response;

import java.util.List;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.TrackSummary;

/**
 * 묶음 응답의 공고 한 건. 상태는 공고마다 따로다.
 */
public record BatchItem(
    String noticeVersionId,
    NoticeStatus status,
    Judged judged,
    NoticeResult notice,
    List<TrackSummary> tracksSummary) {
}
