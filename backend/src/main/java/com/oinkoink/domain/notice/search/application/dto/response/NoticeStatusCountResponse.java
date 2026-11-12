package com.oinkoink.domain.notice.search.application.dto.response;


/** A20 홈 건수. 일정 미확인은 목록과 동일하게 접수 전에 포함한다. */
public record NoticeStatusCountResponse(long upcomingCount, long openCount, long closedCount) {
}
