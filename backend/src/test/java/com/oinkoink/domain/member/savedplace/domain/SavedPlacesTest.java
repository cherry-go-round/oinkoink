package com.oinkoink.domain.member.savedplace.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.stream.LongStream;

import org.junit.jupiter.api.Test;

/** 저장 장소 루트의 규칙(-508 U7·U8, -674): 회원당 5개까지, 칩 이름은 회원 안에서 하나, 남의 장소는 없는 장소다. */
class SavedPlacesTest {
    private static final long MEMBER_ID = 1L;

    @Test
    void placeCanBeAddedBelowTheLimit() {
        SavedPlaces places = placesOf(4);

        assertThatCode(() -> places.verifyCanAdd("새 장소")).doesNotThrowAnyException();
    }

    @Test
    void placeCannotBeAddedAtTheLimit() {
        SavedPlaces places = placesOf(SavedPlaces.MAX_COUNT);

        assertThatThrownBy(() -> places.verifyCanAdd("새 장소")).isInstanceOf(SavedPlaceLimitExceededException.class);
    }

    @Test
    void placeCannotBeAddedWithAnExistingLabel() {
        SavedPlaces places = placesOf(2);

        assertThatThrownBy(() -> places.verifyCanAdd("장소1")).isInstanceOf(SavedPlaceLabelDuplicatedException.class);
    }

    @Test
    void placeKeepsItsOwnLabelWhenChanged() {
        SavedPlaces places = placesOf(2);

        assertThatCode(() -> places.verifyCanChange(1L, "장소1")).doesNotThrowAnyException();
    }

    @Test
    void placeCannotTakeTheLabelOfAnotherPlace() {
        SavedPlaces places = placesOf(2);

        assertThatThrownBy(() -> places.verifyCanChange(1L, "장소2"))
            .isInstanceOf(SavedPlaceLabelDuplicatedException.class);
    }

    @Test
    void placeOfAnotherMemberIsNotFound() {
        SavedPlaces places = placesOf(2);

        assertThatThrownBy(() -> places.verifyCanChange(99L, "새 이름")).isInstanceOf(SavedPlaceNotFoundException.class);
        assertThatThrownBy(() -> places.getPlace(99L)).isInstanceOf(SavedPlaceNotFoundException.class);
        assertThat(places.getPlace(2L).label()).isEqualTo("장소2");
    }

    /** id가 1부터 count까지이고 칩 이름이 「장소1」…인 목록 */
    private static SavedPlaces placesOf(int count) {
        List<SavedPlace> places = LongStream.rangeClosed(1, count)
            .mapToObj(id -> new SavedPlace(id, "장소" + id, "이름" + id, null, 37.5, 127.0))
            .toList();
        return new SavedPlaces(MEMBER_ID, places);
    }
}
