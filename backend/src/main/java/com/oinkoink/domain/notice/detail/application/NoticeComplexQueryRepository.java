package com.oinkoink.domain.notice.detail.application;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 공고 단지 위치(A28, -505) 읽기 계약. AI 배치가 기관 공고 API(LH 상세의 단지 목록)로 채운
 * {@code housing.notice_complex}와 단지 이미지 문서 행(찜 카드 사진, -608)을 읽기만 한다.
 *
 * <p>단지는 수집 값이라 규칙 차수와 무관하게 공고 버전마다 있다. 추출 모집단위와의 연결은 AI가 적재 때 저장한
 * {@code recruitment_unit_complex_link}(-784)이고, A15가 {@code complexIndex}로 내린다(-785).
 */
public interface NoticeComplexQueryRepository {

    /**
     * 공고 버전의 단지를 기관 목록 순서대로 읽는다. 단지 목록이 없는 공고(매입·전세임대, SH·GH)는 빈 목록이다.
     *
     * @param noticeVersionId 내부 공고 버전 키({@code notice_version.notice_version_id})
     */
    List<NoticeComplex> findComplexes(long noticeVersionId);

    /**
     * 공고 버전의 받은 이미지 문서(-608). 기관 분류 이름이 있고 파일을 받은 이미지(문서 종류·형식 {@code OTHER})를 저장 순서대로
     * 읽는다. 어느 것을 단지 사진으로 볼지는 {@code ComplexPhotoRule}이 정한다. LH 이미지는 기관 단지명이 함께 있다(783).
     *
     * @param noticeVersionId 내부 공고 버전 키
     */
    List<ComplexImage> findComplexImages(long noticeVersionId);

    /**
     * 단지 하나.
     *
     * @param complexIndex 기관 목록 순번({@code complex_order}, 0부터). A28 {@code complexes[]} 순서와 같다
     * @param name 기관이 준 단지명. 추출 모집단위 이름과 다를 수 있고, 없으면 null
     * @param address 표준 도로명주소. 찾지 못했으면 기관 원문 주소와 상세주소를 이은 값. 둘 다 없으면 null
     * @param coordinates WGS84 좌표. 위치를 찾지 못했으면 null
     * @param householdCount 기관이 준 총세대수. 숫자로 읽지 못했으면 null
     * @param moveInMonth 입주 예정월 원값. 형식이 공고마다 달라("2018.06", "2018년 11월") 바꾸지 않는다. 없으면 null
     * @param nearby 좌표 반경의 생활시설. 구하지 않았거나 실패했으면 null
     */
    record NoticeComplex(
        int complexIndex,
        @Nullable String name,
        @Nullable String address,
        @Nullable Coordinates coordinates,
        @Nullable Integer householdCount,
        @Nullable String moveInMonth,
        @Nullable Nearby nearby) {
    }

    record Coordinates(double latitude, double longitude) {
    }

    /**
     * 좌표 반경의 생활시설 요약(카카오 로컬 카테고리 검색, 버스 정류장은 TAGO·서울시 API).
     *
     * @param radiusM 검색 반경(m). 종류에 따로 반경이 있으면 그 종류는 그 값이다
     * @param categories 시설 종류별 요약. 저장 순서(화면 칩 순서)대로
     */
    record Nearby(int radiusM, List<NearbyCategory> categories) {
    }

    /**
     * @param code 카카오 카테고리 그룹 코드(예: {@code SW8} 지하철역). 버스 정류장은 {@code BUS}
     * @param radiusM 이 종류만의 검색 반경(m). 없으면 {@link Nearby#radiusM()}을 쓴다(버스 정류장은 500)
     * @param count 반경 안 전체 개수. {@code places}보다 많을 수 있다
     * @param places 가까운 순 몇 곳
     */
    record NearbyCategory(
        String code, String label, @Nullable Integer radiusM, int count, List<NearbyPlace> places) {
    }

    record NearbyPlace(String name, int distanceM, double latitude, double longitude) {
    }

    /**
     * 받은 이미지 문서 한 장.
     *
     * @param fileId 문서 id(A9 {@code GET /files/{fileId}/access}의 {@code fileId})
     * @param label 기관 분류 이름({@code payload_json.source_category_label}, 예: 「전경사진」·「단지조감도」·「평면도」)
     * @param objectKey 저장소 객체 키({@code notice_document.s3_key}). 서명 주소를 만들 때 쓴다
     * @param complexName 이미지가 속한 기관 단지명({@code payload_json.complex_name}, 783). 모르면 null
     */
    record ComplexImage(String fileId, String label, String objectKey, @Nullable String complexName) {
    }
}
