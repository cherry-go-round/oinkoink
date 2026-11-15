package com.oinkoink.domain.notice.bookmark.application.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse;

/**
 * 기존 공고 페이지 필드를 유지하고 필터 전 스크랩 수만 추가한다.
 *
 * @param totalCount 현재 조건에 맞는 스크랩 수
 * @param bookmarkTotalCount 필터·페이지와 무관한 회원의 전체 스크랩 수. 숨긴 공고는 제외한다
 */
public record NoticeBookmarkPageResponse(
    OffsetDateTime asOf,
    int page,
    int size,
    boolean hasNext,
    long totalCount,
    long bookmarkTotalCount,
    long regionUnknownCount,
    NoticePageResponse.ResultFilter resultFilter,
    List<NoticePageResponse.Item> items) {

    public static NoticeBookmarkPageResponse from(NoticePageResponse page, long bookmarkTotalCount) {
        return new NoticeBookmarkPageResponse(
            page.asOf(),
            page.page(),
            page.size(),
            page.hasNext(),
            page.totalCount(),
            bookmarkTotalCount,
            page.regionUnknownCount(),
            page.resultFilter(),
            page.items());
    }
}
