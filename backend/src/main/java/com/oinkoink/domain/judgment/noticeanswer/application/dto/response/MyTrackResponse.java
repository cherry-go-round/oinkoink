package com.oinkoink.domain.judgment.noticeanswer.application.dto.response;

/**
 * 내 신청 구분 지정 결과(A6 -358, 명세 A6).
 *
 * @param trackId 저장한 신청 구분 id(추출 계약 id)
 * @param isMyTrack 저장에 성공하면 늘 true. FE 타입이 이 칸을 받는다
 */
public record MyTrackResponse(String trackId, boolean isMyTrack) {
}
