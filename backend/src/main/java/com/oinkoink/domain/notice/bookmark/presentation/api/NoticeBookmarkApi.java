package com.oinkoink.domain.notice.bookmark.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = "공고 북마크")
public interface NoticeBookmarkApi {
    @PutMapping("/api/me/notices/{noticeId}/bookmark")
    @Operation(summary = "공고 북마크 저장", description = "반복 저장해도 기존 북마크를 유지합니다.")
    ApiResponse<Void> saveBookmark(@Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @PathVariable("noticeId") String noticeId);

    @DeleteMapping("/api/me/notices/{noticeId}/bookmark")
    @Operation(summary = "공고 북마크 해제", description = "해제된 북마크를 다시 해제해도 성공합니다.")
    ApiResponse<Void> deleteBookmark(@Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @PathVariable("noticeId") String noticeId);

    @GetMapping("/api/me/notice-bookmarks")
    @Operation(summary = "내 공고 북마크 목록", description = "최근 저장 순서로 공고 카드 페이지를 반환합니다.")
    ApiResponse<NoticePageResponse> findBookmarks(@Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @RequestParam(value = "page", defaultValue = "0") int page,
        @RequestParam(value = "size", defaultValue = "20") int size);
}
