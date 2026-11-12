package com.oinkoink.domain.notice.detail.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

import org.jspecify.annotations.Nullable;

/** 원 단위 끝점과 방향별 월임대료를 계산한다. 절사는 최종 월임대료에만 적용한다. */
public final class DepositConversionCalculator {

    private static final BigDecimal MONTHS = BigDecimal.valueOf(12);

    private DepositConversionCalculator() {
    }

    public record Base(long deposit, long monthlyRent) {
    }

    public record Step(long deposit, long monthlyRent) {
    }

    /** 불완전한 기준은 추측하지 않고 IllegalArgumentException으로 알린다. */
    public static List<Step> calculateSteps(Base base, DepositConversionRule rule, @Nullable Long tableDeposit) {
        Criteria criteria = Criteria.from(base, rule);
        try {
            long maximumChange = calculateMaximumChange(base, criteria, tableDeposit);
            return createSteps(base, criteria, maximumChange);
        } catch (ArithmeticException exception) {
            throw new IllegalArgumentException("전환 금액 범위 초과", exception);
        }
    }

    /** 검증한 기준을 한 번만 해석해 한도 계산과 단계 생성에서 함께 사용한다. */
    private record Criteria(
        BigDecimal annualRate,
        long stepAmount,
        DepositConversionRule.Limit limit,
        ConversionDirection direction,
        @Nullable Long rentFloor,
        RoundingMode roundingMode) {

        private static Criteria from(Base base, DepositConversionRule rule) {
            BigDecimal rate = rule.annualRate();
            Long unit = rule.stepAmount();
            DepositConversionRule.Limit limit = rule.limit();
            if (base.deposit() < 0 || base.monthlyRent() < 0 || rate == null || rate.signum() <= 0
                || unit == null || unit <= 0 || limit == null) {
                throw new IllegalArgumentException("전환 기준 누락");
            }
            ConversionDirection direction = rule.direction();
            if (direction == ConversionDirection.UNSUPPORTED) {
                throw new IllegalArgumentException("알 수 없는 방향");
            }
            return new Criteria(rate, unit, limit, direction, rule.rentFloor(), rule.rounding().policy().toMode());
        }
    }

    private static long calculateMaximumChange(Base base, Criteria criteria, @Nullable Long tableDeposit) {
        BigDecimal maximum = calculateRuleLimit(base, criteria, tableDeposit);
        maximum = applyTableLimit(base, criteria, tableDeposit, maximum);
        maximum = maximum.min(calculateAmountLimit(base, criteria));
        long end = maximum.setScale(0, RoundingMode.FLOOR).longValueExact();
        if (end < 0) {
            throw new IllegalArgumentException("기본 금액 밖의 한도");
        }
        return end;
    }

    private static BigDecimal calculateRuleLimit(Base base, Criteria criteria, @Nullable Long tableDeposit) {
        BigDecimal rent = BigDecimal.valueOf(base.monthlyRent());
        BigDecimal deposit = BigDecimal.valueOf(base.deposit());
        DepositConversionRule.Limit limit = criteria.limit();
        return switch (limit.kind()) {
            case TABLE -> {
                // 추출 TABLE.value는 표 조항 ID일 수 있으므로 해당 행의 표 금액을 우선한다.
                BigDecimal endpoint = limit.tableEndpoint(tableDeposit);
                yield criteria.direction().increasesDeposit() ? endpoint.subtract(deposit) : deposit.subtract(endpoint);
            }
            case RATIO_OF_RENT -> rent.multiply(ratio(limit.numericValue())).multiply(MONTHS)
                .divide(criteria.annualRate(), 0, RoundingMode.FLOOR);
            case MONTHS_OF_RENT -> rent.multiply(positive(limit.numericValue()));
            case RATIO_OF_DEPOSIT -> deposit.multiply(ratio(limit.numericValue()));
            case UNSUPPORTED -> throw new IllegalArgumentException("알 수 없는 한도");
        };
    }

    /** 비율 규정과 같은 방향의 공고 표 끝점이 함께 있으면 둘 다 한도로 적용한다. */
    private static BigDecimal applyTableLimit(Base base, Criteria criteria, @Nullable Long tableDeposit,
        BigDecimal maximum) {
        if (tableDeposit == null) {
            return maximum;
        }
        BigDecimal deposit = BigDecimal.valueOf(base.deposit());
        BigDecimal endpoint = BigDecimal.valueOf(tableDeposit);
        BigDecimal delta = criteria.direction().increasesDeposit()
            ? endpoint.subtract(deposit) : deposit.subtract(endpoint);
        return delta.signum() >= 0 ? maximum.min(delta) : maximum;
    }

    /** 증액은 월임대료 하한, 감액은 보증금 0원을 기준으로 조정액을 제한한다. */
    private static BigDecimal calculateAmountLimit(Base base, Criteria criteria) {
        if (!criteria.direction().increasesDeposit()) {
            return BigDecimal.valueOf(base.deposit());
        }
        Long rentFloor = criteria.rentFloor();
        long floor = rentFloor == null ? 0 : rentFloor;
        if (floor < 0) {
            throw new IllegalArgumentException("유효하지 않은 하한");
        }
        return BigDecimal.valueOf(base.monthlyRent()).subtract(BigDecimal.valueOf(floor)).multiply(MONTHS)
            .divide(criteria.annualRate(), 0, RoundingMode.FLOOR);
    }

    /** 기본 금액을 제외한 단위별 단계와 단위에 맞지 않는 한도 끝점을 생성한다. */
    private static List<Step> createSteps(Base base, Criteria criteria, long end) {
        List<Step> steps = new ArrayList<>();
        for (long delta = criteria.stepAmount(); delta < end;) {
            steps.add(createStep(base, criteria, delta));
            if (end - delta <= criteria.stepAmount()) {
                break;
            }
            delta = Math.addExact(delta, criteria.stepAmount());
        }
        if (end > 0) {
            steps.add(createStep(base, criteria, end));
        }
        return steps;
    }

    private static BigDecimal positive(BigDecimal number) {
        if (number.signum() <= 0) {
            throw new IllegalArgumentException("한도는 양수여야 함");
        }
        return number;
    }

    private static BigDecimal ratio(BigDecimal value) {
        BigDecimal number = positive(value);
        if (number.compareTo(BigDecimal.ONE) > 0) {
            throw new IllegalArgumentException("비율은 1 이하여야 함");
        }
        return number;
    }

    private static Step createStep(Base base, Criteria criteria, long delta) {
        BigDecimal change = BigDecimal.valueOf(delta).multiply(criteria.annualRate());
        BigDecimal annualRent = BigDecimal.valueOf(base.monthlyRent()).multiply(MONTHS);
        BigDecimal numerator = criteria.direction().increasesDeposit()
            ? annualRent.subtract(change) : annualRent.add(change);
        long deposit = criteria.direction().increasesDeposit()
            ? Math.addExact(base.deposit(), delta) : base.deposit() - delta;
        return new Step(deposit, numerator.divide(MONTHS, 0, criteria.roundingMode()).longValueExact());
    }

}
