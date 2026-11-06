package com.oinkoink.domain.preparation.presentation;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.preparation.application.CustomTaskService;
import com.oinkoink.domain.preparation.application.dto.response.CustomTask;
import com.oinkoink.domain.preparation.presentation.api.CustomTaskApi;
import com.oinkoink.domain.preparation.presentation.dto.CompletionRequest;
import com.oinkoink.domain.preparation.presentation.dto.TaskRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 직접 추가한 할 일의 실행. HTTP 계약과 문서는 {@link CustomTaskApi}에서 관리한다.
 */
@RestController
public class CustomTaskController implements CustomTaskApi {
    private final CustomTaskService service;

    public CustomTaskController(CustomTaskService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<List<CustomTask>> findTasks(Long memberId, @Nullable LocalDate from,
        @Nullable LocalDate to) {
        return ApiResponse.success(service.findTasks(memberId, from, to));
    }

    @Override
    public ApiResponse<CustomTask> getTask(Long memberId, long taskId) {
        return ApiResponse.success(service.getTask(memberId, taskId));
    }

    @Override
    public ResponseEntity<ApiResponse<CustomTask>> createTask(Long memberId, TaskRequest request) {
        CustomTask created = service.createTask(memberId, request.toInput());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(created));
    }

    @Override
    public ApiResponse<CustomTask> replaceTask(Long memberId, long taskId, TaskRequest request) {
        return ApiResponse.success(service.replaceTask(memberId, taskId, request.toInput()));
    }

    @Override
    public ApiResponse<CustomTask> setCompleted(Long memberId, long taskId, CompletionRequest request) {
        return ApiResponse.success(service.setCompleted(memberId, taskId, request.completed()));
    }

    @Override
    public ApiResponse<Void> deleteTask(Long memberId, long taskId) {
        service.deleteTask(memberId, taskId);
        return ApiResponse.success(null);
    }
}
