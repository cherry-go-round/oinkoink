package com.oinkoink.domain.housingapplication.applicationrecord.presentation.schedule;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.NextTaskService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.NextTaskResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.schedule.api.NextTaskApi;
import com.oinkoink.global.response.ApiResponse;

/**
 * 신청 상세(07-6) 다음 할 일의 실행. HTTP 계약과 문서는 {@link NextTaskApi}에서 관리한다.
 */
@RestController
public class NextTaskController implements NextTaskApi {
    private final NextTaskService service;

    public NextTaskController(NextTaskService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<NextTaskResponse> getNextTasks(Long memberId, String applicationId) {
        return ApiResponse.success(service.getNextTasks(memberId, applicationId));
    }
}
