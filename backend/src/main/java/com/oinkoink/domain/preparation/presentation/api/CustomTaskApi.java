package com.oinkoink.domain.preparation.presentation.api;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.preparation.application.dto.response.CustomTask;
import com.oinkoink.domain.preparation.presentation.dto.CompletionRequest;
import com.oinkoink.domain.preparation.presentation.dto.TaskRequest;
import com.oinkoink.global.response.ApiResponse;

import jakarta.validation.Valid;

/**
 * 직접 추가한 할 일의 HTTP 계약·입력 검증·문서. 회원은 JWT의 회원 id다. Controller는 이 계약의 실행만 구현한다.
 */
public interface CustomTaskApi {

    @GetMapping("/api/me/custom-tasks")
    ApiResponse<List<CustomTask>> findTasks(
        @AuthenticationPrincipal Long memberId,
        @RequestParam(name = "from", required = false)
        @Nullable LocalDate from,
        @RequestParam(name = "to", required = false)
        @Nullable LocalDate to);

    @GetMapping("/api/me/custom-tasks/{taskId}")
    ApiResponse<CustomTask> getTask(
        @AuthenticationPrincipal Long memberId,
        @PathVariable("taskId") long taskId);

    /** 만든 할 일을 201로 돌려준다. */
    @PostMapping("/api/me/custom-tasks")
    @io.swagger.v3.oas.annotations.responses.ApiResponse(
        responseCode = "201",
        description = "Created",
        useReturnTypeSchema = true)
    ResponseEntity<ApiResponse<CustomTask>> createTask(
        @AuthenticationPrincipal Long memberId,
        @Valid
        @RequestBody
        TaskRequest request);

    @PutMapping("/api/me/custom-tasks/{taskId}")
    ApiResponse<CustomTask> replaceTask(
        @AuthenticationPrincipal Long memberId,
        @PathVariable("taskId") long taskId,
        @Valid
        @RequestBody
        TaskRequest request);

    @PutMapping("/api/me/custom-tasks/{taskId}/completion")
    ApiResponse<CustomTask> setCompleted(
        @AuthenticationPrincipal Long memberId,
        @PathVariable("taskId") long taskId,
        @Valid
        @RequestBody
        CompletionRequest request);

    @DeleteMapping("/api/me/custom-tasks/{taskId}")
    ApiResponse<Void> deleteTask(
        @AuthenticationPrincipal Long memberId,
        @PathVariable("taskId") long taskId);
}
