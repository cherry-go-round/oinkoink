package com.oinkoink.domain.notice.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.application.HomeNoticeCountResponse;
import com.oinkoink.domain.notice.application.NoticeCountResponse;
import com.oinkoink.domain.notice.application.NoticeFilterChoices;
import com.oinkoink.domain.notice.application.NoticeListService;
import com.oinkoink.domain.notice.application.NoticePageResponse;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class NoticeListController implements NoticeListApi {

    private final NoticeListService service;

    public NoticeListController(NoticeListService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<NoticePageResponse> findNotices(NoticeSearchRequest request, Long memberId) {
        return ApiResponse.success(service.findPage(request.toQuery(), memberId));
    }

    @Override
    public ApiResponse<HomeNoticeCountResponse> countHomeNotices(HomeNoticeCountRequest request) {
        return ApiResponse.success(service.countHomeNotices(request.regions()));
    }

    @Override
    public ApiResponse<NoticeFilterChoices> findFilterOptions() {
        return ApiResponse.success(service.findFilterChoices());
    }

    @Override
    public ApiResponse<NoticeCountResponse> countNotices(NoticeSearchRequest request, Long memberId) {
        return ApiResponse.success(service.countNotices(request.toQuery(), memberId));
    }
}
