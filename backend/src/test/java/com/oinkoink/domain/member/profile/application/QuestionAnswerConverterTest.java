package com.oinkoink.domain.member.profile.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.profile.application.exception.InvalidQuestionAnswerException;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.domain.member.profile.infrastructure.file.QuestionCatalogFileReader;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeFactory;

/**
 * 추가 질문 답 값 검사(-309 D4·D8). 카탈로그는 실제 BE 복사본이다.
 */
class QuestionAnswerConverterTest {

    private static final QuestionCatalog CATALOG = QuestionCatalogFileReader.readQuestionCatalog();
    private static final QuestionAnswerConverter CONVERTER = new QuestionAnswerConverter(CATALOG);
    private static final JsonNodeFactory JSON = JsonNodeFactory.instance;
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 5);

    @Test
    void regionIsFiveDigitCode() {
        assertThat(convert("Q02-1", "workplace_sigungu", "ANSWERED", JSON.stringNode("41150")).value())
            .isEqualTo("41150");
        assertInvalid("Q02-1", "workplace_sigungu", "ANSWERED", JSON.stringNode("경기도 의정부시"));
    }

    @Test
    void specialNoneCodeBecomesEmptyList() {
        JsonNode none = JSON.arrayNode().add("NONE");
        assertThat(convert("Q10-2", "parents_recipient_status", "ANSWERED", none).value()).isEqualTo(List.of());
        assertInvalid("Q10-2", "parents_recipient_status", "ANSWERED", JSON.arrayNode().add("NONE").add("RECIPIENT"));
        assertInvalid("Q10-2", "parents_recipient_status", "ANSWERED", JSON.arrayNode().add("UNKNOWN_CODE"));
    }

    @Test
    void rangesAreChecked() {
        assertInvalid("Q01-1", "residence_start_date", "ANSWERED", JSON.stringNode("2026-11-06"));
        assertInvalid("Q22-1", "co_registered_parents_monthly_income", "ANSWERED", JSON.numberNode(-1L));
        assertThat(convert("Q22-1", "co_registered_parents_monthly_income", "ANSWERED", JSON.numberNode(0L)).value())
            .isEqualTo(0L);
    }

    @Test
    void statesFollowQuestionRules() {
        assertThat(convert("Q01-1", "residence_start_date", "UNKNOWN", null).state()).isEqualTo(AnswerState.UNKNOWN);
        assertThatThrownBy(() -> convert("Q19-1", "children[].is_adopted", "UNKNOWN", null))
            .as("모름을 받지 않는 질문")
            .isInstanceOfSatisfying(InvalidQuestionAnswerException.class, exception ->
                assertThat(exception.getCode()).isEqualTo(InvalidQuestionAnswerException.ANSWER_STATE_NOT_ALLOWED));
        assertThatThrownBy(() -> convert("Q01-1", "residence_start_date", "NOT_APPLICABLE", null))
            .isInstanceOf(InvalidQuestionAnswerException.class);
        assertThat(convert("Q06-1p", "Q06-1p", "ANSWERED", JSON.booleanNode(true)).value())
            .as("칼럼 없는 선행은 예/아니오").isEqualTo(true);
    }

    private static ProfileAnswer convert(String code, String fieldKey, String state, JsonNode value) {
        QuestionDefinition question = CATALOG.findQuestion(code).orElseThrow();
        return CONVERTER.convert(question, 0, fieldKey, state, value, TODAY);
    }

    private static void assertInvalid(String code, String fieldKey, String state, JsonNode value) {
        assertThatThrownBy(() -> convert(code, fieldKey, state, value))
            .isInstanceOfSatisfying(InvalidQuestionAnswerException.class, exception -> {
                assertThat(exception.getCode()).isEqualTo(InvalidQuestionAnswerException.VALIDATION_FAILED);
                assertThat(exception.getField()).isEqualTo("answers[0].value");
            });
    }
}
