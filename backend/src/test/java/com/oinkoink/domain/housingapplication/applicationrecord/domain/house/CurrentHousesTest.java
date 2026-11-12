package com.oinkoink.domain.housingapplication.applicationrecord.domain.house;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.CurrentHouses.House;

/** 신청 기록의 실제 신청 대상(이름표 × 주택형, -561) → 지금 차수의 주택 바꾸기. 찜한 주택(wishlist)과 같은 기준이다. */
class CurrentHousesTest {
    private static final String GANGDONG = "강동리엔파크 14단지|강동구";

    private final CurrentHouses houses = new CurrentHouses(
        Map.of("RU-03", GANGDONG, "RU-12", "방화스카이포레|강서구"),
        Set.of(new House("RU-03", "29S"), new House("RU-03", "36"), new House("RU-12", "29")));

    @Test
    void appliedHouseFollowsNaturalKeyToTheCurrentUnitId() {
        CurrentHouses reextracted = new CurrentHouses(
            Map.of("RU-07", GANGDONG), Set.of(new House("RU-07", "36")));

        assertThat(reextracted.findHouse(new AppliedHouse(GANGDONG, "36"))).contains(new House("RU-07", "36"));
        assertThat(reextracted.findHouse(new AppliedHouse(GANGDONG, "59"))).isEmpty();
    }

    @Test
    void appliedHouseIsHiddenWhenNaturalKeyOrAllocationIsGone() {
        assertThat(houses.findHouse(new AppliedHouse("강동리엔파크 14단지|송파구", "36"))).isEmpty();
        assertThat(houses.findHouse(new AppliedHouse(GANGDONG, "59"))).isEmpty();
        assertThat(CurrentHouses.none().findHouse(new AppliedHouse(GANGDONG, "36"))).isEmpty();
    }
}
