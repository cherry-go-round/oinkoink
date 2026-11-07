package com.oinkoink.domain.notice.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 주택 탭 단지 위치·생활환경(A28, -505, 명세 A28). 현재 공고 버전의 기관 단지 목록이다.
 *
 * @param complexes 기관 목록 순서. 단지 목록을 주지 않는 공고(매입·전세임대, SH·GH)는 빈 목록
 */
public record NoticeComplexesResponse(String noticeId, List<Complex> complexes) {

    /**
     * @param name 기관이 준 단지명. A15 모집단위 이름과 다를 수 있고, 없으면 null
     * @param address 표준 도로명주소. 찾지 못했으면 기관 원문 주소. 둘 다 없으면 null
     * @param latitude WGS84 위도. 위치를 찾지 못했으면 null(경도도 함께 null)
     * @param longitude WGS84 경도. 위치를 찾지 못했으면 null
     * @param householdCount 총세대수. 모르면 null
     * @param moveInMonth 입주 예정월 원값(형식이 공고마다 다름). 없으면 null
     * @param nearby 반경 생활시설. 구하지 않았으면 null
     */
    public record Complex(
        @Nullable String name,
        @Nullable String address,
        @Nullable Double latitude,
        @Nullable Double longitude,
        @Nullable Integer householdCount,
        @Nullable String moveInMonth,
        @Nullable Nearby nearby) {
    }

    /**
     * @param radiusM 검색 반경(m)
     * @param categories 지하철역·대형마트·병원·학교·어린이집·유치원 순서
     */
    public record Nearby(int radiusM, List<Category> categories) {
    }

    /**
     * @param code 카카오 카테고리 그룹 코드(예: {@code SW8})
     * @param count 반경 안 전체 개수. {@code places}보다 많을 수 있다
     * @param places 가까운 순 최대 5곳
     */
    public record Category(String code, String label, int count, List<Place> places) {
    }

    public record Place(String name, int distanceM, double latitude, double longitude) {
    }
}
