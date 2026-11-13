package com.oinkoink.domain.member.profile.domain.question;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * 추가 질문 정의 113개와 그 질문이 묻는 칼럼. 서버가 켜질 때 카탈로그 파일에서 한 번 만든다
 * ({@code infrastructure.file.ColumnCatalogFileReader}).
 *
 * <p>뒤 칸 규칙: 칼럼마다 노출 조건이 있으면 그것을, 없고 칼럼 있는 선행의 뒤 질문이면 「선행 값이 {@code opens_on}」을
 * 그 칼럼의 조건으로 쓴다. 칼럼 없는 선행(…p)은 저장하지 않으므로 조건이 없고 답을 저장할 때만 뒤 칸을 바꾼다.
 */
public final class QuestionCatalog {

    private final Map<String, QuestionDefinition> questions;

    private final Map<String, QuestionColumn> columns;

    private final Map<String, ShownWhen> followUpRules;

    /**
     * @param questions 카탈로그 순서. 코드가 겹치면 거부한다
     * @param columns 질문이 묻는 칼럼. 질문의 칼럼이 없으면 거부한다
     */
    public QuestionCatalog(List<QuestionDefinition> questions, List<QuestionColumn> columns) {
        Map<String, QuestionColumn> columnsByKey = new LinkedHashMap<>();
        columns.forEach(column -> columnsByKey.put(column.key(), column));
        this.columns = Collections.unmodifiableMap(columnsByKey);
        Map<String, QuestionDefinition> byCode = new LinkedHashMap<>();
        for (QuestionDefinition question : questions) {
            if (byCode.put(question.code(), question) != null) {
                throw new IllegalArgumentException("질문 코드가 겹칩니다: " + question.code());
            }
            listColumnKeys(question).forEach(key -> {
                if (!columnsByKey.containsKey(key)) {
                    throw new IllegalArgumentException("질문 " + question.code() + "의 칼럼이 없습니다: " + key);
                }
            });
        }
        this.questions = Collections.unmodifiableMap(byCode);
        this.followUpRules = createFollowUpRules();
    }

    public List<QuestionDefinition> findQuestions() {
        return List.copyOf(questions.values());
    }

    public Optional<QuestionDefinition> findQuestion(String code) {
        return Optional.ofNullable(questions.get(code));
    }

    public Optional<QuestionColumn> findColumn(String key) {
        return Optional.ofNullable(columns.get(key));
    }

    public QuestionColumn getColumn(String key) {
        return findColumn(key).orElseThrow(() -> new IllegalArgumentException("질문이 묻지 않는 칼럼: " + key));
    }

    /** 칼럼을 {@code field_keys}로 묻는 질문 */
    public Optional<QuestionDefinition> findQuestionByFieldKey(String key) {
        return questions.values().stream().filter(question -> question.fieldKeys().contains(key)).findFirst();
    }

    /** 칼럼을 같은 등본 묶음({@code together.field_keys})으로 묻는 질문 */
    public Optional<QuestionDefinition> findQuestionByTogetherKey(String key) {
        return questions.values().stream()
            .filter(question -> question.together() != null && question.together().fieldKeys().contains(key))
            .findFirst();
    }

    /** 질문 칸 전부(본인·묶음·사람 칸) */
    public static Set<String> listColumnKeys(QuestionDefinition question) {
        Set<String> keys = new LinkedHashSet<>(question.fieldKeys());
        if (question.together() != null) {
            keys.addAll(question.together().fieldKeys());
        }
        return keys;
    }

    /** 칼럼의 뒤 칸 규칙(노출 조건 또는 선행 질문). 없으면 빈 결과 */
    public Optional<ShownWhen> findFollowUpRule(String key) {
        return Optional.ofNullable(followUpRules.get(key));
    }

    /** 뒤 칸 규칙이 이 칼럼들 중 하나를 읽는 칼럼 */
    public List<String> findFollowUpColumns(Set<String> changedKeys) {
        return followUpRules.entrySet().stream()
            .filter(rule -> rule.getValue().columns().stream().anyMatch(changedKeys::contains))
            .map(Map.Entry::getKey)
            .toList();
    }

    private Map<String, ShownWhen> createFollowUpRules() {
        Map<String, ShownWhen> rules = new LinkedHashMap<>();
        columns.values().forEach(column -> {
            if (column.shownWhen() != null) {
                rules.put(column.key(), column.shownWhen());
            }
        });
        for (QuestionDefinition gate : questions.values()) {
            if (gate.gate() == null || gate.fieldKeys().isEmpty()) {
                continue;
            }
            ShownWhen opens = createOpensRule(gate.fieldKeys().getFirst(), gate.gate().opensOn());
            for (String dependentCode : gate.gate().dependents()) {
                QuestionDefinition dependent = questions.get(dependentCode);
                if (dependent == null) {
                    throw new IllegalArgumentException("선행 " + gate.code() + "의 뒤 질문이 없습니다: " + dependentCode);
                }
                listColumnKeys(dependent).forEach(key -> rules.putIfAbsent(key, opens));
            }
        }
        return Collections.unmodifiableMap(rules);
    }

    private ShownWhen createOpensRule(String gateKey, List<Object> opensOn) {
        if ("ENUM_LIST".equals(getColumn(gateKey).valueType())) {
            return new ShownWhen.Compare(gateKey, "CONTAINS_ANY", List.copyOf(opensOn));
        }
        if (opensOn.size() == 1) {
            return new ShownWhen.Compare(gateKey, "EQ", opensOn.getFirst());
        }
        return new ShownWhen.Any(opensOn.stream()
            .<ShownWhen>map(value -> new ShownWhen.Compare(gateKey, "EQ", value))
            .toList());
    }
}
