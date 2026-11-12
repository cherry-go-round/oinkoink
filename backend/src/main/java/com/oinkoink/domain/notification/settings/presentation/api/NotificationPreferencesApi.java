package com.oinkoink.domain.notification.settings.presentation.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.notification.settings.application.dto.response.NotificationPreferencesResponse;
import com.oinkoink.domain.notification.settings.presentation.dto.NotificationPreferencesRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

@Tag(name = "알림 설정")
public interface NotificationPreferencesApi {
    @GetMapping("/api/me/notification-preferences")
    @Operation(summary = "알림 설정 조회")
    ApiResponse<NotificationPreferencesResponse> getPreferences(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId);

    @PutMapping("/api/me/notification-preferences")
    @Operation(summary = "알림 설정 저장")
    ApiResponse<NotificationPreferencesResponse> savePreferences(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @Valid @RequestBody NotificationPreferencesRequest request);
}
