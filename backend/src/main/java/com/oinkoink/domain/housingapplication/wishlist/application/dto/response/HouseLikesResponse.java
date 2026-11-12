package com.oinkoink.domain.housingapplication.wishlist.application.dto.response;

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
     * @param complex 이 주택의 기관 단지(A28)와 그 생활환경·사진(LH -608, SH·GH -636). 공고에 기관 단지 목록이 없거나
     *     (매입·전세임대, SH 매입임대) 모집단위와 단지를 이을 수 없으면 null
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
        OffsetDateTime likedAt,
        @Nullable Complex complex) {
    }

    /**
     * 찜한 주택이 있는 기관 단지(A28 {@code complexes[]} 하나). 어필 한 마디(04-1)의 비교 재료와 카드 사진이다. 문장은 FE가
     * 만든다.
     *
     * @param name 기관이 준 단지명(A28 {@code name}). 모집단위 이름(A15)과 다를 수 있다. 없으면 null
     * @param address 표준 도로명주소(A28 {@code address}). 없으면 null
     * @param latitude WGS84 위도. 위치를 찾지 못했으면 null. 출퇴근 경로(A29) 출발점으로 쓸 수 있다
     * @param longitude WGS84 경도. {@code latitude}와 함께 있거나 함께 없다
     * @param nearby 주변 시설 종류별 요약, A28과 같은 종류·순서. 주변 시설을 구하지 않았으면 빈 배열
     * @param photo 단지 사진 한 장. 없거나 고를 수 없으면 null
     */
    public record Complex(
        @Nullable String name,
        @Nullable String address,
        @Nullable Double latitude,
        @Nullable Double longitude,
        List<NearbySummary> nearby,
        @Nullable Photo photo) {
    }

    /**
     * 주변 시설 한 종류의 요약(A28 {@code nearby.categories[]}에서 가장 가까운 1곳만 남김).
     *
     * @param code A28과 같은 종류 코드(지하철역 {@code SW8}·버스 정류장 {@code BUS}·편의점 {@code CS2}·병원 {@code HP8} 등)
     * @param radiusM 이 종류를 찾은 반경(m). 버스 정류장은 500, 그 밖은 A28 {@code nearby.radiusM}(지금 1000)
     * @param count 반경 안 전체 개수
     * @param nearestName 가장 가까운 곳 이름. 0곳이면 null
     * @param nearestDistanceM 가장 가까운 곳까지 직선거리(m). 0곳이면 null
     */
    public record NearbySummary(
        String code,
        String label,
        int radiusM,
        int count,
        @Nullable String nearestName,
        @Nullable Integer nearestDistanceM) {
    }

    /**
     * 단지 사진 한 장(LH 상세 API 단지 이미지).
     *
     * @param fileId 문서 id. {@code url}이 만료됐거나 없으면 A9({@code GET /files/{fileId}/access})로 다시 받는다
     * @param label 기관 분류 이름(「전경사진」·「단지조감도」)
     * @param url 잠깐 열 수 있는 서명 주소(A9와 같은 5분). 서명 설정이 없으면 null
     * @param expiresAt {@code url}이 더 열리지 않는 시각(KST). {@code url}이 없으면 null
     */
    public record Photo(String fileId, String label, @Nullable String url, @Nullable OffsetDateTime expiresAt) {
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
