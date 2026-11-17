package com.oinkoink.domain.notice.bookmark.application;

import java.time.Clock;
import java.time.OffsetDateTime;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.bookmark.application.dto.response.NoticeBookmarkPageResponse;
import com.oinkoink.domain.notice.bookmark.domain.NoticeBookmark;
import com.oinkoink.domain.notice.bookmark.infrastructure.NoticeBookmarkRepository;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.search.application.NoticeListService;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;

@Service
public class NoticeBookmarkService {
    private final NoticeBookmarkRepository bookmarkRepository;
    private final NoticeListService noticeListService;
    private final Clock clock;

    public NoticeBookmarkService(NoticeBookmarkRepository bookmarkRepository, NoticeListService noticeListService,
        Clock clock) {
        this.bookmarkRepository = bookmarkRepository;
        this.noticeListService = noticeListService;
        this.clock = clock;
    }

    @Transactional
    public void saveBookmark(long memberId, String noticeId) {
        verifyNotice(noticeId);
        bookmarkRepository.save(new NoticeBookmark(memberId, noticeId, OffsetDateTime.now(clock)));
    }

    @Transactional
    public void deleteBookmark(long memberId, String noticeId) {
        verifyNotice(noticeId);
        bookmarkRepository.findByMemberAndNotice(memberId, noticeId).ifPresent(bookmarkRepository::delete);
    }

    public NoticeBookmarkPageResponse findBookmarks(long memberId, NoticeSearchServiceRequest query) {
        return noticeListService.findBookmarks(memberId, query);
    }

    private void verifyNotice(String noticeId) {
        if (!bookmarkRepository.existsNotice(noticeId)) {
            throw new NoticeDetailNotFoundException(noticeId);
        }
    }
}
