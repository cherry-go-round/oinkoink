package com.oinkoink.domain.member.savedplace.domain;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 회원 한 명의 저장 장소 목록(애그리거트 구조 「저장 장소」의 루트). 개수 상한·칩 이름 유일성·소유 여부를 판단하고 저장은 하지 않는다.
 *
 * <p>추가 판단은 회원 행을 잠근 트랜잭션에서 읽은 목록으로 해야 동시 요청에도 상한이 지켜진다(-673).
 *
 * @param memberId 목록의 주인
 * @param places 저장한 순서
 */
public record SavedPlaces(long memberId, List<SavedPlace> places) {

    /** 회원당 저장할 수 있는 장소 수 */
    public static final int MAX_COUNT = 5;

    public SavedPlaces {
        places = List.copyOf(places);
    }

    /**
     * 이 칩 이름으로 장소를 하나 더할 수 있는지 검사한다.
     *
     * @throws SavedPlaceLimitExceededException 이미 상한만큼 저장했다
     * @throws SavedPlaceLabelDuplicatedException 같은 칩 이름의 장소가 있다
     */
    public void verifyCanAdd(String label) {
        if (places.size() >= MAX_COUNT) {
            throw new SavedPlaceLimitExceededException();
        }
        verifyLabelAvailable(label, null);
    }

    /**
     * 장소 하나의 칩 이름을 이 값으로 바꿀 수 있는지 검사한다. 자기 칩 이름은 그대로 써도 된다.
     *
     * @throws SavedPlaceLabelDuplicatedException 같은 칩 이름의 다른 장소가 있다
     * @throws SavedPlaceNotFoundException 이 회원의 장소가 아니다
     */
    public void verifyCanChange(long placeId, String label) {
        verifyLabelAvailable(label, placeId);
        getPlace(placeId);
    }

    /**
     * @throws SavedPlaceNotFoundException 이 회원의 장소가 아니다
     */
    public SavedPlace getPlace(long placeId) {
        return places.stream()
            .filter(place -> place.placeId() == placeId)
            .findFirst()
            .orElseThrow(SavedPlaceNotFoundException::new);
    }

    private void verifyLabelAvailable(String label, @Nullable Long exceptPlaceId) {
        boolean duplicated = places.stream()
            .filter(place -> exceptPlaceId == null || place.placeId() != exceptPlaceId)
            .anyMatch(place -> place.label().equals(label));
        if (duplicated) {
            throw new SavedPlaceLabelDuplicatedException();
        }
    }
}
