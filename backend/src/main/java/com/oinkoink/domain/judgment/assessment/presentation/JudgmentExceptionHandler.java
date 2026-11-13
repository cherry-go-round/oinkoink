package com.oinkoink.domain.judgment.assessment.presentation;

import java.util.List;
import java.util.Objects;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.oinkoink.domain.judgment.additionalquestion.application.exception.GateNotAnsweredException;
import com.oinkoink.domain.judgment.additionalquestion.application.exception.QuestionNotAvailableException;
import com.oinkoink.domain.judgment.additionalquestion.application.exception.QuestionNotFoundException;
import com.oinkoink.domain.judgment.additionalquestion.presentation.AdditionalQuestionController;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentRecordNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.exception.MemberNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.exception.NoticeNotFoundException;
import com.oinkoink.domain.judgment.directcheck.application.exception.DirectCheckNotFoundException;
import com.oinkoink.domain.judgment.noticeanswer.application.exception.TrackNotAvailableException;
import com.oinkoink.domain.judgment.noticeanswer.application.exception.TrackNotFoundException;
import com.oinkoink.domain.member.profile.application.exception.InvalidQuestionAnswerException;
import com.oinkoink.domain.notice.document.application.exception.EvidenceSubjectNotFoundException;
import com.oinkoink.domain.notice.document.application.exception.InvalidEvidenceSubjectException;
import com.oinkoink.global.error.ApiError;
import com.oinkoink.global.error.ApiErrorLogger;
import com.oinkoink.global.error.ErrorCode;
import com.oinkoink.global.error.InputError;
import com.oinkoink.global.response.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 판정 업무의 예외를 HTTP 오류로 변환한다. 업무 예외를 global에 의존시키지 않는다.
 */
@RestControllerAdvice(assignableTypes = {NoticeAssessmentController.class, AssessmentController.class,
    AdditionalQuestionController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class JudgmentExceptionHandler {

    @ExceptionHandler(NoticeNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleNoticeNotFound(NoticeNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("NOTICE_NOT_FOUND", "공고가 없습니다."), request, exception);
    }

    /**
     * 정상 흐름이다. 화면은 이 응답을 받으면 A2로 판정한다(명세 1.1).
     */
    @ExceptionHandler(AssessmentNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleAssessmentNotFound(AssessmentNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("ASSESSMENT_NOT_FOUND", "지금 기준 판정 결과가 없습니다. 판정을 실행해 주세요."),
            request, exception);
    }

    /**
     * 남의 기록이 있는지 드러내지 않도록 없음·본인 아님·신청 구분 없음을 같은 응답으로 준다.
     */
    @ExceptionHandler(AssessmentRecordNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleAssessmentRecordNotFound(AssessmentRecordNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("ASSESSMENT_RECORD_NOT_FOUND", "판정 기록이 없습니다."), request, exception);
    }

    /**
     * 명세 오류 코드를 늘리지 않으려고 없는 공고와 같은 코드를 쓰고 메시지로만 구별한다(A6 -358).
     */
    @ExceptionHandler(TrackNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleTrackNotFound(TrackNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("NOTICE_NOT_FOUND", "공고에 없는 신청 구분입니다."), request, exception);
    }

    @ExceptionHandler(TrackNotAvailableException.class)
    public ResponseEntity<ApiResponse<Void>> handleTrackNotAvailable(TrackNotAvailableException exception,
        HttpServletRequest request) {
        return respond(HttpStatus.CONFLICT, ApiError.of("TRACK_NOT_AVAILABLE", "공고 정정으로 없어진 신청 구분입니다."),
            request, exception);
    }

    /**
     * 지원하지 않는 근거 대상 종류나 필수 대상 id 누락을 잘못된 요청으로 알린다.
     */
    @ExceptionHandler(InvalidEvidenceSubjectException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidSubject(InvalidEvidenceSubjectException exception,
        HttpServletRequest request) {
        return respond(HttpStatus.BAD_REQUEST, ApiError.of("INVALID_SUBJECT", "근거 대상을 확인해 주세요."), request,
            exception);
    }

    @ExceptionHandler(EvidenceSubjectNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleSubjectNotFound(EvidenceSubjectNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("SUBJECT_NOT_FOUND", "근거 대상이 없습니다."), request, exception);
    }

    /**
     * 체크할 직접 확인 조건이 없다(A31·A32 -665). A7 근거 대상 없음과 같은 코드를 쓰고 메시지로만 구별한다.
     */
    @ExceptionHandler(DirectCheckNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleDirectCheckNotFound(DirectCheckNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("SUBJECT_NOT_FOUND", "직접 확인 조건이 없습니다."), request, exception);
    }

    @ExceptionHandler(QuestionNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleQuestionNotFound(QuestionNotFoundException exception,
        HttpServletRequest request) {
        return notFound(ApiError.of("QUESTION_NOT_FOUND", "없는 질문입니다."), request, exception);
    }

    @ExceptionHandler(QuestionNotAvailableException.class)
    public ResponseEntity<ApiResponse<Void>> handleQuestionNotAvailable(QuestionNotAvailableException exception,
        HttpServletRequest request) {
        return respond(HttpStatus.CONFLICT, ApiError.of("QUESTION_NOT_AVAILABLE", "이 공고에서 더 묻지 않는 질문입니다."),
            request, exception);
    }

    @ExceptionHandler(GateNotAnsweredException.class)
    public ResponseEntity<ApiResponse<Void>> handleGateNotAnswered(GateNotAnsweredException exception,
        HttpServletRequest request) {
        return respond(HttpStatus.CONFLICT, ApiError.of("GATE_NOT_ANSWERED", "앞 질문에 먼저 답해 주세요."), request,
            exception);
    }

    /**
     * 추가 질문 답 검사 실패(A23). 입력 위치가 있으면 {@code errors[]}에 담는다. 답 값은 메시지에 넣지 않는다.
     */
    @ExceptionHandler(InvalidQuestionAnswerException.class)
    public ResponseEntity<ApiResponse<Void>> handleInvalidAnswer(InvalidQuestionAnswerException exception,
        HttpServletRequest request) {
        String field = exception.getField();
        String message = InvalidQuestionAnswerException.ANSWER_STATE_NOT_ALLOWED.equals(exception.getCode())
            ? "이 질문에서 받을 수 없는 답입니다."
            : "입력값을 확인해 주세요.";
        ApiError error = new ApiError(exception.getCode(), message,
            field == null ? List.of() : List.of(new InputError(field, Objects.requireNonNull(exception.getMessage()))));
        return respond(HttpStatus.BAD_REQUEST, error, request, exception);
    }

    /** 토큰은 유효하지만 회원 행이 없으면 다른 인증 실패와 같은 응답을 준다(A6 -358). */
    @ExceptionHandler(MemberNotFoundException.class)
    public ResponseEntity<ApiResponse<Void>> handleMemberNotFound(MemberNotFoundException exception,
        HttpServletRequest request) {
        ErrorCode code = ErrorCode.UNAUTHORIZED;
        return respond(HttpStatus.UNAUTHORIZED, ApiError.of(code.name(), code.getMessage()), request, exception);
    }

    private static ResponseEntity<ApiResponse<Void>> notFound(ApiError error, HttpServletRequest request,
        RuntimeException exception) {
        return respond(HttpStatus.NOT_FOUND, error, request, exception);
    }

    private static ResponseEntity<ApiResponse<Void>> respond(HttpStatus status, ApiError error,
        HttpServletRequest request, RuntimeException exception) {
        ApiErrorLogger.logError(error, status.value(), request, exception);
        return ResponseEntity.status(status).body(ApiResponse.failure(error));
    }
}
