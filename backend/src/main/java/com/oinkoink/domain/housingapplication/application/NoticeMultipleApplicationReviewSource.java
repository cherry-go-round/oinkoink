package com.oinkoink.domain.housingapplication.application;

import java.util.List;
import java.util.Set;

/**
 * 188 공통 대조 결과를 B14로 받는 임시 경계. 188 머지 후 삭제하고 {@code MultipleApplicationReviewService}를 직접 호출한다.
 */
public interface NoticeMultipleApplicationReviewSource {
    List<Review> findReviews(long memberId, Set<Long> ids, String noticeId);

    /** 선언 순서가 화면 표시 순서다. */
    enum Label { CURRENT_RESTRICTION, FUTURE_IMPACT, STATUS_CHECK }

    /** 188 {@code Review}에서 B14가 쓰는 값. 근거는 기존 공고의 제한 조항이다. */
    record Review(long applicationId, String restrictionId, String restrictionCode, Label label, String message,
        String sourceNoticeId) { }
}
