package com.oinkoink.domain.housingapplication.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.application.ApplicationNoticeSearchService;
import com.oinkoink.domain.housingapplication.application.dto.response.ApplicationNoticeSearchResponse;
import com.oinkoink.domain.housingapplication.presentation.api.ApplicationNoticeSearchApi;
import com.oinkoink.domain.housingapplication.presentation.dto.ApplicationNoticeSearchRequest;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class ApplicationNoticeSearchController implements ApplicationNoticeSearchApi {

    private final ApplicationNoticeSearchService service;

    public ApplicationNoticeSearchController(ApplicationNoticeSearchService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<ApplicationNoticeSearchResponse> findNotices(ApplicationNoticeSearchRequest request,
        Long memberId) {
        return ApiResponse.success(service.findNotices(memberId, request.keyword(), request.pageOrDefault(),
            request.sizeOrDefault()));
    }
}
