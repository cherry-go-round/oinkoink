package com.oinkoink.domain.notice.detail.domain;

import org.jspecify.annotations.Nullable;

/**
 * 임대조건 한 행의 방향별 「최대 전환 시」 보증금 끝점(-755).
 *
 * <p>추출은 증액 끝을 {@code max_conversion_deposit}, 감액 끝을 {@code min_conversion_deposit}에 담는다(-754).
 * -754 전 추출은 끝점 한 칸에 증액·감액 끝이 섞여 있어 칸 이름이 아니라 기본 보증금과의 크기로 나눈다.
 * 기본 보증금보다 크면 증액 끝, 작으면 감액 끝이다. 같거나 없으면 그 방향 끝점은 없다.
 *
 * @param increaseDeposit 증액 끝 보증금. 없으면 null
 * @param decreaseDeposit 감액 끝 보증금. 없으면 null
 */
public record ConversionEndpoints(@Nullable Long increaseDeposit, @Nullable Long decreaseDeposit) {

    public static ConversionEndpoints from(long baseDeposit, @Nullable Long maxDeposit, @Nullable Long minDeposit) {
        Long increase = null;
        Long decrease = null;
        for (Long end : new Long[] {maxDeposit, minDeposit}) {
            if (end == null || end == baseDeposit) {
                continue;
            }
            if (end > baseDeposit && increase == null) {
                increase = end;
            } else if (end < baseDeposit && decrease == null) {
                decrease = end;
            }
        }
        return new ConversionEndpoints(increase, decrease);
    }

    /** 그 방향의 끝점. 알 수 없는 방향이거나 끝점이 없으면 null */
    public @Nullable Long endpointFor(ConversionDirection direction) {
        return switch (direction) {
            case DEPOSIT_INCREASE -> increaseDeposit;
            case DEPOSIT_DECREASE -> decreaseDeposit;
            case UNSUPPORTED -> null;
        };
    }
}
