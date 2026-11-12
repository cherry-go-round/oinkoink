package com.oinkoink.domain.member.profile.domain.question;

import java.time.LocalDate;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;

/**
 * 카탈로그 노출 조건({@code shown_when}). 프로필 값만으로 「이 칸·질문을 물을 대상인가」를 정한다.
 * 결과는 네 가지다: 참·거짓, 앞 칸이 모름이면 모름, 앞 칸에 아직 답이 없으면 미정.
 */
public sealed interface ShownWhen {

    /** 조건이 읽는 칼럼 키 */
    Set<String> columns();

    Truth evaluate(Context context);

    /** 조건 결과 */
    enum Truth {
        TRUE,
        FALSE,
        /** 앞 칸이 「잘 모르겠어요」 */
        UNKNOWN,
        /** 앞 칸에 아직 답이 없다 */
        PENDING
    }

    /**
     * 조건을 계산할 때 쓰는 값.
     */
    interface Context {

        /** 칼럼 키의 값·상태. 없으면 빈 결과(미입력) */
        Optional<ProfileAnswer> findAnswer(String column);

        LocalDate today();

        /**
         * 공고 지역 코드. level은 SIDO·SIGUNGU다. 공고 지역을 모르거나 전국이면 빈 결과(조건을 참으로 본다).
         */
        Optional<Set<String>> findNoticeRegionCodes(String level);
    }

    /**
     * 칼럼 하나 비교. op는 EQ·GT·CONTAINS_ANY·NOT_AFTER_TODAY·EQ_NOTICE_REGION이다.
     */
    record Compare(String column, String op, @Nullable Object value) implements ShownWhen {

        @Override
        public Set<String> columns() {
            return Set.of(column);
        }

        @Override
        public Truth evaluate(Context context) {
            ProfileAnswer answer = context.findAnswer(column).orElse(null);
            if (answer == null || answer.state() == AnswerState.NOT_ANSWERED) {
                return Truth.PENDING;
            }
            if (answer.state() == AnswerState.UNKNOWN) {
                return Truth.UNKNOWN;
            }
            if (answer.state() == AnswerState.NOT_APPLICABLE) {
                return Truth.FALSE;
            }
            return test(answer.value(), context) ? Truth.TRUE : Truth.FALSE;
        }

        private boolean test(@Nullable Object actual, Context context) {
            return switch (op) {
                case "EQ" -> sameValue(actual, value);
                case "GT" -> actual instanceof Number number && value instanceof Number limit
                    && number.longValue() > limit.longValue();
                case "CONTAINS_ANY" -> actual instanceof Collection<?> items && value instanceof Collection<?> wanted
                    && items.stream().anyMatch(wanted::contains);
                case "NOT_AFTER_TODAY" -> actual instanceof LocalDate date && !date.isAfter(context.today());
                case "EQ_NOTICE_REGION" -> {
                    Set<String> codes = context.findNoticeRegionCodes(String.valueOf(value)).orElse(null);
                    yield codes == null || (actual instanceof String code && codes.contains(code));
                }
                default -> throw new IllegalStateException("모르는 노출 조건 연산: " + op);
            };
        }

        private static boolean sameValue(@Nullable Object actual, @Nullable Object expected) {
            if (actual instanceof Number left && expected instanceof Number right) {
                return left.longValue() == right.longValue();
            }
            return Objects.equals(actual, expected);
        }
    }

    /** 모두 참이어야 참 */
    record All(List<ShownWhen> conditions) implements ShownWhen {

        @Override
        public Set<String> columns() {
            return collectColumns(conditions);
        }

        @Override
        public Truth evaluate(Context context) {
            List<Truth> results = conditions.stream().map(condition -> condition.evaluate(context)).toList();
            if (results.contains(Truth.FALSE)) {
                return Truth.FALSE;
            }
            return combineOpen(results, Truth.TRUE);
        }
    }

    /** 하나라도 참이면 참 */
    record Any(List<ShownWhen> conditions) implements ShownWhen {

        @Override
        public Set<String> columns() {
            return collectColumns(conditions);
        }

        @Override
        public Truth evaluate(Context context) {
            List<Truth> results = conditions.stream().map(condition -> condition.evaluate(context)).toList();
            if (results.contains(Truth.TRUE)) {
                return Truth.TRUE;
            }
            return combineOpen(results, Truth.FALSE);
        }
    }

    private static Truth combineOpen(List<Truth> results, Truth settled) {
        if (results.contains(Truth.UNKNOWN)) {
            return Truth.UNKNOWN;
        }
        if (results.contains(Truth.PENDING)) {
            return Truth.PENDING;
        }
        return settled;
    }

    private static Set<String> collectColumns(List<ShownWhen> conditions) {
        Set<String> columns = new LinkedHashSet<>();
        conditions.forEach(condition -> columns.addAll(condition.columns()));
        return Set.copyOf(columns);
    }
}
