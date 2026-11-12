package com.oinkoink.domain.notice.search.presentation;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.search.application.NoticeListService;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeCountResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeStatusCountResponse;
import com.oinkoink.domain.notice.search.presentation.api.NoticeListApi;
import com.oinkoink.domain.notice.search.presentation.dto.HomeNoticeCountRequest;
import com.oinkoink.domain.notice.search.presentation.dto.NoticeSearchRequest;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class NoticeListController implements NoticeListApi {

    private final NoticeListService service;

    public NoticeListController(NoticeListService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<NoticePageResponse> findNotices(NoticeSearchRequest request, @Nullable Long memberId) {
        return ApiResponse.success(service.findPage(request.toServiceRequest(), memberId));
    }

    @Override
    public ApiResponse<NoticeStatusCountResponse> countHomeNotices(HomeNoticeCountRequest request) {
        return ApiResponse.success(service.countNoticesByStatus(request.regions()));
    }

    @Override
    public ApiResponse<NoticeCountResponse> countNotices(NoticeSearchRequest request, Long memberId) {
        return ApiResponse.success(service.countNotices(request.toServiceRequest(), memberId));
    }
}
