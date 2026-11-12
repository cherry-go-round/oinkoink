package com.oinkoink.domain.notification.deadline.application;

import java.util.List;

/** 기한 알림을 계산할 진행 중 공고 연결 신청. */
public interface DeadlineTargetQueryRepository {
    List<Target> findTargets();

    record Target(long memberId, long applicationId) { }
}
