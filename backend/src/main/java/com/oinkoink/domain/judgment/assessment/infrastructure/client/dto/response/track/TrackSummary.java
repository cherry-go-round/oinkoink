package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track;

import org.jspecify.annotations.Nullable;

public record TrackSummary(String applyTrackId, String result, ScopeUnit bestScopeUnit, @Nullable String idStatus) {

    public TrackSummary(String applyTrackId, String result, ScopeUnit bestScopeUnit) {
        this(applyTrackId, result, bestScopeUnit, null);
    }
}
