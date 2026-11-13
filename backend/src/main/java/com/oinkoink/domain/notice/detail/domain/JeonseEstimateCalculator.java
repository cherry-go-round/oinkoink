package com.oinkoink.domain.notice.detail.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** 공고 기준표를 선택하고 지원 원금에 대한 연 이자를 월 금액으로 계산한다. */
public final class JeonseEstimateCalculator {

    private static final Pattern SUPPORTED_FORMULA = Pattern.compile(
        "월임대료=\\(전세보증금-임대보증금\\)×(?:연이율|연[0-9.]+(?:~[0-9.]+)?%)÷12(?:[.。]|$)");

    private JeonseEstimateCalculator() {
    }

    public record Input(String trackId, String region, int householdSize, long jeonseAmount) {
    }

    public record Result(long supportLimit, long supportAmount, long selfPayment,
        BigDecimal interestRate, long monthlyRent, String rounding) {
    }

    /** 산식과 절사를 확인한 임대조건만 사용한다. 미지원/중복 표를 임의 선택하지 않는다. */
    public static Result calculate(Input input, long deposit, String basis, List<JeonseTable> tables) {
        String normalized = basis.replaceAll("\\s", "");
        if (input.jeonseAmount() <= 0 || input.householdSize() <= 0 || deposit < 0
            || !SUPPORTED_FORMULA.matcher(normalized).find() || normalized.contains("우대")) {
            throw new IllegalArgumentException("지원하지 않는 산식 또는 우대 조건");
        }
        long limit = value(tables, "SUPPORT_LIMIT", "KRW", input, 0).longValueExact();
        long payment = deposit;
        if (tables.stream().anyMatch(table -> "SELF_PAYMENT".equals(table.kind()))) {
            payment = value(tables, "SELF_PAYMENT", "KRW", input, 0).longValueExact();
        }
        if (limit <= 0 || payment < 0 || input.jeonseAmount() < payment) {
            throw new IllegalArgumentException("유효하지 않은 지원 한도/본인 부담");
        }
        long support = Math.min(limit, input.jeonseAmount() - payment);
        BigDecimal rate = value(tables, "LEASE_INTEREST_RATE", "percent", input, support)
            .movePointLeft(2);
        if (rate.signum() < 0 || rate.compareTo(BigDecimal.ONE) > 0) {
            throw new IllegalArgumentException("유효하지 않은 금리");
        }
        String rounding = findRounding(normalized);
        int unit = switch (rounding) {
            case "FLOOR_10_WON" -> 10;
            case "FLOOR_100_WON" -> 100;
            default -> 1;
        };
        RoundingMode mode = "ROUND_WON".equals(rounding) ? RoundingMode.HALF_UP : RoundingMode.DOWN;
        long rent = BigDecimal.valueOf(support).multiply(rate)
            .divide(BigDecimal.valueOf(12L * unit), 0, mode).longValueExact() * unit;
        return new Result(limit, support, input.jeonseAmount() - support, rate, rent, rounding);
    }

    private static String findRounding(String basis) {
        if (hasRounding(basis, "FLOOR_100_WON|100원미만절사")) {
            return "FLOOR_100_WON";
        }
        if (hasRounding(basis, "FLOOR_10_WON|10원미만절사")) {
            return "FLOOR_10_WON";
        }
        if (hasRounding(basis, "FLOOR_WON|원미만절사")) {
            return "FLOOR_WON";
        }
        if (hasRounding(basis, "ROUND_WON|원미만반올림")) {
            return "ROUND_WON";
        }
        throw new IllegalArgumentException("절사 기준 미확인");
    }

    private static boolean hasRounding(String basis, String alternatives) {
        // alternatives의 | 양쪽에 같은 경계 조건을 적용하려면 그룹이 필요하다.
        //noinspection RegExpUnnecessaryNonCapturingGroup
        return Pattern.compile("(?<![0-9A-Z_])(?:" + alternatives + ")(?![A-Z_])")
            .matcher(basis).find();
    }

    private static BigDecimal value(List<JeonseTable> tables, String kind, String unit,
        Input input, long support) {
        List<JeonseTable> candidates = tables.stream().filter(table -> kind.equals(table.kind())).toList();
        if (candidates.size() != 1 || !unit.equals(candidates.getFirst().unit())) {
            throw new IllegalArgumentException("기준표 누락/중복 또는 단위 미확인");
        }
        JeonseTable table = candidates.getFirst();
        List<String> keys = new ArrayList<>();
        for (JeonseTable.Axis axis : table.axes()) {
            List<String> matches = axis.values().stream()
                .filter(value -> matchesAxis(axis.name(), value, input, support)).toList();
            if (matches.size() != 1) {
                throw new IllegalArgumentException("축 값 미확인/중복");
            }
            keys.add(matches.getFirst());
        }
        Object cell = table.cells().get(String.join("|", keys));
        if (!(cell instanceof Number number)) {
            throw new IllegalArgumentException("숫자 기준값 누락");
        }
        return new BigDecimal(number.toString());
    }

    private static boolean matchesAxis(String name, String value, Input input, long support) {
        return switch (name) {
            case "region", "region_class" -> value.equals(input.region());
            case "track_id", "apply_track_id" -> value.equals(input.trackId());
            case "occupants", "household_size" -> matchesRange(value, input.householdSize());
            case "support_amount" -> matchesRange(value, support);
            default -> false;
        };
    }

    /** 구간 a-b는 a 초과 b 이하. 이는 추출 샘플의 금리 원문과 같다. */
    private static boolean matchesRange(String value, long amount) {
        if (value.matches("\\d+")) {
            return amount == Long.parseLong(value);
        }
        if (value.matches("\\d+\\+")) {
            return amount >= Long.parseLong(value.substring(0, value.length() - 1));
        }
        if (value.matches("<=\\d+")) {
            return amount <= Long.parseLong(value.substring(2));
        }
        if (value.matches(">\\d+")) {
            return amount > Long.parseLong(value.substring(1));
        }
        if (value.matches("\\d+-\\d+")) {
            String[] bounds = value.split("-");
            return amount > Long.parseLong(bounds[0]) && amount <= Long.parseLong(bounds[1]);
        }
        return false;
    }
}
