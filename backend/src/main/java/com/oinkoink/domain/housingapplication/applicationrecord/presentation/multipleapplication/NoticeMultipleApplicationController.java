package com.oinkoink.domain.housingapplication.applicationrecord.presentation.multipleapplication;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.NoticeMultipleApplicationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.multipleapplication.api.NoticeMultipleApplicationApi;
import com.oinkoink.global.response.ApiResponse;

/** 공고 상세 중복신청 안내(B14 -377)의 실행. HTTP 계약과 문서는 {@link NoticeMultipleApplicationApi}에서 관리한다. */
@RestController
public class NoticeMultipleApplicationController implements NoticeMultipleApplicationApi {

    private final NoticeMultipleApplicationService service;

    public NoticeMultipleApplicationController(NoticeMultipleApplicationService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<MultipleApplicationGuidanceResponse> findNotices(Long memberId, String noticeId) {
        return ApiResponse.success(service.findNotices(memberId, noticeId));
    }
}
