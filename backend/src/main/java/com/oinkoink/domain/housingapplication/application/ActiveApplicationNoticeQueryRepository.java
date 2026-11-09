package com.oinkoink.domain.housingapplication.application;

import java.util.Set;

/** 회원의 LINKED 신청 중 종료 목록에 옮기지 않은 공고 내부 ID. */
public interface ActiveApplicationNoticeQueryRepository {
    Set<Long> findNoticeIds(long memberId);
}
