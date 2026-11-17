package com.oinkoink.domain.notice.detail.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class HouseTypeKeyRuleTest {

    @ParameterizedTest(name = "{0} ↔ {1} → {2}")
    @CsvSource(delimiter = '|', nullValues = "null", textBlock = """
        16AS        | 16AS                  | true
        21AH/21AL   | 21AH/21AL             | true
        25A         | 25A,25B               | true
        36B/36C     | 36B                   | true
        44A         | 44A/44A-1/44A-2/44A-3 | true
        44A         | 44A-S~44R-S           | false
        26A         | 26A-1                 | false
        41A/41B     | 41C                   | false
        26A/26B     | 26B/26C               | false
        26A         | null                  | false
        null        | null                  | false
        """)
    void matchesWhenOneSideContainsTheOther(@Nullable String left, @Nullable String right, boolean expected) {
        assertThat(HouseTypeKeyRule.matches(left, right)).isEqualTo(expected);
        assertThat(HouseTypeKeyRule.matches(right, left)).isEqualTo(expected);
    }
}
