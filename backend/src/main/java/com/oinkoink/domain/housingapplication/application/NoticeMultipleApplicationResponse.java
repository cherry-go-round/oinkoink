package com.oinkoink.domain.housingapplication.application;

import java.util.List;

import com.oinkoink.domain.housingapplication.application.NoticeMultipleApplicationReviewSource.Label;

/**
 * 공고 상세 중복신청 안내(B14). 빈 목록은 제한 없음의 확정이 아니다.
 *
 * @param totalCount 자르지 않은 전체 안내 수. 2줄+외 n건은 FE가 표시한다
 */
public record NoticeMultipleApplicationResponse(int totalCount, List<Item> items) {
    /**
     * @param restrictionId 기존 공고의 제한 조항. {@code sourceNoticeId}와 함께 A8 근거를 연다
     * @param sourceNoticeId 제한 조항이 있는 기존 공고. 지금 보는 공고가 아니다
     */
    public record Item(String applicationId, String restrictionId, String restrictionCode, Label label,
        String message, String sourceNoticeId) { }
}
