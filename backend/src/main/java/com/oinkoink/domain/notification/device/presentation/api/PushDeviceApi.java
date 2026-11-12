package com.oinkoink.domain.notification.device.presentation.api;

import java.util.UUID;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.notification.device.presentation.dto.PushDeviceRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@Tag(name = "푸시 기기")
public interface PushDeviceApi {
    @PutMapping("/api/me/push-devices/{installationId}")
    @Operation(summary = "푸시 기기 등록 및 갱신")
    ApiResponse<Void> registerDevice(@Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @PathVariable UUID installationId, @Valid @RequestBody PushDeviceRequest request);

    @DeleteMapping("/api/me/push-devices/{installationId}")
    @Operation(summary = "현재 회원의 푸시 기기 해제")
    ApiResponse<Void> deleteDevice(@Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @PathVariable UUID installationId);
}
