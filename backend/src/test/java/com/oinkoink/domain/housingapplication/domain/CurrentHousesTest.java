package com.oinkoink.domain.housingapplication.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.domain.CurrentHouses.House;

/**
 * 주택 키(이름표 × 주택형) ↔ 지금 차수의 주택 바꾸기. 찜한 주택(-534, ADR 0021)과 신청 기록의 실제 신청 대상(-561)이 같은
 * 기준이다.
 */
class CurrentHousesTest {
    private static final String GANGDONG = "강동리엔파크 14단지|강동구";

    private final CurrentHouses houses = new CurrentHouses(
        Map.of("RU-03", GANGDONG, "RU-12", "방화스카이포레|강서구"),
        Set.of(new House("RU-03", "29S"), new House("RU-03", "36"), new House("RU-12", "29")));

    @Test
    void offeredHouseTurnsIntoLikedHouse() {
        assertThat(houses.findLikedHouse(new House("RU-03", "36"))).contains(new LikedHouse(GANGDONG, "36"));
    }

    @Test
    void houseTypeWithoutAllocationOrUnknownUnitIsNotLikeable() {
        assertThat(houses.findLikedHouse(new House("RU-03", "29"))).isEmpty();
        assertThat(houses.findLikedHouse(new House("RU-99", "29"))).isEmpty();
    }

    @Test
    void likedHouseFollowsNaturalKeyToTheCurrentUnitId() {
        CurrentHouses reextracted = new CurrentHouses(
            Map.of("RU-07", GANGDONG), Set.of(new House("RU-07", "36")));

        assertThat(reextracted.findHouse(new LikedHouse(GANGDONG, "36"))).contains(new House("RU-07", "36"));
    }

    @Test
    void likedHouseIsHiddenWhenNaturalKeyOrAllocationIsGone() {
        assertThat(houses.findHouse(new LikedHouse("강동리엔파크 14단지|송파구", "36"))).isEmpty();
        assertThat(houses.findHouse(new LikedHouse(GANGDONG, "59"))).isEmpty();
        assertThat(CurrentHouses.none().findHouse(new LikedHouse(GANGDONG, "36"))).isEmpty();
    }

    @Test
    void appliedHouseFollowsTheSameRuleAsLikedHouse() {
        CurrentHouses reextracted = new CurrentHouses(
            Map.of("RU-07", GANGDONG), Set.of(new House("RU-07", "36")));

        assertThat(reextracted.findHouse(new AppliedHouse(GANGDONG, "36"))).contains(new House("RU-07", "36"));
        assertThat(reextracted.findHouse(new AppliedHouse(GANGDONG, "59"))).isEmpty();
    }
}
