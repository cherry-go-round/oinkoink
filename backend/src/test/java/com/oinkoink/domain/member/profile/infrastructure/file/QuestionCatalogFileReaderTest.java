package com.oinkoink.domain.member.profile.infrastructure.file;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.question.FollowUpStates;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.domain.member.profile.domain.question.SaveScope;

/**
 * 카탈로그 파일(BE 복사본)의 추가 질문 읽기와 뒤 칸 규칙(-309).
 */
class QuestionCatalogFileReaderTest {

    private static final QuestionCatalog CATALOG = QuestionCatalogFileReader.readQuestionCatalog();
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 5);

    @Test
    void readsAllQuestionsWithGroupsAndGates() {
        assertThat(CATALOG.findQuestions()).hasSize(114);
        QuestionDefinition parentIncome = CATALOG.findQuestion("Q22-1").orElseThrow();
        assertThat(parentIncome.together()).isNotNull();
        assertThat(parentIncome.together().fieldKeys()).containsExactly("co_registered_parents_monthly_income");
        assertThat(CATALOG.findQuestion("Q06-1p").orElseThrow().isGateWithoutColumn()).isTrue();
        assertThat(CATALOG.findQuestion("Q21-6").orElseThrow().saveScope()).isEqualTo(SaveScope.NOTICE_ONLY);
        assertThat(CATALOG.findQuestionByTogetherKey("co_registered_members_car_value").orElseThrow().code())
            .isEqualTo("Q22-10");
    }

    @Test
    void gateFollowUpsAreRecomputedInChain() {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        answers.put("is_national_merit", ProfileAnswer.answered(false));
        answers.put("national_merit_category", ProfileAnswer.answered("NATIONAL_MERIT"));

        Map<String, ProfileAnswer> no = FollowUpStates.recompute(CATALOG, answers, Set.of("is_national_merit"),
            key -> true, TODAY);
        assertThat(no.get("national_merit_category").state()).isEqualTo(AnswerState.NOT_APPLICABLE);

        answers.putAll(no);
        answers.put("is_national_merit", ProfileAnswer.unknown());
        Map<String, ProfileAnswer> unknown = FollowUpStates.recompute(CATALOG, answers, Set.of("is_national_merit"),
            key -> true, TODAY);
        assertThat(unknown.get("national_merit_category").state()).isEqualTo(AnswerState.UNKNOWN);

        answers.putAll(unknown);
        answers.put("is_national_merit", ProfileAnswer.answered(true));
        Map<String, ProfileAnswer> yes = FollowUpStates.recompute(CATALOG, answers, Set.of("is_national_merit"),
            key -> true, TODAY);
        assertThat(yes.get("national_merit_category").state()).as("다시 묻는다").isEqualTo(AnswerState.NOT_ANSWERED);
    }

    @Test
    void questionPointingToMissingColumnStopsStartup() {
        String json = """
            {"columns": [], "questions": [{"code": "Q99-1", "field_keys": ["missing"], "label": "l", "title": "t",
             "reason": "r", "target": "SELF", "save_scope": "PROFILE", "allow_unknown": true, "input_type": "DATE"}]}
            """;
        assertThatThrownBy(() -> QuestionCatalogFileReader.readQuestionCatalog(
            new ByteArrayResource(json.getBytes(StandardCharsets.UTF_8))))
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("Q99-1");
    }
}
