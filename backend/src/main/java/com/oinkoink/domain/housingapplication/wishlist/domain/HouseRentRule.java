package com.oinkoink.domain.housingapplication.wishlist.domain;

import java.util.List;
import java.util.Objects;

import org.jspecify.annotations.Nullable;

/**
 * 찜 카드(F1, -534)에 보일 보증금·월세를 한 주택(모집단위 × 주택형)의 임대조건 행에서 고른다.
 *
 * <p>금액 값이 있는 행(값 상태 {@code PRESENT})만 본다. 행이 하나면 그 행, 여러 행이면 회원에게 해당하는 행이 하나일 때
 * 그 행을 쓴다. 그 밖에는 하나로 정할 수 없으므로 범위와 「조건에 따라 달라요」 표시를 준다(A15 {@code rentConditional}과
 * 같은 뜻). 해당하지 않는 것으로 판정된 행은 다른 행이 남아 있으면 범위에서 뺀다.
 */
public final class HouseRentRule {

    private HouseRentRule() {
    }

    public static RentChoice choose(List<RentRow> rows) {
        List<RentRow> present = rows.stream().filter(RentRow::present).toList();
        if (present.isEmpty()) {
            return RentChoice.none();
        }
        if (present.size() == 1) {
            return RentChoice.of(present.getFirst());
        }
        List<RentRow> mine = present.stream().filter(row -> row.applies() == Applies.YES).toList();
        if (mine.size() == 1) {
            return RentChoice.of(mine.getFirst());
        }
        List<RentRow> possible = present.stream().filter(row -> row.applies() != Applies.NO).toList();
        return RentChoice.range(possible.isEmpty() ? present : possible);
    }

    /**
     * 신청 구분에 붙은 행이 회원에게 해당하는지(-536). 그 행의 적용 대상 조건은 그 신청 구분 안에서의 조건이다(예: 주거급여수급자
     * 「전체」는 주거급여수급자 중 전체). 그래서 카드를 그 신청 구분으로 거른 때만 조건대로 보고, 그 밖에는 회원이 그 신청 구분인지
     * 몰라 {@link Applies#UNKNOWN}으로 본다. 조건으로 해당하지 않는 행은 그대로 {@link Applies#NO}다.
     *
     * @param byCondition 행의 적용 대상 조건으로 정한 해당 여부. 조건이 없으면 {@link Applies#YES}
     * @param rowTrackId 행이 붙은 신청 구분. 공고·모집단위 공통 행이면 null
     * @param chosenTrackId 카드를 거른 신청 구분. 거르지 않았으면 null
     */
    public static Applies decideApplies(Applies byCondition, @Nullable String rowTrackId,
        @Nullable String chosenTrackId) {
        if (rowTrackId == null || rowTrackId.equals(chosenTrackId) || byCondition == Applies.NO) {
            return byCondition;
        }
        return Applies.UNKNOWN;
    }

    /**
     * 임대조건 행이 회원에게 해당하는지. 적용 대상 조건이 없는 공통 행(모두에게 같은 행)은 {@link #YES}다. 신청 구분에 붙은 행은
     * {@link #decideApplies}로 정한다.
     */
    public enum Applies {
        YES,
        NO,
        /** 판정 기록이 없거나 모르는 칸이 있다 */
        UNKNOWN
    }

    /**
     * @param present 금액 값이 있는 행(값 상태 PRESENT)이면 true. 「해당 없음」·「개별 안내」 행은 false다
     * @param deposit 원. 보증금이 없는 구조면 null
     * @param monthlyRent 원. 월임대료가 없는 구조면 null
     */
    public record RentRow(boolean present, @Nullable Long deposit, @Nullable Long monthlyRent, Applies applies) {
    }

    /**
     * @param rent 하나로 정한 금액. 정하지 못했으면 null
     * @param range 하나로 정하지 못했을 때 남은 행들의 최소~최대. 정했거나 금액 행이 없으면 null
     * @param conditional 행이 여럿이라 하나로 정하지 못했으면 true(「주택형·신청 조건에 따라 달라요」)
     */
    public record RentChoice(@Nullable Rent rent, @Nullable RentRange range, boolean conditional) {

        static RentChoice none() {
            return new RentChoice(null, null, false);
        }

        static RentChoice of(RentRow row) {
            return new RentChoice(new Rent(row.deposit(), row.monthlyRent()), null, false);
        }

        static RentChoice range(List<RentRow> rows) {
            RentRange range = new RentRange(
                Range.of(rows.stream().map(RentRow::deposit).filter(Objects::nonNull).toList()),
                Range.of(rows.stream().map(RentRow::monthlyRent).filter(Objects::nonNull).toList()));
            return new RentChoice(null, range, true);
        }
    }

    /** 원 단위 금액. 없는 칸은 null */
    public record Rent(@Nullable Long deposit, @Nullable Long monthlyRent) {
    }

    /** 보증금·월세 각각의 최소~최대. 그 칸 값이 하나도 없으면 null */
    public record RentRange(@Nullable Range deposit, @Nullable Range monthlyRent) {
    }

    public record Range(long min, long max) {

        static @Nullable Range of(List<Long> values) {
            if (values.isEmpty()) {
                return null;
            }
            long min = values.stream().mapToLong(Long::longValue).min().orElseThrow();
            long max = values.stream().mapToLong(Long::longValue).max().orElseThrow();
            return new Range(min, max);
        }
    }
}
