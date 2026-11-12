package com.oinkoink.domain.member.profile.domain;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.field.ProfileValueType;

/**
 * 프로필 항목 하나의 값과 응답 상태. DB의 값 칼럼·{@code _state} 칼럼·{@code _as_of} 칼럼에 대응한다.
 *
 * <p>값은 {@link ProfileValueType}에 따라 {@code LocalDate}·{@code Boolean}·{@code Long}·{@code Integer}·
 * {@code String}·{@code List<String>}·{@code Map<String, Integer>}이다. ANSWERED일 때만 값이 있고,
 * 목록 항목은 NOT_APPLICABLE일 때 빈 목록이다(DB CHECK와 같은 규칙).
 *
 * @param state 응답 상태
 * @param value 값. ANSWERED(목록은 NOT_APPLICABLE 포함)가 아니면 null
 * @param asOf 금액을 입력한 날. 입력일 칼럼이 있는 금액 항목의 값이 있을 때만 있다
 */
public record ProfileAnswer(AnswerState state, @Nullable Object value, @Nullable LocalDate asOf) {

    private static final ProfileAnswer NOT_ANSWERED = new ProfileAnswer(AnswerState.NOT_ANSWERED, null, null);

    private static final ProfileAnswer UNKNOWN = new ProfileAnswer(AnswerState.UNKNOWN, null, null);

    public static ProfileAnswer notAnswered() {
        return NOT_ANSWERED;
    }

    public static ProfileAnswer unknown() {
        return UNKNOWN;
    }

    public static ProfileAnswer answered(Object value) {
        return new ProfileAnswer(AnswerState.ANSWERED, value, null);
    }

    /** 묻지 않은 항목. 목록 항목은 빈 목록을 둔다 */
    public static ProfileAnswer notApplicable(ProfileValueType type) {
        return new ProfileAnswer(AnswerState.NOT_APPLICABLE, type == ProfileValueType.CODES ? List.of() : null, null);
    }

    public ProfileAnswer withAsOf(@Nullable LocalDate date) {
        return new ProfileAnswer(state, value, date);
    }

    public boolean isAnswered() {
        return state == AnswerState.ANSWERED;
    }

    /** ANSWERED이고 값이 {@code true}인지. 노출 조건 「= 네」의 판단에 쓴다 */
    public boolean isYes() {
        return isAnswered() && Boolean.TRUE.equals(value);
    }
}
