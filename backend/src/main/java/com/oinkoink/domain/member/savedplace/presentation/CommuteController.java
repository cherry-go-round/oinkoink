package com.oinkoink.domain.member.savedplace.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.member.savedplace.application.CommuteService;
import com.oinkoink.domain.member.savedplace.application.dto.response.CommuteResponse;
import com.oinkoink.domain.member.savedplace.presentation.api.CommuteApi;
import com.oinkoink.domain.member.savedplace.presentation.dto.CommuteRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 출퇴근 경로 API의 실행. HTTP 계약과 문서는 {@link CommuteApi}에서 관리한다.
 */
@RestController
public class CommuteController implements CommuteApi {

    private final CommuteService commuteService;

    public CommuteController(CommuteService commuteService) {
        this.commuteService = commuteService;
    }

    @Override
    public ApiResponse<CommuteResponse> findCommutes(Long memberId, CommuteRequest request) {
        return ApiResponse.success(commuteService.findCommutes(memberId, request.toServiceRequest()));
    }
}
