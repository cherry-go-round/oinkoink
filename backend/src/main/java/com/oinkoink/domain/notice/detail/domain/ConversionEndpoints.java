package com.oinkoink.domain.notice.detail.domain;

import org.jspecify.annotations.Nullable;

/**
 * 임대조건 한 행의 방향별 「최대 전환 시」 끝점(-755).
 *
 * <p>추출은 증액 끝을 {@code max_conversion_*}, 감액 끝을 {@code min_conversion_*}에 담는다(-754).
 * -754 전 추출은 끝점 한 칸에 증액·감액 끝이 섞여 있어 칸 이름이 아니라 기본 보증금과의 크기로 나눈다.
 * 기본 보증금보다 크면 증액 끝, 작으면 감액 끝이다. 같거나 없으면 그 방향 끝점은 없다. 월임대료는 같은 칸의
 * 보증금을 따라간다.
 *
 * @param increase 증액 끝. 없으면 null
 * @param decrease 감액 끝. 없으면 null
 */
public record ConversionEndpoints(@Nullable Endpoint increase, @Nullable Endpoint decrease) {

    /**
     * @param deposit 끝점 보증금
     * @param monthlyRent 공고 표의 그 끝점 월임대료. 없으면 null
     */
    public record Endpoint(long deposit, @Nullable Long monthlyRent) {
    }

    public static ConversionEndpoints from(long baseDeposit, @Nullable Long maxDeposit, @Nullable Long maxRent,
        @Nullable Long minDeposit, @Nullable Long minRent) {
        Endpoint increase = null;
        Endpoint decrease = null;
        for (Endpoint end : new Endpoint[] {toEndpoint(maxDeposit, maxRent), toEndpoint(minDeposit, minRent)}) {
            if (end == null || end.deposit() == baseDeposit) {
                continue;
            }
            if (end.deposit() > baseDeposit && increase == null) {
                increase = end;
            } else if (end.deposit() < baseDeposit && decrease == null) {
                decrease = end;
            }
        }
        return new ConversionEndpoints(increase, decrease);
    }

    private static @Nullable Endpoint toEndpoint(@Nullable Long deposit, @Nullable Long monthlyRent) {
        return deposit == null ? null : new Endpoint(deposit, monthlyRent);
    }

    /** 그 방향의 끝점. 알 수 없는 방향이거나 끝점이 없으면 null */
    public @Nullable Endpoint endpointFor(ConversionDirection direction) {
        return switch (direction) {
            case DEPOSIT_INCREASE -> increase;
            case DEPOSIT_DECREASE -> decrease;
            case UNSUPPORTED -> null;
        };
    }
}
