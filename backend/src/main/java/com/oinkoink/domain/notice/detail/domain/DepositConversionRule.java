package com.oinkoink.domain.notice.detail.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

import org.jspecify.annotations.Nullable;

/** 추출한 방향별 전환 기준. 원문 산식과 대상 제한은 실행하지 않는다. */
public record DepositConversionRule(
    String conversionRuleId,
    Target target,
    String appliesIfKey,
    ConversionDirection direction,
    @Nullable BigDecimal annualRate,
    @Nullable Long stepAmount,
    @Nullable Limit limit,
    @Nullable Long rentFloor,
    boolean restricted,
    @Nullable String formulaText,
    Rounding rounding,
    List<String> evidenceClauseIds) {

    /** ref는 kind에 따라 공고 버전 ID·모집단위 ID·주택형 원문이다. */
    public record Target(TargetKind kind, String ref) {
    }

    public enum TargetKind {
        NOTICE, RECRUIT_UNIT, HOUSE_TYPE, UNSUPPORTED;
    }

    public enum LimitKind {
        TABLE, RATIO_OF_RENT, MONTHS_OF_RENT, RATIO_OF_DEPOSIT, UNSUPPORTED;
    }

    /** 숫자와 공고 표 참조를 구별하며 미해석 값도 누락시키지 않는다. */
    public sealed interface LimitValue permits NumericValue, TableReference, UnresolvedValue {
    }

    public record NumericValue(BigDecimal amount) implements LimitValue {
    }

    public record TableReference(String clauseId) implements LimitValue {
    }

    public record UnresolvedValue(String source) implements LimitValue {
    }

    public record Limit(LimitKind kind, LimitValue value) {

        /** 잘못된 추출 값이 조회 자체를 실패시키지 않도록 미해석 값으로 보존한다. */
        public static Limit fromRaw(LimitKind kind, String source) {
            try {
                return new Limit(kind, new NumericValue(new BigDecimal(source)));
            } catch (NumberFormatException exception) {
                LimitValue value = kind == LimitKind.TABLE && !source.isBlank()
                    ? new TableReference(source) : new UnresolvedValue(source);
                return new Limit(kind, value);
            }
        }

        public BigDecimal numericValue() {
            if (value instanceof NumericValue numeric) {
                return numeric.amount();
            }
            throw new IllegalArgumentException("숫자 한도를 확인할 수 없음");
        }

        /** 표 참조만 있으면 해당 임대조건 행의 실제 끝점이 필요하다. */
        public BigDecimal tableEndpoint(@Nullable Long deposit) {
            return deposit == null ? numericValue() : BigDecimal.valueOf(deposit);
        }
    }

    public enum RoundingPolicy {
        FLOOR_WON, ROUND_WON, UNSUPPORTED;

        public RoundingMode toMode() {
            return switch (this) {
                case FLOOR_WON -> RoundingMode.FLOOR;
                case ROUND_WON -> RoundingMode.HALF_UP;
                case UNSUPPORTED -> throw new IllegalArgumentException("확인되지 않은 절사 기준");
            };
        }
    }

    /** 공개 응답용 코드·원문과 계산에 사용할 지원 정책을 구별한다. */
    public record Rounding(String source, RoundingPolicy policy) {
    }
}
