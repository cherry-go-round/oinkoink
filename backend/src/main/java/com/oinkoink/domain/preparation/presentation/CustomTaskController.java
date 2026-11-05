package com.oinkoink.domain.preparation.presentation;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.oinkoink.domain.preparation.application.CustomTask;
import com.oinkoink.domain.preparation.application.CustomTaskService;
import com.oinkoink.domain.preparation.domain.CustomTaskInput;
import com.oinkoink.global.response.ApiResponse;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/me/custom-tasks")
public class CustomTaskController {
    private final CustomTaskService service;

    public CustomTaskController(CustomTaskService service) {
        this.service = service;
    }

    @GetMapping
    public ApiResponse<List<CustomTask>> findTasks(@AuthenticationPrincipal Long memberId,
        @RequestParam(required = false) @Nullable LocalDate from,
        @RequestParam(required = false) @Nullable LocalDate to) {
        return ApiResponse.success(service.findTasks(memberId, from, to));
    }

    @GetMapping("/{taskId}")
    public ApiResponse<CustomTask> getTask(@AuthenticationPrincipal Long memberId, @PathVariable long taskId) {
        return ApiResponse.success(service.getTask(memberId, taskId));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CustomTask> createTask(@AuthenticationPrincipal Long memberId,
        @Valid @RequestBody TaskRequest request) {
        return ApiResponse.success(service.createTask(memberId, request.toInput()));
    }

    @PutMapping("/{taskId}")
    public ApiResponse<CustomTask> replaceTask(@AuthenticationPrincipal Long memberId, @PathVariable long taskId,
        @Valid @RequestBody TaskRequest request) {
        return ApiResponse.success(service.replaceTask(memberId, taskId, request.toInput()));
    }

    @PutMapping("/{taskId}/completion")
    public ApiResponse<CustomTask> setCompleted(@AuthenticationPrincipal Long memberId, @PathVariable long taskId,
        @Valid @RequestBody CompletionRequest request) {
        return ApiResponse.success(service.setCompleted(memberId, taskId, request.completed()));
    }

    @DeleteMapping("/{taskId}")
    public ApiResponse<Void> deleteTask(@AuthenticationPrincipal Long memberId, @PathVariable long taskId) {
        service.deleteTask(memberId, taskId);
        return ApiResponse.success(null);
    }

    public record TaskRequest(@NotBlank @Size(max = 200) String title, @Nullable LocalDate dueDate,
        @Nullable @JsonFormat(pattern = "HH:mm") LocalTime dueTime,
        @Nullable @Size(max = 2000) String memo, @Nullable Long applicationId) {
        CustomTaskInput toInput() {
            return new CustomTaskInput(title, dueDate, dueTime, memo, applicationId);
        }
    }

    public record CompletionRequest(@NotNull Boolean completed) {
    }
}
