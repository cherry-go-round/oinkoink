package com.oinkoink.domain.member.profile.application;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.application.dto.request.OnboardingStepServiceRequest.AnswerInput;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.InvalidProfileAnswerException;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;

import tools.jackson.databind.JsonNode;

/**
 * 요청 JSON의 답을 카탈로그 자료형의 {@link ProfileAnswer}로 바꾼다. 허용 코드·범위·단계 검사는 도메인이 한다.
 */
final class ProfileAnswerInputs {

    private ProfileAnswerInputs() {
    }

    /** 키별 답. 같은 키를 두 번 보내면 거부한다 */
    static Map<String, ProfileAnswer> toAnswers(ProfileCatalog catalog, List<AnswerInput> inputs) {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        for (AnswerInput input : inputs) {
            if (answers.put(input.key(), toAnswer(catalog, input)) != null) {
                throw InvalidProfileAnswerException.invalid("같은 질문을 두 번 보냈습니다: " + input.key());
            }
        }
        return answers;
    }

    private static ProfileAnswer toAnswer(ProfileCatalog catalog, AnswerInput input) {
        ProfileField field = catalog.findField(input.key())
            .orElseThrow(() -> InvalidProfileAnswerException.invalid("카탈로그에 없는 질문입니다: " + input.key()));
        if (input.state() != AnswerState.ANSWERED) {
            // UNKNOWN만 받는다. 다른 상태는 도메인이 거부한다
            return new ProfileAnswer(input.state(), null, null);
        }
        JsonNode value = input.value();
        if (value == null || value.isNull()) {
            throw InvalidProfileAnswerException.invalid("ANSWERED에는 값이 필요합니다: " + input.key());
        }
        return ProfileAnswer.answered(toValue(field, value));
    }

    private static Object toValue(ProfileField field, JsonNode value) {
        String key = field.key();
        return switch (field.type()) {
            case DATE -> toDate(key, value);
            case BOOLEAN -> {
                require(key, value.isBoolean());
                yield value.booleanValue();
            }
            case LONG -> {
                require(key, value.isIntegralNumber() && value.canConvertToLong());
                yield value.longValue();
            }
            case INTEGER -> {
                require(key, value.isIntegralNumber() && value.canConvertToInt());
                yield value.intValue();
            }
            case DECIMAL -> {
                require(key, value.isNumber());
                // DB numeric(9,4)에서 읽은 값과 같게 비교되도록 끝자리 0을 뺀다
                yield value.decimalValue().stripTrailingZeros();
            }
            case TEXT -> {
                require(key, value.isString());
                yield value.asString();
            }
            case CODES -> toCodes(key, value);
            case COUNTS -> toCounts(key, value);
        };
    }

    private static LocalDate toDate(String key, JsonNode value) {
        require(key, value.isString());
        try {
            return LocalDate.parse(value.asString());
        } catch (DateTimeParseException exception) {
            throw InvalidProfileAnswerException.invalid("날짜 형식(yyyy-MM-dd)이 아닙니다: " + key);
        }
    }

    private static List<String> toCodes(String key, JsonNode value) {
        require(key, value.isArray());
        List<String> codes = new ArrayList<>();
        value.forEach(item -> {
            require(key, item.isString());
            codes.add(item.asString());
        });
        return codes;
    }

    private static Map<String, Integer> toCounts(String key, JsonNode value) {
        require(key, value.isObject());
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (String relation : value.propertyNames()) {
            JsonNode count = value.get(relation);
            require(key, count != null && count.isIntegralNumber() && count.canConvertToInt());
            counts.put(relation, nonNull(count).intValue());
        }
        return counts;
    }

    private static void require(String key, boolean valid) {
        if (!valid) {
            throw InvalidProfileAnswerException.invalid("값의 형식이 맞지 않습니다: " + key);
        }
    }

    private static JsonNode nonNull(@Nullable JsonNode node) {
        if (node == null) {
            throw new IllegalStateException("검사한 값이 없습니다");
        }
        return node;
    }
}
