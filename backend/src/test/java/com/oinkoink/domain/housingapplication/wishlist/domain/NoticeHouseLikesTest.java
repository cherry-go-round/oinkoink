package com.oinkoink.domain.housingapplication.wishlist.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.wishlist.domain.NoticeHouseLikes.SavedHouseChange;

/** 공고별 찜 루트의 저장 규칙(-535 D4·D5): 저장은 찜한 주택에만, 공고마다 하나다. */
class NoticeHouseLikesTest {
    private static final LikedHouse BANGHWA = new LikedHouse("방화스카이포레|강서구", "29");
    private static final LikedHouse EUNTTEURAK = new LikedHouse("은뜨락 (서울리츠1호)|은평구", "39");

    @Test
    void likedHouseCanBeSavedWhenNothingIsSaved() {
        SavedHouseChange change = new NoticeHouseLikes(List.of(BANGHWA, EUNTTEURAK), null).saveHouse(EUNTTEURAK);

        assertThat(change.previous()).isNull();
        assertThat(change.next()).isEqualTo(EUNTTEURAK);
        assertThat(change.unchanged()).isFalse();
    }

    @Test
    void savingAnotherLikedHouseMovesTheSavedMark() {
        SavedHouseChange change = new NoticeHouseLikes(List.of(BANGHWA, EUNTTEURAK), BANGHWA).saveHouse(EUNTTEURAK);

        assertThat(change.previous()).isEqualTo(BANGHWA);
        assertThat(change.next()).isEqualTo(EUNTTEURAK);
        assertThat(change.unchanged()).isFalse();
    }

    @Test
    void savingTheSavedHouseAgainChangesNothing() {
        SavedHouseChange change = new NoticeHouseLikes(List.of(BANGHWA, EUNTTEURAK), BANGHWA).saveHouse(BANGHWA);

        assertThat(change.unchanged()).isTrue();
        assertThat(change.previous()).isEqualTo(BANGHWA);
    }

    @Test
    void houseThatIsNotLikedCannotBeSaved() {
        NoticeHouseLikes likes = new NoticeHouseLikes(List.of(BANGHWA), null);

        assertThatThrownBy(() -> likes.saveHouse(EUNTTEURAK)).isInstanceOf(HouseNotLikedException.class);
        assertThatThrownBy(() -> likes.saveHouse(new LikedHouse("방화스카이포레|강서구", "39")))
            .as("같은 단지라도 주택형이 다르면 다른 주택")
            .isInstanceOf(HouseNotLikedException.class);
    }

    @Test
    void savedHouseOutsideLikesBreaksTheInvariant() {
        assertThatThrownBy(() -> new NoticeHouseLikes(List.of(BANGHWA), EUNTTEURAK))
            .isInstanceOf(IllegalArgumentException.class);
    }
}
