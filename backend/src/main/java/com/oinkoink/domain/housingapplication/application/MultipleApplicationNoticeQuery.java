package com.oinkoink.domain.housingapplication.application;

import java.util.Map;
import java.util.Set;

/** 신청 기록별 중복신청 안내 계약. 없는 항목은 안내가 없거나 확인하지 못한 것이다. */
public interface MultipleApplicationNoticeQuery {
    Map<Long, HomeApplicationsResponse.MultipleApplicationNotice> findNotices(long memberId, Set<Long> ids);
}
