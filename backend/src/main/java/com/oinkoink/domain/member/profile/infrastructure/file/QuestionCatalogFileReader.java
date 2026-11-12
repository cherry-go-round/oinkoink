package com.oinkoink.domain.member.profile.infrastructure.file;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionColumn;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.domain.member.profile.domain.question.SaveScope;
import com.oinkoink.domain.member.profile.domain.question.ShownWhen;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 컬럼 카탈로그 파일(BE 복사본)의 {@code questions[]}와 그 질문이 묻는 칼럼을 읽어 {@link QuestionCatalog}를 만든다(-309).
 * 파일이 맞지 않으면 {@link IllegalStateException}을 던져 서버 시작을 멈춘다.
 *
 * <p>질문이 묻는 칼럼 외에 노출 조건이 있는 칼럼도 읽는다(뒤 칸 상태 계산에 쓴다).
 */
public final class QuestionCatalogFileReader {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private static final Set<String> COMPARE_OPS = Set.of("EQ", "GT", "CONTAINS_ANY", "NOT_AFTER_TODAY",
        "EQ_NOTICE_REGION");

    private QuestionCatalogFileReader() {
    }

    /** classpath의 BE 복사본으로 만든다 */
    public static QuestionCatalog readQuestionCatalog() {
        return readQuestionCatalog(new ClassPathResource(ColumnCatalogFileReader.CATALOG_PATH));
    }

    static QuestionCatalog readQuestionCatalog(Resource resource) {
        JsonNode root = readTree(resource);
        List<QuestionDefinition> questions = new ArrayList<>();
        root.path("questions").forEach(node -> questions.add(toQuestion(node)));
        List<QuestionColumn> columns = new ArrayList<>();
        root.path("columns").forEach(node -> {
            if (node.hasNonNull("value") && node.hasNonNull("storage")) {
                columns.add(toColumn(node));
            }
        });
        try {
            return new QuestionCatalog(questions, columns);
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("컬럼 카탈로그 파일의 질문이 규칙에 맞지 않습니다: " + exception.getMessage(),
                exception);
        }
    }

    private static JsonNode readTree(Resource resource) {
        try (InputStream input = resource.getInputStream()) {
            return MAPPER.readTree(input);
        } catch (IOException exception) {
            throw new UncheckedIOException("컬럼 카탈로그 파일을 읽지 못했습니다: " + resource, exception);
        } catch (JacksonException exception) {
            throw new IllegalStateException("컬럼 카탈로그 파일의 JSON 모양이 맞지 않습니다: " + resource, exception);
        }
    }

    private static QuestionDefinition toQuestion(JsonNode node) {
        String code = requireText(node, "code", "질문");
        List<String> fieldKeys = toTexts(node.path("field_keys"));
        return new QuestionDefinition(
            code,
            fieldKeys,
            requireText(node, "label", code),
            requireText(node, "title", code),
            findText(node, "separate_title"),
            requireText(node, "reason", code),
            findText(node, "term_help"),
            requireText(node, "target", code),
            SaveScope.valueOf(requireText(node, "save_scope", code)),
            node.path("allow_unknown").booleanValue(),
            findText(node, "check_guide"),
            requireText(node, "input_type", code),
            toFields(node, fieldKeys),
            node.hasNonNull("together") ? new QuestionDefinition.Together(
                requireText(node.get("together"), "subject_id", code),
                toTexts(node.get("together").path("field_keys"))) : null,
            node.hasNonNull("gate") ? new QuestionDefinition.Gate(
                toValues(node.get("gate").path("opens_on")),
                toTexts(node.get("gate").path("dependents"))) : null,
            findText(node, "gate_of"),
            node.hasNonNull("shown_when") ? toShownWhen(node.get("shown_when"), code) : null);
    }

