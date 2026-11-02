package com.oinkoink.domain.notice.presentation;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.application.NoticeFilterOptions;
import com.oinkoink.domain.notice.application.NoticeListResponse;
import com.oinkoink.domain.notice.application.NoticeListService;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class NoticeListController implements NoticeListApi {

    private final NoticeListService service;

    public NoticeListController(NoticeListService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<NoticeListResponse> findNotices(NoticeSearchRequest request, @Nullable String userId) {
        return ApiResponse.success(service.findNotices(request.toQuery(), userId));
    }

    @Override
    public ApiResponse<NoticeFilterOptions> findFilterOptions() {
        return ApiResponse.success(service.findFilterOptions());
    }
}
