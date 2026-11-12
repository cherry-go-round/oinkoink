package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.util.Collection;
import java.util.Map;

/** 회원이 공고별로 남긴 LINKED 신청 기록 수. 종료(is_completed) 기록 포함, MANUAL은 공고가 없어 세지 않는다(B8 -406). */
public interface NoticeRecordCountQueryRepository {

    /**
     * @param noticeIds 공고 내부 id
     * @return 공고 내부 id → 기록 수. 기록이 없는 공고는 키가 없다
     */
    Map<Long, Integer> countByNoticeIds(long memberId, Collection<Long> noticeIds);
}
