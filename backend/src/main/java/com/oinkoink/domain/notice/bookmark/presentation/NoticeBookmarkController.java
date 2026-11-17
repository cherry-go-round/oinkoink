package com.oinkoink.domain.notice.bookmark.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.bookmark.application.NoticeBookmarkService;
import com.oinkoink.domain.notice.bookmark.application.dto.response.NoticeBookmarkPageResponse;
import com.oinkoink.domain.notice.bookmark.presentation.api.NoticeBookmarkApi;
import com.oinkoink.domain.notice.bookmark.presentation.dto.NoticeBookmarkSearchRequest;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class NoticeBookmarkController implements NoticeBookmarkApi {
    private final NoticeBookmarkService service;

    public NoticeBookmarkController(NoticeBookmarkService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<Void> saveBookmark(Long memberId, String noticeId) {
        service.saveBookmark(memberId, noticeId);
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<Void> deleteBookmark(Long memberId, String noticeId) {
        service.deleteBookmark(memberId, noticeId);
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<NoticeBookmarkPageResponse> findBookmarks(Long memberId, NoticeBookmarkSearchRequest request) {
        return ApiResponse.success(service.findBookmarks(memberId, request.toServiceRequest()));
    }
}
