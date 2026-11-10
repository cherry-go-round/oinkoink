package com.oinkoink.domain.housingapplication.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.domain.HouseRentRule.Applies;
import com.oinkoink.domain.housingapplication.domain.HouseRentRule.Range;
import com.oinkoink.domain.housingapplication.domain.HouseRentRule.Rent;
import com.oinkoink.domain.housingapplication.domain.HouseRentRule.RentChoice;
import com.oinkoink.domain.housingapplication.domain.HouseRentRule.RentRow;

/** 찜 카드 금액 고르기(-534 D3). 금액은 은뜨락 39형(소득 있음 9,720만·38.9만, 소득 없음 9,180만·36.7만)을 쓴다. */
class HouseRentRuleTest {
    private static final RentRow INCOME_PRESENT = new RentRow(true, 97_200_000L, 389_000L, Applies.UNKNOWN);
    private static final RentRow INCOME_ABSENT = new RentRow(true, 91_800_000L, 367_000L, Applies.UNKNOWN);

    @Test
    void noPresentRowGivesNoAmount() {
        assertThat(HouseRentRule.choose(List.of())).isEqualTo(new RentChoice(null, null, false));
        RentRow individualNotice = new RentRow(false, null, null, Applies.YES);
        assertThat(HouseRentRule.choose(List.of(individualNotice))).isEqualTo(new RentChoice(null, null, false));
    }

    @Test
    void singleRowIsUsedEvenIfItsConditionIsUnknown() {
        RentChoice choice = HouseRentRule.choose(List.of(INCOME_PRESENT, new RentRow(false, null, null, Applies.YES)));

        assertThat(choice).isEqualTo(new RentChoice(new Rent(97_200_000L, 389_000L), null, false));
    }

    @Test
    void rowThatAppliesToMemberIsChosenAmongSeveral() {
        RentChoice choice = HouseRentRule.choose(List.of(
            withApplies(INCOME_PRESENT, Applies.NO),
            withApplies(INCOME_ABSENT, Applies.YES)));

        assertThat(choice).isEqualTo(new RentChoice(new Rent(91_800_000L, 367_000L), null, false));
    }

    @Test
    void severalRowsWithoutOneMatchGiveRangeAndConditionalFlag() {
        RentChoice unknown = HouseRentRule.choose(List.of(INCOME_PRESENT, INCOME_ABSENT));
        RentChoice bothApply = HouseRentRule.choose(List.of(
            withApplies(INCOME_PRESENT, Applies.YES),
            withApplies(INCOME_ABSENT, Applies.YES)));

        HouseRentRule.RentRange range = new HouseRentRule.RentRange(
            new Range(91_800_000L, 97_200_000L), new Range(367_000L, 389_000L));
        assertThat(unknown).isEqualTo(new RentChoice(null, range, true));
        assertThat(bothApply).isEqualTo(new RentChoice(null, range, true));
    }

    @Test
    void rowsThatDoNotApplyAreLeftOutOfRangeWhileOthersRemain() {
        RentRow other = new RentRow(true, 121_600_000L, 486_000L, Applies.NO);

        RentChoice choice = HouseRentRule.choose(List.of(other, INCOME_PRESENT, INCOME_ABSENT));
        RentChoice allExcluded = HouseRentRule.choose(List.of(
            other, withApplies(INCOME_PRESENT, Applies.NO)));

        assertThat(choice.range()).isEqualTo(new HouseRentRule.RentRange(
            new Range(91_800_000L, 97_200_000L), new Range(367_000L, 389_000L)));
        assertThat(allExcluded.range()).isEqualTo(new HouseRentRule.RentRange(
            new Range(97_200_000L, 121_600_000L), new Range(389_000L, 486_000L)));
    }

    @Test
    void rangeLeavesOutColumnsWithoutAnyValue() {
        RentChoice choice = HouseRentRule.choose(List.of(
            new RentRow(true, 50_000_000L, null, Applies.UNKNOWN),
            new RentRow(true, 60_000_000L, null, Applies.UNKNOWN)));

        assertThat(choice.range()).isEqualTo(new HouseRentRule.RentRange(new Range(50_000_000L, 60_000_000L), null));
    }

    private static RentRow withApplies(RentRow row, Applies applies) {
        return new RentRow(row.present(), row.deposit(), row.monthlyRent(), applies);
    }
}
