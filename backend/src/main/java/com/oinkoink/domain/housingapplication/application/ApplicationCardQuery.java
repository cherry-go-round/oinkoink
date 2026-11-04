package com.oinkoink.domain.housingapplication.application;

import java.util.List;

import org.jspecify.annotations.Nullable;

/** 홈과 신청 목록이 공유하는 회원별 진행 중 신청 카드 원자료. */
public interface ApplicationCardQuery {
    List<Card> findActiveCards(long memberId);

    record Card(long id, @Nullable String noticeId, @Nullable String agency, String title,
        String status, @Nullable String applicantType, @Nullable String supplyClass,
        @Nullable String trackId) { }
}
