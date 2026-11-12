package com.oinkoink.domain.member.profile.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

import com.oinkoink.domain.member.profile.application.exception.InvalidQuestionAnswerException;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionColumn;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;

import tools.jackson.databind.JsonNode;

/**
 * 추가 질문 답(명세 A23 {@code answers[]})의 값을 칼럼 타입의 {@link ProfileAnswer}로 바꾸고 검사한다(-309 D8).
 * 공통 답과 공고 전용 답이 같이 쓴다. 칸·대상이 그 질문의 것인지는 부르는 쪽이 본다.
 *
 * <ul>
 *     <li>상태: ANSWERED·UNKNOWN(모름 허용 질문만)·NOT_APPLICABLE(그 칼럼에 해당 없음 특수 답이 있을 때만).
 *     NOT_ANSWERED는 받지 않는다</li>
 *     <li>범위: 금액·정수 0 이상, 순위 1 이상, 날짜는 오늘 이전, 기간은 시작 ≤ 끝. 칸별 범위는 카탈로그에 없어 보지 않는다</li>
 *     <li>지역(REGION)은 5자리 행정구역 코드다(-309 D4, 온보딩과 같음)</li>
 *     <li>선택지 「해당 없음」 특수 답 코드({@value QuestionColumn#SPECIAL_ANSWER_CODE})는 카탈로그 특수 답 값으로 바꾼다</li>
 * </ul>
 */
@Component
public class QuestionAnswerConverter {

    private static final Pattern REGION_CODE = Pattern.compile("^[0-9]{5}$");

    private final QuestionCatalog questionCatalog;

    public QuestionAnswerConverter(QuestionCatalog questionCatalog) {
        this.questionCatalog = questionCatalog;
    }

    /**
     * @param index 요청 {@code answers[]} 안의 위치. 오류 위치에 쓴다
     * @param fieldKey 칼럼 키. 칼럼 없는 선행(…p)이면 질문 코드다
     * @param answerState 요청 상태 문자열
     * @throws InvalidQuestionAnswerException 받을 수 없는 답
     */
    public ProfileAnswer convert(QuestionDefinition question, int index, String fieldKey, String answerState,
        @Nullable JsonNode value, LocalDate today) {
        String stateField = "answers[" + index + "].answerState";
        String valueField = "answers[" + index + "].value";
        AnswerState state = toState(answerState, stateField);
        Optional<QuestionColumn> column = question.isGateWithoutColumn()
            ? Optional.empty()
            : Optional.of(questionCatalog.getColumn(fieldKey));
        switch (state) {
            case NOT_ANSWERED -> throw InvalidQuestionAnswerException.stateNotAllowed(stateField,
                "NOT_ANSWERED는 보낼 수 없습니다.");
            case UNKNOWN -> {
                if (!question.allowUnknown()) {
                    throw InvalidQuestionAnswerException.stateNotAllowed(stateField, "모름을 받지 않는 질문입니다.");
                }
                return ProfileAnswer.unknown();
            }
            case NOT_APPLICABLE -> {
                if (column.isEmpty() || !column.get().allowsNotApplicable()) {
                    throw InvalidQuestionAnswerException.stateNotAllowed(stateField, "해당 없음을 받지 않는 칸입니다.");
                }
                return new ProfileAnswer(AnswerState.NOT_APPLICABLE,
                    "ENUM_LIST".equals(column.get().valueType()) ? List.of() : null, null);
            }
            case ANSWERED -> {
                if (value == null || value.isNull()) {
                    throw InvalidQuestionAnswerException.invalid(valueField, "ANSWERED에는 값이 필요합니다.");
                }
                Object converted = column.isEmpty()
                    ? toBoolean(value, valueField)
                    : toValue(question, column.get(), value, valueField, today);
                return ProfileAnswer.answered(converted);
            }
        }
        throw new IllegalStateException("모르는 응답 상태: " + state);
    }

    private static AnswerState toState(String answerState, String field) {
        try {
            return AnswerState.valueOf(answerState);
        } catch (IllegalArgumentException exception) {
            throw InvalidQuestionAnswerException.invalid(field, "응답 상태가 올바르지 않습니다.");
        }
    }