    // 카탈로그 fields가 없으면 칼럼마다 표시 정보 없는 칸 하나다
    private static List<QuestionDefinition.Field> toFields(JsonNode node, List<String> fieldKeys) {
        if (!node.hasNonNull("fields")) {
            return fieldKeys.stream()
                .map(key -> new QuestionDefinition.Field(key, null, null, null, List.of()))
                .toList();
        }
        List<QuestionDefinition.Field> fields = new ArrayList<>();
        node.get("fields").forEach(field -> {
            List<QuestionDefinition.QuickValue> quickValues = new ArrayList<>();
            field.path("quick_values").forEach(quick -> {
                Object value = toValue(quick.get("value"));
                if (value == null) {
                    throw invalid("빠른 값", "value가 없다");
                }
                quickValues.add(new QuestionDefinition.QuickValue(requireText(quick, "label", "빠른 값"), value));
            });
            fields.add(new QuestionDefinition.Field(
                requireText(field, "key", "칸"),
                findText(field, "label"),
                findText(field, "unit"),
                findText(field, "region_level"),
                List.copyOf(quickValues)));
        });
        return List.copyOf(fields);
    }

    private static QuestionColumn toColumn(JsonNode node) {
        String key = requireText(node, "key", "칼럼");
        JsonNode value = node.get("value");
        Map<String, String> optionLabels = new LinkedHashMap<>();
        JsonNode labels = value.path("option_labels");
        labels.propertyNames().forEach(code -> optionLabels.put(code, labels.get(code).asString()));
        Map<String, String> itemFields = new LinkedHashMap<>();
        JsonNode items = value.path("item_fields");
        items.propertyNames().forEach(name -> itemFields.put(name, items.get(name).asString()));
        List<QuestionColumn.SpecialAnswer> specialAnswers = new ArrayList<>();
        node.path("special_answers").forEach(special -> specialAnswers.add(new QuestionColumn.SpecialAnswer(
            requireText(special, "label", key),
            toValue(special.get("value")),
            AnswerState.valueOf(requireText(special, "state", key)))));
        return new QuestionColumn(
            key,
            requireText(value, "type", key),
            toTexts(value.path("options")),
            optionLabels,
            List.copyOf(specialAnswers),
            itemFields,
            node.hasNonNull("shown_when") ? toShownWhen(node.get("shown_when"), key) : null,
            requireText(node.get("storage"), "table", key));
    }

    private static ShownWhen toShownWhen(JsonNode node, String owner) {
        if (node.has("all")) {
            return new ShownWhen.All(toShownWhens(node.get("all"), owner));
        }
        if (node.has("any")) {
            return new ShownWhen.Any(toShownWhens(node.get("any"), owner));
        }
        String op = requireText(node, "op", owner);
        if (!COMPARE_OPS.contains(op)) {
            throw invalid(owner, "모르는 노출 조건 연산 " + op);
        }
        return new ShownWhen.Compare(requireText(node, "column", owner), op,
            node.has("value") ? toValue(node.get("value")) : null);
    }

    private static List<ShownWhen> toShownWhens(JsonNode array, String owner) {
        List<ShownWhen> conditions = new ArrayList<>();
        array.forEach(item -> conditions.add(toShownWhen(item, owner)));
        return List.copyOf(conditions);
    }

    /** JSON 값 → 불·정수(Long)·문자·목록 */
    private static @Nullable Object toValue(@Nullable JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        if (node.isBoolean()) {
            return node.booleanValue();
        }
        if (node.isIntegralNumber()) {
            return node.longValue();
        }
        if (node.isNumber()) {
            return node.decimalValue();
        }
        if (node.isArray()) {
            return toValues(node);
        }
        return node.asString();
    }

    private static List<Object> toValues(JsonNode array) {
        List<Object> values = new ArrayList<>();
        array.forEach(item -> {
            Object value = toValue(item);
            if (value != null) {
                values.add(value);
            }
        });
        return List.copyOf(values);
    }

    private static List<String> toTexts(JsonNode array) {
        List<String> texts = new ArrayList<>();
        array.forEach(item -> texts.add(item.asString()));
        return List.copyOf(texts);
    }

    private static String requireText(JsonNode node, String name, String owner) {
        String text = findText(node, name);
        if (text == null) {
            throw invalid(owner, name + "이(가) 없다");
        }
        return text;
    }

    private static @Nullable String findText(JsonNode node, String name) {
        return node.hasNonNull(name) ? node.get(name).asString() : null;
    }

    private static IllegalStateException invalid(String owner, String problem) {
        return new IllegalStateException("컬럼 카탈로그 파일의 질문이 규칙에 맞지 않습니다: " + owner + ": " + problem);
    }
}
