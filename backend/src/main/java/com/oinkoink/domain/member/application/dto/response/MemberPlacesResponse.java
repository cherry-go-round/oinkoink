package com.oinkoink.domain.member.application.dto.response;

import java.util.List;

/** 내 장소 목록(명세 U6). 저장한 순서다. 장소가 없으면 빈 목록이다. */
public record MemberPlacesResponse(List<MemberPlaceResponse> places) {
}
