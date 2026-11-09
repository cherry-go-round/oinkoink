package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.application.NoticeMultipleApplicationService;
import com.oinkoink.domain.housingapplication.application.dto.response.MultipleApplicationNoticeResponse;
import com.oinkoink.domain.housingapplication.presentation.api.NoticeMultipleApplicationApi;
import com.oinkoink.global.response.ApiResponse;

/** 공고 상세 중복신청 안내(B14 -377)의 실행. HTTP 계약과 문서는 {@link NoticeMultipleApplicationApi}에서 관리한다. */
@RestController
public class NoticeMultipleApplicationController implements NoticeMultipleApplicationApi {

    private final NoticeMultipleApplicationService service;

    public NoticeMultipleApplicationController(NoticeMultipleApplicationService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<MultipleApplicationNoticeResponse> findNotices(Long memberId, String noticeId) {
        return ApiResponse.success(service.findNotices(memberId, noticeId));
    }
}
