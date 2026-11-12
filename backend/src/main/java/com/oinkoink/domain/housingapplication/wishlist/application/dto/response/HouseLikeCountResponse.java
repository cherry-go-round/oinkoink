package com.oinkoink.domain.housingapplication.wishlist.application.dto.response;

import org.jspecify.annotations.Nullable;

/**
 * 찜하기·찜 풀기(명세 F2·F3, -534)의 결과. 찜 직후 팝업(「이 공고에서 찜한 주택이 N개예요」)과 월드컵 입구 문구가 쓴다.
 *
 * @param noticeId 공고 id(추출 계약 id)
 * @param trackId 요청에 준 신청 구분. 안 줬으면 null
 * @param likeCount 같은 공고·신청 구분으로 F1을 부를 때의 {@code likeCount}와 같다
 */
public record HouseLikeCountResponse(String noticeId, @Nullable String trackId, int likeCount) {
}
