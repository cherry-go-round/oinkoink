package com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.StatusConfirmationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation.api.StatusConfirmationApi;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.confirmation.dto.ConfirmationHideRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 상태 확인 건(B18)·숨김 저장(B19)의 실행. HTTP 계약과 문서는 {@link StatusConfirmationApi}에서 관리한다.
 */
@RestController
public class StatusConfirmationController implements StatusConfirmationApi {
    private final StatusConfirmationService service;

    public StatusConfirmationController(StatusConfirmationService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<StatusConfirmationResponse> findConfirmations(Long memberId) {
        return ApiResponse.success(service.findConfirmations(memberId));
    }

    @Override
    public ApiResponse<Void> hideConfirmation(Long memberId, String applicationId, ConfirmationHideRequest request) {
        service.hideConfirmation(memberId, applicationId, request.confirmationKey(), request.hide());
        return ApiResponse.success(null);
    }
}
