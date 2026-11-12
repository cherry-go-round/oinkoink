package com.oinkoink.domain.notice.search.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

class RegionSelectionTest {

    @Test
    void provinceSelectionIncludesAllDistrictsAndNotAnotherProvince() {
        assertThat(RegionSelection.matchesAny(List.of("11000"), List.of("11680", "11740"), false)).isTrue();
        assertThat(RegionSelection.matchesAny(List.of("11000"), List.of("41110"), false)).isFalse();
    }

    @Test
    void citySelectionIncludesItsGeneralDistrictsAndProvinceWideNotices() {
        assertThat(RegionSelection.matches("41110", "41111")).isTrue();
        assertThat(RegionSelection.matches("41111", "41110")).isTrue();
        assertThat(RegionSelection.matches("41110", "41000")).isTrue();
        assertThat(RegionSelection.matches("41110", "41130")).isFalse();
    }

    @Test
    void emptyAndNationwideDoNotTurnUnknownIntoRegionalMatches() {
        assertThat(RegionSelection.matchesAny(List.of(), List.of(), false)).isTrue();
        assertThat(RegionSelection.matchesAny(List.of("ALL"), List.of(), false)).isTrue();
        assertThat(RegionSelection.matchesAny(List.of("11680"), List.of(), true)).isTrue();
        assertThat(RegionSelection.matchesAny(List.of("11680"), List.of(), false)).isFalse();
    }
}
