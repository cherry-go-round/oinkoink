package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.application.MultipleApplicationNoticeService;
import com.oinkoink.domain.housingapplication.application.dto.response.MultipleApplicationNoticeResponse;
import com.oinkoink.domain.housingapplication.presentation.api.MultipleApplicationNoticeApi;
import com.oinkoink.global.response.ApiResponse;

/** 신청 기록 카드 중복신청 안내(B15 -376)의 실행. HTTP 계약과 문서는 {@link MultipleApplicationNoticeApi}에서 관리한다. */
@RestController
public class MultipleApplicationNoticeController implements MultipleApplicationNoticeApi {

    private final MultipleApplicationNoticeService service;

    public MultipleApplicationNoticeController(MultipleApplicationNoticeService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<MultipleApplicationNoticeResponse> findActiveNotices(Long memberId) {
        return ApiResponse.success(service.findActiveNotices(memberId));
    }
}
