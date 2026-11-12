package com.oinkoink.domain.notice.detail.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.oinkoink.domain.notice.detail.domain.JeonseEstimateCalculator.Input;
import com.oinkoink.domain.notice.detail.domain.JeonseTable.Axis;

class JeonseEstimateCalculatorTest {

    private static final String BASIS = "월 임대료 = (전세보증금 - 임대보증금) × 연이율 ÷ 12. 10원 미만 절사";

    @ParameterizedTest
    @CsvSource({"원 미만 절사,69416", "원 미만 반올림,69417", "100원 미만 절사,69400"})
    void appliesOnlyExplicitRoundingAtTheFinalMonthlyAmount(String rounding, long rent) {
        var result = JeonseEstimateCalculator.calculate(new Input("AT-1", "CAPITAL", 1, 50000000),
            1000000, "월 임대료 = (전세보증금 - 임대보증금) × 연이율 ÷ 12. " + rounding, tables());
        assertThat(result.monthlyRent()).isEqualTo(rent);
    }

    @ParameterizedTest
    @CsvSource({"41000000,0.012,40000", "41000001,0.017,56660",
        "61000000,0.017,85000", "61000001,0.022,110000"})
    void interestBandUsesOpenLowerAndClosedUpperBoundary(long amount, String rate, long rent) {
        var result = JeonseEstimateCalculator.calculate(new Input("AT-1", "CAPITAL", 1, amount),
            1000000, BASIS, tables());
        assertThat(result.interestRate()).isEqualByComparingTo(rate);
        assertThat(result.monthlyRent()).isEqualTo(rent);
    }

    @ParameterizedTest
    @CsvSource({"CAPITAL,1,120000000", "METRO,1,95000000", "PROVINCE,1,85000000",
        "CAPITAL,2,150000000", "CAPITAL,3,200000000", "CAPITAL,4,200000000"})
    void selectsRegionAndOccupantLimitAndAddsExcessToSelfPayment(String region, int size, long limit) {
        var result = JeonseEstimateCalculator.calculate(new Input("AT-1", region, size, 250000000),
            1000000, BASIS, tables());
        assertThat(result.supportLimit()).isEqualTo(limit);
        assertThat(result.supportAmount()).isEqualTo(limit);
        assertThat(result.selfPayment()).isEqualTo(250000000 - limit);
    }

    @ParameterizedTest
    @CsvSource({"120999999,119999999,1000000", "121000000,120000000,1000000",
        "121000001,120000000,1000001", "1000000,0,1000000"})
    void capsSupportPrincipalWithoutLosingWon(long amount, long support, long payment) {
        var result = JeonseEstimateCalculator.calculate(new Input("AT-1", "CAPITAL", 1, amount),
            1000000, BASIS, tables());
        assertThat(result.supportAmount()).isEqualTo(support);
        assertThat(result.selfPayment()).isEqualTo(payment);
    }

    /** AI 추출이 쓰는 메모(S15P31A303-395)로 청년 공고 예시를 맞춘다. 우대금리는 입력에 없어 기본 금리다. */
    @Test
    void extractedNoteReproducesNoticeExample() {
        String note = "월임대료 = (전세보증금 - 임대보증금) × 연이율 ÷ 12. 10원 미만 절사";
        var input = new Input("AT-1", "CAPITAL", 1, 120000000);

        var base = JeonseEstimateCalculator.calculate(input, 1000000, note, tables());
        assertThat(base.interestRate()).isEqualByComparingTo("0.022");
        assertThat(base.monthlyRent()).isEqualTo(218160);

        // 공고 예시 168,580원은 청년 1순위 우대를 뺀 1.7%로 계산한 값이다
        List<JeonseTable> tables = List.of(tables().getFirst(),
            new JeonseTable("LEASE_INTEREST_RATE", "LEASE_INTEREST_RATE|YOUTH|GENERAL|DEFAULT",
                List.of(new Axis("support_amount", List.of(">60000000"))),
                Map.of(">60000000", 1.7), "percent", List.of("C-2")));
        var example = JeonseEstimateCalculator.calculate(input, 1000000, note, tables);
        assertThat(example.monthlyRent()).isEqualTo(168580);
        assertThat(example.rounding()).isEqualTo("FLOOR_10_WON");
    }

    @Test
    void selfPaymentTableOverridesFixedDeposit() {
        List<JeonseTable> tables = new ArrayList<>(tables());
        tables.add(new JeonseTable("SELF_PAYMENT", "SELF_PAYMENT|YOUTH|GENERAL|DEFAULT", List.of(),
            Map.of("", 2000000), "KRW", List.of("C-3")));
        var result = JeonseEstimateCalculator.calculate(new Input("AT-1", "CAPITAL", 1, 42000000),
            1000000, BASIS, tables);
        assertThat(result.supportAmount()).isEqualTo(40000000);
        assertThat(result.selfPayment()).isEqualTo(2000000);
    }

    @Test
    void rejectsMissingOrAmbiguousCriteriaAndUnknownAxis() {
        Input input = new Input("AT-1", "CAPITAL", 1, 50000000);
        assertThatThrownBy(() -> JeonseEstimateCalculator.calculate(input, 1000000, BASIS, List.of()))
            .isInstanceOf(IllegalArgumentException.class);
        List<JeonseTable> duplicate = new ArrayList<>(tables());
        duplicate.add(tables().getFirst());
        assertThatThrownBy(() -> JeonseEstimateCalculator.calculate(input, 1000000, BASIS, duplicate))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> JeonseEstimateCalculator.calculate(
            new Input("AT-1", "OTHER", 1, 50000000), 1000000, BASIS, tables()))
            .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void neverDefaultsMissingRoundingOrExecutesUnknownFormula() {
        Input input = new Input("AT-1", "CAPITAL", 1, 50000000);
        assertThatThrownBy(() -> JeonseEstimateCalculator.calculate(input, 1000000,
            "월 임대료 = (전세보증금 - 임대보증금) × 연이율 ÷ 12", tables()))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> JeonseEstimateCalculator.calculate(input, 1000000,
            "다른 산식. 10원 미만 절사", tables())).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> JeonseEstimateCalculator.calculate(input, 1000000,
            "월 임대료 = (전세보증금 - 임대보증금) × 연이율 ÷ 12. 1000원 미만 절사", tables()))
            .isInstanceOf(IllegalArgumentException.class);
    }

    private static List<JeonseTable> tables() {
        return List.of(
            new JeonseTable("SUPPORT_LIMIT", "SUPPORT_LIMIT|YOUTH|GENERAL|DEFAULT",
                List.of(new Axis("region", List.of("CAPITAL", "METRO", "PROVINCE")),
                    new Axis("occupants", List.of("1", "2", "3+"))),
                Map.of("CAPITAL|1", 120000000, "METRO|1", 95000000, "PROVINCE|1", 85000000,
                    "CAPITAL|2", 150000000, "CAPITAL|3+", 200000000), "KRW", List.of("C-1")),
            new JeonseTable("LEASE_INTEREST_RATE", "LEASE_INTEREST_RATE|YOUTH|GENERAL|DEFAULT",
                List.of(new Axis("support_amount", List.of("<=40000000", "40000000-60000000", ">60000000"))),
                Map.of("<=40000000", 1.2, "40000000-60000000", 1.7, ">60000000", 2.2),
                "percent", List.of("C-2")));
    }
}
