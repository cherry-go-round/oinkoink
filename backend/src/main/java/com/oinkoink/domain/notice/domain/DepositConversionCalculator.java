package com.oinkoink.domain.notice.domain;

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
        BigDecimal rate = rule.annualRate();
        Long unit = rule.stepAmount();
        DepositConversionRule.Limit limit = rule.limit();
        if (base.deposit() < 0 || base.monthlyRent() < 0 || rate == null || rate.signum() <= 0
            || unit == null || unit <= 0 || limit == null) {
            throw new IllegalArgumentException("전환 기준 누락");
        }
        boolean increase = switch (rule.direction()) {
            case "DEPOSIT_INCREASE" -> true;
            case "DEPOSIT_DECREASE" -> false;
            default -> throw new IllegalArgumentException("알 수 없는 방향");
        };
        BigDecimal rent = BigDecimal.valueOf(base.monthlyRent());
        BigDecimal deposit = BigDecimal.valueOf(base.deposit());
        try {
            BigDecimal maximum = switch (limit.kind()) {
                case "TABLE" -> {
                    // 추출 TABLE.value는 표 조항 ID일 수 있으므로 해당 행의 표 금액을 우선한다.
                    BigDecimal endpoint = tableDeposit == null ? new BigDecimal(limit.value())
                        : BigDecimal.valueOf(tableDeposit);
                    yield increase ? endpoint.subtract(deposit) : deposit.subtract(endpoint);
                }
                case "RATIO_OF_RENT" -> rent.multiply(ratio(limit.value())).multiply(MONTHS)
                    .divide(rate, 0, RoundingMode.FLOOR);
                case "MONTHS_OF_RENT" -> rent.multiply(positive(limit.value()));
                case "RATIO_OF_DEPOSIT" -> deposit.multiply(ratio(limit.value()));
                default -> throw new IllegalArgumentException("알 수 없는 한도");
            };
            // 비율 규정과 공고 표 끝점이 함께 있으면 둘 다 한도로 적용한다.
            if (tableDeposit != null) {
                BigDecimal tableDelta = increase ? BigDecimal.valueOf(tableDeposit).subtract(deposit)
                    : deposit.subtract(BigDecimal.valueOf(tableDeposit));
                if (tableDelta.signum() >= 0) {
                    maximum = maximum.min(tableDelta);
                }
            }
            if (increase) {
                Long rentFloor = rule.rentFloor();
                long floor = rentFloor == null ? 0 : rentFloor;
                if (floor < 0) {
                    throw new IllegalArgumentException("유효하지 않은 하한");
                }
                maximum = maximum.min(rent.subtract(BigDecimal.valueOf(floor)).multiply(MONTHS)
                    .divide(rate, 0, RoundingMode.FLOOR));
            } else {
                maximum = maximum.min(deposit);
            }
            long end = maximum.setScale(0, RoundingMode.FLOOR).longValueExact();
            if (end < 0) {
                throw new IllegalArgumentException("기본 금액 밖의 한도");
            }
            roundRent(rent, rule.rounding());
            List<Step> steps = new ArrayList<>();
            for (long delta = unit; delta < end;) {
                steps.add(createStep(base, rule, rate, delta, increase));
                if (end - delta <= unit) {
                    break;
                }
                delta = Math.addExact(delta, unit);
            }
            if (end > 0) {
                steps.add(createStep(base, rule, rate, end, increase));
            }
            return steps;
        } catch (ArithmeticException exception) {
            throw new IllegalArgumentException("전환 금액 범위 초과", exception);
        }
    }

    private static BigDecimal positive(String value) {
        BigDecimal number = new BigDecimal(value);
        if (number.signum() <= 0) {
            throw new IllegalArgumentException("한도는 양수여야 함");
        }
        return number;
    }

    private static BigDecimal ratio(String value) {
        BigDecimal number = positive(value);
        if (number.compareTo(BigDecimal.ONE) > 0) {
            throw new IllegalArgumentException("비율은 1 이하여야 함");
        }
        return number;
    }

    private static Step createStep(Base base, DepositConversionRule rule, BigDecimal rate, long delta,
        boolean increase) {
        BigDecimal change = BigDecimal.valueOf(delta).multiply(rate);
        BigDecimal annualRent = BigDecimal.valueOf(base.monthlyRent()).multiply(MONTHS);
        BigDecimal numerator = increase ? annualRent.subtract(change) : annualRent.add(change);
        RoundingMode mode = "ROUND_WON".equals(rule.rounding()) ? RoundingMode.HALF_UP : RoundingMode.FLOOR;
        return new Step(increase ? Math.addExact(base.deposit(), delta) : base.deposit() - delta,
            numerator.divide(MONTHS, 0, mode).longValueExact());
    }

    private static long roundRent(BigDecimal rent, String rounding) {
        return switch (rounding) {
            case "FLOOR_WON" -> rent.setScale(0, RoundingMode.FLOOR).longValueExact();
            case "ROUND_WON" -> rent.setScale(0, RoundingMode.HALF_UP).longValueExact();
            default -> throw new IllegalArgumentException("확인되지 않은 절사 기준: " + rounding);
        };
    }
}
