package com.oinkoink.domain.notice.detail.domain;

/** 보증금 전환 방향. 미확인 외부 코드는 계산 가능한 방향으로 추정하지 않는다. */
public enum ConversionDirection {
    DEPOSIT_INCREASE,
    DEPOSIT_DECREASE,
    UNSUPPORTED;

    public boolean increasesDeposit() {
        return switch (this) {
            case DEPOSIT_INCREASE -> true;
            case DEPOSIT_DECREASE -> false;
            case UNSUPPORTED -> throw new IllegalArgumentException("알 수 없는 전환 방향");
        };
    }
}
