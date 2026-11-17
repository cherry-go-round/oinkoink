package com.oinkoink.domain.notice.bookmark.presentation.api;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;

import com.oinkoink.domain.notice.bookmark.application.dto.response.NoticeBookmarkPageResponse;
import com.oinkoink.domain.notice.bookmark.presentation.dto.NoticeBookmarkSearchRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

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
    @Operation(
        summary = "내 공고 북마크 목록",
        description = "저장 시각 내림차순의 공고 카드 페이지입니다. "
            + "receiptStatus(UPCOMING·OPEN·CLOSED), region(5자리 지역 코드), applicantType, displayType, agency는 "
            + "A11과 같은 값으로 축 안 OR·축 사이 AND입니다. 조건을 생략하면 오래된 마감 공고까지 포함합니다. "
            + "totalCount는 필터 결과 수, bookmarkTotalCount는 조건과 무관한 전체 스크랩 수이며 숨긴 공고는 제외합니다."
    )
    ApiResponse<NoticeBookmarkPageResponse> findBookmarks(
        @Parameter(hidden = true)
        @AuthenticationPrincipal
        Long memberId,
        @Valid
        @ParameterObject
        @ModelAttribute
        NoticeBookmarkSearchRequest request
    );
}
