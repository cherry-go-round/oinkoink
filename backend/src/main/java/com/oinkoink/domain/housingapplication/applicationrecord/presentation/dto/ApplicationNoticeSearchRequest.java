package com.oinkoink.domain.housingapplication.applicationrecord.presentation.dto;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * B8 신청 기록용 공고 검색 조건(-406). 빈·공백 검색어와 범위 밖 페이지는 400 {@code VALIDATION_FAILED}다.
 *
 * @param q 공고명·공급기관명·지역명 검색어. 앞뒤 공백은 서비스에서 지운다
 * @param page 0부터. 생략하면 0
 * @param size 1~20. 생략하면 20
 */
public record ApplicationNoticeSearchRequest(
    @NotBlank @Size(max = 200) @Nullable String q,
    @Min(0) @Nullable Integer page,
    @Min(1) @Max(20) @Nullable Integer size) {

    public String keyword() {
        return q == null ? "" : q;
    }

    public int pageOrDefault() {
        return page == null ? 0 : page;
    }

    public int sizeOrDefault() {
        return size == null ? 20 : size;
    }
}
