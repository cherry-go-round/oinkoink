package com.oinkoink.domain.notice.search.presentation.dto;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;

import jakarta.validation.constraints.Size;

public record HomeNoticeCountRequest(@Size(max = 284) @Nullable List<String> region) {

    public List<String> regions() {
        if (region != null && region.isEmpty()) {
            throw new InvalidNoticeFilterException();
        }
        return region == null ? List.of() : List.copyOf(region);
    }
}
