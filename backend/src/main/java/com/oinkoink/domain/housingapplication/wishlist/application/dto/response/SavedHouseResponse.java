package com.oinkoink.domain.housingapplication.wishlist.application.dto.response;

/**
 * 저장하기(명세 F4, -535)의 결과. 그 공고에 지금 저장한 주택이다.
 *
 * @param noticeId 공고 id(추출 계약 id)
 * @param recruitUnitId 지금 차수의 모집단위 id(A15와 같음)
 * @param houseType 주택형 원문
 */
public record SavedHouseResponse(String noticeId, String recruitUnitId, String houseType) {
}
