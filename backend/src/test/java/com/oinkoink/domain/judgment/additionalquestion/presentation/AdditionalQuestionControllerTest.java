package com.oinkoink.domain.judgment.additionalquestion.presentation;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.oinkoink.domain.judgment.additionalquestion.application.AdditionalQuestionService;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AdditionalQuestionsResponse;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AnswerSaveResponse;
import com.oinkoink.domain.judgment.additionalquestion.application.exception.GateNotAnsweredException;
import com.oinkoink.domain.judgment.additionalquestion.application.exception.QuestionNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.member.profile.application.exception.InvalidQuestionAnswerException;

/**
 * A22·A23(-309)의 주소·오류 코드·응답 JSON 모양을 본다. DB 없이 웹 계층만 띄운다.
 */
@WebMvcTest(AdditionalQuestionController.class)
@AutoConfigureMockMvc(addFilters = false)
class AdditionalQuestionControllerTest {

    private static final String LIST_URL = "/api/me/notices/{noticeId}/additional-questions";
    private static final String ANSWER_URL = "/api/me/notices/{noticeId}/additional-questions/{questionId}/answer";
    private static final long MEMBER_ID = 42L;
    private static final String BODY = """
        {"answers": [{"fieldKey": "residence_start_date", "subjectId": "SELF", "answerState": "ANSWERED",
                      "value": "2021-03-12"}]}
        """;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AdditionalQuestionService additionalQuestionService;

    @BeforeEach
    void signIn() {
        SecurityContextHolder.getContext()
            .setAuthentication(new UsernamePasswordAuthenticationToken(MEMBER_ID, null, List.of()));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void listPassesRepeatedQuestionIds() throws Exception {
        when(additionalQuestionService.getQuestions(MEMBER_ID, "N-M08", List.of("Q01-1", "Q22-1:parents-together")))
            .thenReturn(AdditionalQuestionsResponse.empty(JudgmentStatus.NOT_EVALUATED));

        mockMvc.perform(get(LIST_URL, "N-M08").param("questionIds", "Q01-1", "Q22-1:parents-together"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.assessmentState").value("NOT_EVALUATED"))
            .andExpect(jsonPath("$.data.totalCount").value(0));
    }

    @Test
    void saveReturnsFollowUpAndRemaining() throws Exception {
        when(additionalQuestionService.saveAnswer(eq(MEMBER_ID), eq("N-M08"), eq("Q01-1"), anyList()))
            .thenReturn(new AnswerSaveResponse("Q01-1", null, List.of("Q06-1p")));

        mockMvc.perform(put(ANSWER_URL, "N-M08", "Q01-1").contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.savedQuestionId").value("Q01-1"))
            .andExpect(jsonPath("$.data.followUpQuestion").doesNotExist())
            .andExpect(jsonPath("$.data.remainingQuestionIds[0]").value("Q06-1p"));
    }

    @Test
    void invalidAnswerIsBadRequestWithField() throws Exception {
        when(additionalQuestionService.saveAnswer(anyLong(), anyString(), anyString(), any()))
            .thenThrow(InvalidQuestionAnswerException.invalid("answers[0].value", "값의 형식이나 범위가 맞지 않습니다."));

        mockMvc.perform(put(ANSWER_URL, "N-M08", "Q01-1").contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.error.errors[0].field").value("answers[0].value"));
    }

    @Test
    void emptyAnswersAreBadRequest() throws Exception {
        mockMvc.perform(put(ANSWER_URL, "N-M08", "Q01-1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"answers\": []}"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void unknownQuestionAndClosedGateAreMapped() throws Exception {
        when(additionalQuestionService.saveAnswer(eq(MEMBER_ID), eq("N-M08"), eq("Q01-1"), anyList()))
            .thenThrow(new QuestionNotFoundException("Q01-1"));
        when(additionalQuestionService.saveAnswer(eq(MEMBER_ID), eq("N-M08"), eq("Q12-2"), anyList()))
            .thenThrow(new GateNotAnsweredException("Q12-2"));

        mockMvc.perform(put(ANSWER_URL, "N-M08", "Q01-1").contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error.code").value("QUESTION_NOT_FOUND"));
        mockMvc.perform(put(ANSWER_URL, "N-M08", "Q12-2").contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.error.code").value("GATE_NOT_ANSWERED"));
    }

    @Test
    void malformedQuestionIdIsBadRequest() throws Exception {
        mockMvc.perform(put(ANSWER_URL, "N-M08", "drop table").contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isBadRequest());
    }
}
