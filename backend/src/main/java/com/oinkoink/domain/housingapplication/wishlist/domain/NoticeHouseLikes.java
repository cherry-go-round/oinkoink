package com.oinkoink.domain.housingapplication.wishlist.domain;

import java.util.List;
import java.util.Objects;

import org.jspecify.annotations.Nullable;

/**
 * 공고별 찜(애그리거트 구조 「공고별 찜」의 루트, ADR 0021). 한 회원이 한 공고에서 찜한 주택들과 그중 저장한 주택(화면 「저장됨」)이다.
 *
 * <p>불변 조건: 같은 찜한 주택은 하나다(표의 UNIQUE), 저장한 주택은 하나 이하이고 늘 찜한 주택 중 하나다(-535 F4). 이 객체는
 * 저장을 어디서 어디로 옮길지만 정하고, 저장소가 그 결과를 한 트랜잭션에 반영한다.
 */
public final class NoticeHouseLikes {
    private final List<LikedHouse> likedHouses;
    private final @Nullable LikedHouse savedHouse;

    /**
     * @param likedHouses 회원이 그 공고에서 찜한 주택. 지금 차수에 없는 주택도 들어 있을 수 있다
     * @param savedHouse 그중 저장한 주택. 없으면 null
     * @throws IllegalArgumentException 저장한 주택이 찜한 주택에 없다(불변 조건 위반, 저장소 오류)
     */
    public NoticeHouseLikes(List<LikedHouse> likedHouses, @Nullable LikedHouse savedHouse) {
        if (savedHouse != null && !likedHouses.contains(savedHouse)) {
            throw new IllegalArgumentException("저장한 주택은 찜한 주택 중 하나여야 합니다.");
        }
        this.likedHouses = List.copyOf(likedHouses);
        this.savedHouse = savedHouse;
    }

    /**
     * 이 주택을 공고의 저장한 주택으로 고른다(04-2 「저장하기」, 06 「다시 고르기」 뒤).
     *
     * @return 저장을 옮길 내용. 이미 이 주택이 저장돼 있으면 {@link SavedHouseChange#unchanged()}가 true다
     * @throws HouseNotLikedException 찜하지 않은 주택
     */
    public SavedHouseChange saveHouse(LikedHouse house) {
        if (!likedHouses.contains(house)) {
            throw new HouseNotLikedException();
        }
        return new SavedHouseChange(savedHouse, house);
    }

    /**
     * 저장한 주택을 바꾸는 내용.
     *
     * @param previous 지금 저장한 주택. 없으면 null
     * @param next 새로 저장할 주택
     */
    public record SavedHouseChange(@Nullable LikedHouse previous, LikedHouse next) {

        /** 같은 주택을 다시 저장하면 바꿀 것이 없다(F4 멱등) */
        public boolean unchanged() {
            return Objects.equals(previous, next);
        }
    }
}
