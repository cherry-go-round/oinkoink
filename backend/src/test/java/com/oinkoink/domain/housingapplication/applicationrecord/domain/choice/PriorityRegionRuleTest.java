package com.oinkoink.domain.housingapplication.applicationrecord.domain.choice;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

/** 선정순위 선택지의 거주 지역 요약(-672). 예는 공주시 국민임대의 순위 규칙이다. */
class PriorityRegionRuleTest {

    @Test
    void oneRegionIsShownInFull() {
        assertThat(PriorityRegionRule.describe(List.of("대전광역시 유성구"), false)).isEqualTo("대전광역시 유성구 거주");
    }

    @Test
    void manyRegionsShowTheFirstTwoWithoutProvinceAndTheRestCount() {
        List<String> nearby = List.of("충청남도 천안시", "충청남도 아산시", "충청남도 계룡시", "충청남도 논산시", "충청남도 부여군",
            "충청남도 청양군");

        assertThat(PriorityRegionRule.describe(nearby, false)).isEqualTo("천안시·아산시 외 4곳 거주");
    }

    @Test
    void twoRegionsHaveNoRestCountAndProvinceOnlyNamesStay() {
        assertThat(PriorityRegionRule.describe(List.of("서울특별시", "인천광역시"), false)).isEqualTo("서울특별시·인천광역시 거주");
    }

    @Test
    void residenceOnlyInsideNotIsTheRemainingArea() {
        assertThat(PriorityRegionRule.describe(List.of(), true)).isEqualTo("그 밖의 지역 거주");
    }

    @Test
    void ruleWithoutResidenceHasNoLabel() {
        assertThat(PriorityRegionRule.describe(List.of(), false)).isNull();
    }
}
