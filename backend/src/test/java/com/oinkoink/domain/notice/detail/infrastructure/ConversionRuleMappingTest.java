package com.oinkoink.domain.notice.detail.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.notice.detail.domain.ConversionDirection;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.LimitKind;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.RoundingPolicy;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.TargetKind;

import tools.jackson.databind.json.JsonMapper;

/** JSON 조회 경계에서 코드를 enum으로 읽고 누락·미지원 값의 의미를 보존한다. */
class ConversionRuleMappingTest {

    private final JsonMapper mapper = JsonMapper.builder().build();

    @Test
    void readsEnumFieldsAndNumericLimitBeforeCreatingDomainRule() {
        DepositConversionRule rule = JdbcNoticeQueryRepository.toConversionRule(mapper.readTree("""
            {"direction":"DEPOSIT_DECREASE","applies_to":{"kind":"HOUSE_TYPE","ref":"26A"},
             "limit":{"kind":"RATIO_OF_DEPOSIT","value":0.5},"rounding":"ROUND_WON"}
            """));
        assertThat(rule.direction()).isEqualTo(ConversionDirection.DEPOSIT_DECREASE);
        assertThat(rule.target().kind()).isEqualTo(TargetKind.HOUSE_TYPE);
        assertThat(rule.target().ref()).isEqualTo("26A");
        assertThat(rule.limit()).isNotNull();
        var limit = java.util.Objects.requireNonNull(rule.limit());
        assertThat(limit.kind()).isEqualTo(LimitKind.RATIO_OF_DEPOSIT);
        assertThat(limit.numericValue()).isEqualByComparingTo(new BigDecimal("0.5"));
        assertThat(rule.rounding().policy()).isEqualTo(RoundingPolicy.ROUND_WON);
        assertThat(rule.rounding().source()).isEqualTo("ROUND_WON");
    }

    @Test
    void unknownCodesArePreservedAsUnsupportedRatherThanFailingLookup() {
        DepositConversionRule rule = JdbcNoticeQueryRepository.toConversionRule(mapper.readTree("""
            {"direction":"FUTURE_DIRECTION","applies_to":{"kind":"FUTURE_TARGET"},
             "limit":{"kind":"FUTURE_LIMIT","value":"unresolved"},"rounding":"10원 미만 절사"}
            """));
        assertThat(rule.direction()).isEqualTo(ConversionDirection.UNSUPPORTED);
        assertThat(rule.target().kind()).isEqualTo(TargetKind.UNSUPPORTED);
        assertThat(java.util.Objects.requireNonNull(rule.limit()).kind()).isEqualTo(LimitKind.UNSUPPORTED);
        assertThat(rule.rounding().policy()).isEqualTo(RoundingPolicy.UNSUPPORTED);
        assertThat(rule.rounding().source()).isEqualTo("10원 미만 절사");
    }

    @Test
    void absentAndUnstatedRoundingKeepTheExistingFloorDefault() {
        assertThat(JdbcNoticeQueryRepository.toConversionRule(mapper.readTree("{}")).rounding().policy())
            .isEqualTo(RoundingPolicy.FLOOR_WON);
        for (String value : new String[] {"null", "13", "\"\"", "\"NOT_STATED\""}) {
            DepositConversionRule rule = JdbcNoticeQueryRepository.toConversionRule(
                mapper.readTree("{\"rounding\":" + value + "}"));
            assertThat(rule.direction()).isEqualTo(ConversionDirection.UNSUPPORTED);
            assertThat(rule.rounding().policy()).isEqualTo(RoundingPolicy.FLOOR_WON);
            assertThat(rule.rounding().source()).isEqualTo("FLOOR_WON");
        }
    }
}
