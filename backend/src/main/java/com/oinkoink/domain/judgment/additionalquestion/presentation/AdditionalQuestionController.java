package com.oinkoink.domain.judgment.additionalquestion.presentation;

import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.judgment.additionalquestion.application.AdditionalQuestionService;
import com.oinkoink.domain.judgment.additionalquestion.application.AdditionalQuestionService.AnswerInput;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AdditionalQuestionsResponse;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AnswerSaveResponse;
import com.oinkoink.domain.judgment.additionalquestion.presentation.api.AdditionalQuestionApi;
import com.oinkoink.domain.judgment.additionalquestion.presentation.dto.AnswerSaveRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 추가 질문 목록(A22)·답 저장(A23)의 실행. HTTP 계약과 문서는 {@link AdditionalQuestionApi}에서 관리한다.
 */
@RestController
public class AdditionalQuestionController implements AdditionalQuestionApi {

    private final AdditionalQuestionService additionalQuestionService;

    public AdditionalQuestionController(AdditionalQuestionService additionalQuestionService) {
        this.additionalQuestionService = additionalQuestionService;
    }

    @Override
    public ApiResponse<AdditionalQuestionsResponse> getAdditionalQuestions(Long memberId, String noticeId,
        @Nullable List<String> questionIds) {
        return ApiResponse.success(additionalQuestionService.getQuestions(memberId, noticeId,
            questionIds == null ? List.of() : questionIds));
    }

    @Override
    public ApiResponse<AnswerSaveResponse> saveAnswer(Long memberId, String noticeId, String questionId,
        AnswerSaveRequest request) {
        List<AnswerInput> answers = request.answers().stream()
            .map(answer -> new AnswerInput(answer.fieldKey(), answer.subjectId(), answer.answerState(),
                answer.value()))
            .toList();
        return ApiResponse.success(additionalQuestionService.saveAnswer(memberId, noticeId, questionId, answers));
    }
}
