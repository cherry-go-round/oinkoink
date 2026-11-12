package com.oinkoink.domain.notice.bookmark.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.bookmark.application.NoticeBookmarkService;
import com.oinkoink.domain.notice.bookmark.presentation.api.NoticeBookmarkApi;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse;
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
    public ApiResponse<NoticePageResponse> findBookmarks(Long memberId, int page, int size) {
        return ApiResponse.success(service.findBookmarks(memberId, page, size));
    }
}