    private static Object toValue(QuestionDefinition question, QuestionColumn column, JsonNode value, String field,
        LocalDate today) {
        return switch (column.valueType()) {
            case "DATE" -> toPastDate(value, field, today);
            case "BOOL" -> toBoolean(value, field);
            case "LONG" -> {
                require(value.isIntegralNumber() && value.canConvertToLong() && value.longValue() >= 0, field);
                yield value.longValue();
            }
            case "INT" -> {
                int minimum = column.key().endsWith("_rank") ? 1 : 0;
                require(value.isIntegralNumber() && value.canConvertToInt() && value.intValue() >= minimum, field);
                yield value.intValue();
            }
            case "DECIMAL" -> {
                require(value.isNumber() && value.decimalValue().signum() >= 0, field);
                BigDecimal decimal = value.decimalValue();
                yield decimal.stripTrailingZeros();
            }
            case "STRING" -> {
                require(value.isString(), field);
                if ("REGION".equals(question.inputType())) {
                    require(REGION_CODE.matcher(value.asString()).matches(), field);
                }
                yield value.asString();
            }
            case "ENUM" -> toCode(column, value, field);
            case "ENUM_LIST" -> toCodes(column, value, field);
            case "LIST" -> toItems(column, value, field, today);
            default -> throw new IllegalStateException("모르는 칼럼 타입: " + column.valueType());
        };
    }

    private static Object toCode(QuestionColumn column, JsonNode value, String field) {
        require(value.isString(), field);
        String code = value.asString();
        Object specialValue = column.findSpecialAnswer(code).map(QuestionColumn.SpecialAnswer::value).orElse(null);
        if (specialValue != null) {
            return specialValue;
        }
        require(column.options().isEmpty() || column.options().contains(code), field);
        return code;
    }

    private static Object toCodes(QuestionColumn column, JsonNode value, String field) {
        require(value.isArray(), field);
        List<String> codes = new ArrayList<>();
        value.forEach(item -> {
            require(item.isString(), field);
            codes.add(item.asString());
        });
        require(new HashSet<>(codes).size() == codes.size(), field);
        for (String code : codes) {
            Optional<QuestionColumn.SpecialAnswer> special = column.findSpecialAnswer(code);
            Object specialValue = special.map(QuestionColumn.SpecialAnswer::value).orElse(null);
            if (special.isPresent()) {
                // 특수 답은 다른 선택지와 같이 고를 수 없다(exclusive)
                require(codes.size() == 1 && specialValue != null, field);
                return Objects.requireNonNull(specialValue);
            }
            require(column.options().isEmpty() || column.options().contains(code), field);
        }
        return List.copyOf(codes);
    }

    // LIST 항목은 카탈로그 item_fields의 칸만 받는다. 지금 칸은 모두 DATE다
    private static List<Map<String, Object>> toItems(QuestionColumn column, JsonNode value, String field,
        LocalDate today) {
        require(value.isArray(), field);
        List<Map<String, Object>> items = new ArrayList<>();
        value.forEach(item -> {
            require(item.isObject(), field);
            Set<String> names = new HashSet<>();
            item.propertyNames().forEach(names::add);
            require(names.equals(column.itemFields().keySet()), field);
            Map<String, Object> converted = new LinkedHashMap<>();
            column.itemFields().forEach((name, type) -> {
                JsonNode itemValue = item.get(name);
                require(itemValue != null && "DATE".equals(type), field);
                converted.put(name, toPastDate(itemValue, field, today).toString());
            });
            Object start = converted.get("start_date");
            Object end = converted.get("end_date");
            require(start == null || end == null || start.toString().compareTo(end.toString()) <= 0, field);
            items.add(converted);
        });
        return List.copyOf(items);
    }

    private static boolean toBoolean(JsonNode value, String field) {
        require(value.isBoolean(), field);
        return value.booleanValue();
    }

    private static LocalDate toPastDate(JsonNode value, String field, LocalDate today) {
        require(value.isString(), field);
        LocalDate date;
        try {
            date = LocalDate.parse(value.asString());
        } catch (DateTimeParseException exception) {
            throw InvalidQuestionAnswerException.invalid(field, "날짜 형식(yyyy-MM-dd)이 아닙니다.");
        }
        require(!date.isAfter(today), field);
        return date;
    }

    private static void require(boolean valid, String field) {
        if (!valid) {
            throw InvalidQuestionAnswerException.invalid(field, "값의 형식이나 범위가 맞지 않습니다.");
        }
    }
}
