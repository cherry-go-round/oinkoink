package com.oinkoink.domain.housingapplication.application;

import java.util.Set;

/** 회원의 LINKED 신청 중 CLOSED가 아닌 공고 내부 ID. UNKNOWN·CONTRACTED 포함. */
public interface ActiveApplicationNoticeQuery {
    Set<Long> findNoticeIds(long memberId);
}
