package com.oinkoink.domain.notification.device.presentation;

import java.util.UUID;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notification.device.application.PushDeviceService;
import com.oinkoink.domain.notification.device.presentation.api.PushDeviceApi;
import com.oinkoink.domain.notification.device.presentation.dto.PushDeviceRequest;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class PushDeviceController implements PushDeviceApi {
    private final PushDeviceService service;

    public PushDeviceController(PushDeviceService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<Void> registerDevice(Long memberId, UUID installationId, PushDeviceRequest request) {
        service.registerDevice(memberId, installationId, request.pushToken(), request.platform(),
            request.refreshToken());
        return ApiResponse.success(null);
    }

    @Override
    public ApiResponse<Void> deleteDevice(Long memberId, UUID installationId) {
        service.deleteDevice(memberId, installationId);
        return ApiResponse.success(null);
    }
}
