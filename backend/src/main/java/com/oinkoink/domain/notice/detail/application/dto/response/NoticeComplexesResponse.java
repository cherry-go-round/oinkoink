package com.oinkoink.domain.notice.detail.application.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 주택 탭 단지 위치·생활환경(A28, -505, 명세 A28). 현재 공고 버전의 기관 단지 목록이다.
 *
 * @param complexes 기관 목록 순서. 단지 목록을 주지 않는 공고(매입·전세임대, SH·GH)는 빈 목록
 */
public record NoticeComplexesResponse(String noticeId, List<Complex> complexes) {

    /**
     * @param complexIndex 기관 목록 순번(0부터, -785). A15 모집단위·A30 평면도의 {@code complexIndex}가 이 값을 가리킨다
     * @param name 기관이 준 단지명. A15 모집단위 이름과 다를 수 있고, 없으면 null
     * @param address 표준 도로명주소. 찾지 못했으면 기관 원문 주소. 둘 다 없으면 null
     * @param latitude WGS84 위도. 위치를 찾지 못했으면 null(경도도 함께 null)
     * @param longitude WGS84 경도. 위치를 찾지 못했으면 null
     * @param householdCount 총세대수. 모르면 null
     * @param moveInMonth 입주 예정월 원값(형식이 공고마다 다름). 없으면 null
     * @param nearby 반경 생활시설. 구하지 않았으면 null
     * @param photo 단지 사진 한 장(-737, F1 {@code complex.photo}와 같은 규칙). LH 공고만 있다. 단지가 여럿이면 기관 단지명이
     *     같은 이미지에서 고른다(-785). 없으면 null
     */
    public record Complex(
        int complexIndex,
        @Nullable String name,
        @Nullable String address,
        @Nullable Double latitude,
        @Nullable Double longitude,
        @Nullable Integer householdCount,
        @Nullable String moveInMonth,
        @Nullable Nearby nearby,
        @Nullable Photo photo) {
    }

    /**
     * 단지 사진(LH 상세 API 단지 이미지).
     *
     * @param fileId 문서 id. A9로 새 주소를 받을 수 있다
     * @param label 기관 분류 이름(「전경사진」·「단지조감도」)
     * @param url 서명 주소(A9와 같은 5분). 서명할 수 없으면 null
     * @param expiresAt {@code url}이 닫히는 시각(KST). 없으면 null
     */
    public record Photo(String fileId, String label, @Nullable String url, @Nullable OffsetDateTime expiresAt) {
    }

    /**
     * @param radiusM 검색 반경(m). 종류에 따로 반경이 있으면 그 종류는 그 값이다
     * @param categories 화면 칩 순서(지하철역·버스 정류장·대형마트·편의점·카페·병원·약국·은행·공공기관·학교·어린이집·유치원)
     */
    public record Nearby(int radiusM, List<Category> categories) {
    }

    /**
     * @param code 카카오 카테고리 그룹 코드(예: {@code SW8}). 버스 정류장은 {@code BUS}
     * @param radiusM 이 종류만의 검색 반경(m). null이면 {@link Nearby#radiusM()}이다(버스 정류장은 500)
     * @param count 반경 안 전체 개수. {@code places}보다 많을 수 있다
     * @param places 가까운 순 최대 5곳
     */
    public record Category(
        String code, String label, @Nullable Integer radiusM, int count, List<Place> places) {
    }

    public record Place(String name, int distanceM, double latitude, double longitude) {
    }
}
