package com.oinkoink.domain.housingapplication.application.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 공고별 찜 목록(명세 F1, -534). 공고 상세의 하트 채움·찜 직후 팝업·월드컵 입구 문구·월드컵 참가 카드가 쓴다. 문장(어필 한
 * 마디 포함)은 FE가 만든다.
 *
 * @param noticeId 공고 id(추출 계약 id)
 * @param trackId 요청에 준 신청 구분. 안 줬으면 null
 * @param likeCount {@code likes}의 수. 찜 직후 팝업·입구 문구의 「찜한 주택 N개」다
 * @param likes 지금 공고에 있는 찜, 찜한 순서. 지금 버전·차수에 없는 단지·주택형의 찜은 빠진다(지워지지는 않는다)
 */
public record HouseLikesResponse(String noticeId, @Nullable String trackId, int likeCount, List<Like> likes) {

    /**
     * 찜한 주택 한 장(단지 × 주택형).
     *
     * @param recruitUnitId 지금 차수의 모집단위 id(A15와 같음). 재추출하면 값이 바뀔 수 있어 FE는 저장하지 말고 매번 받은 값을 쓴다
     * @param houseType 주택형 원문(예: 29S)
     * @param name 모집단위 이름(A15 {@code name})
     * @param regionLabel 모집단위 지역(A15 {@code regionLabel}, 예: 「서울특별시 강동구」). 모르면 null
     * @param exclusiveAreaM2 전용면적(㎡). 그 주택형 임대조건 행에 없으면 null
     * @param rent 하나로 정한 보증금·월세. 정하지 못했거나 금액 행이 없으면 null
     * @param rentRange {@code rent}를 정하지 못했을 때 남은 행들의 최소~최대. 그 밖에는 null
     * @param rentConditional 행이 여럿이라 하나로 정하지 못했으면 true. A15와 같이 「주택형·신청 조건에 따라 달라요」
     * @param saved 이 공고의 저장한 주택이면 true(06 「저장됨」 띠). 저장은 F4 이후(-535)
     * @param likedAt 찜한 시각
     */
    public record Like(
        String recruitUnitId,
        String houseType,
        String name,
        @Nullable String regionLabel,
        @Nullable Double exclusiveAreaM2,
        @Nullable Rent rent,
        @Nullable RentRange rentRange,
        boolean rentConditional,
        boolean saved,
        OffsetDateTime likedAt) {
    }

    /** 원. 보증금·월세가 없는 구조면 그 칸이 null */
    public record Rent(@Nullable Long deposit, @Nullable Long monthlyRent) {
    }

    /** 보증금·월세 각각의 최소~최대. 그 칸 값이 하나도 없으면 null */
    public record RentRange(@Nullable Range deposit, @Nullable Range monthlyRent) {
    }

    public record Range(long min, long max) {
    }
}
