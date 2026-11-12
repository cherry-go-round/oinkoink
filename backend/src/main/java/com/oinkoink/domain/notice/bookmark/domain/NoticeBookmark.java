package com.oinkoink.domain.notice.bookmark.domain;

import java.time.OffsetDateTime;

/** 회원과 공고 한 쌍의 북마크. 공고의 정정 버전이 바뀌어도 같은 공고를 가리킨다. */
public record NoticeBookmark(long memberId, String noticeId, OffsetDateTime createdAt) {
}
