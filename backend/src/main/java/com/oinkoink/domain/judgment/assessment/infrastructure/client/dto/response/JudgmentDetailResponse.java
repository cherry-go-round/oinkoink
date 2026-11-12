package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response;

import java.util.List;
import java.util.Map;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.NoticeAskField;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;

/**
 * 상세 판정 응답. status가 JUDGED가 아니면 결과 칸(notice·tracks)이 비어 있다.
 */
public record JudgmentDetailResponse(
    NoticeStatus status,
    Judged judged,
    NoticeResult notice,
    List<Track> tracks,
    List<NoticeAskField> fieldsToAsk,
    List<Applies> applies,
    Map<String, Object> trace) {
}
