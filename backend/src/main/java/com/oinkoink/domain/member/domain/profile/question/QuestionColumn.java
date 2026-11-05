package com.oinkoink.domain.member.domain.profile.question;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.domain.profile.AnswerState;

/**
 * 추가 질문이 묻는 칼럼 하나(컬럼 카탈로그 {@code columns[]}). 값 검사·선택지·노출 조건·저장 위치에 쓴다.
 *
 * @param key 카탈로그 식별자. 자녀·세대원 칸은 {@code children[].is_adopted}·{@code household_members[].monthly_income} 꼴
 * @param valueType 카탈로그 값 타입(DATE·BOOL·LONG·INT·DECIMAL·STRING·ENUM·ENUM_LIST·LIST)
 * @param options ENUM·ENUM_LIST 허용 코드. 비어 있으면 검사하지 않는다
 * @param optionLabels 코드 → 화면 문구
 * @param specialAnswers 「해당 없음」처럼 값 전체를 정하는 특수 답
 * @param itemFields LIST 항목 칸 이름 → 타입
 * @param shownWhen 노출 조건. 없으면 null
 * @param table 저장 표({@code member_profile_extra}·{@code member_household_person}·{@code notice_specific_response} 등)
 */
public record QuestionColumn(
    String key,
    String valueType,
    List<String> options,
    Map<String, String> optionLabels,
    List<SpecialAnswer> specialAnswers,
    Map<String, String> itemFields,
    @Nullable ShownWhen shownWhen,
    String table) {

    /** 특수 답의 선택지 코드. 카탈로그에 코드가 없어 BE가 붙인다 */
    public static final String SPECIAL_ANSWER_CODE = "NONE";

    private static final String CHILD_PREFIX = "children[].";
    private static final String MEMBER_PREFIX = "household_members[].";
    private static final String NOTICE_TABLE = "notice_specific_response";

    /** 공고 전용 칼럼(회원 × 공고에 저장) */
    public boolean isNoticeSpecific() {
        return NOTICE_TABLE.equals(table);
    }

    /** 자녀 행 칸 */
    public boolean isChildColumn() {
        return key.startsWith(CHILD_PREFIX);
    }

    /** 세대원 행 칸 */
    public boolean isMemberColumn() {
        return key.startsWith(MEMBER_PREFIX);
    }

    public boolean isPersonColumn() {
        return isChildColumn() || isMemberColumn();
    }

    /** 사람 행의 칸 이름({@code children[].is_adopted} → {@code is_adopted}). 본인 칼럼은 key 그대로 */
    public String getPersonField() {
        int dot = key.indexOf("].");
        return dot < 0 ? key : key.substring(dot + 2);
    }

    /** 고른 코드가 특수 답이면 그 답 */
    public Optional<SpecialAnswer> findSpecialAnswer(String code) {
        return SPECIAL_ANSWER_CODE.equals(code) && !options.contains(code) && !specialAnswers.isEmpty()
            ? Optional.of(specialAnswers.get(0))
            : Optional.empty();
    }

    /** NOT_APPLICABLE 상태를 답으로 받는지(특수 답 중 상태가 NOT_APPLICABLE인 것이 있을 때) */
    public boolean allowsNotApplicable() {
        return specialAnswers.stream().anyMatch(answer -> answer.state() == AnswerState.NOT_APPLICABLE);
    }

    /**
     * @param value 저장할 값(예: 빈 목록)
     */
    public record SpecialAnswer(String label, @Nullable Object value, AnswerState state) {
    }
}
