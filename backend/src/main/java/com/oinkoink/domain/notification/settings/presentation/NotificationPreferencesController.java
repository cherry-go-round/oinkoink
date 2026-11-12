package com.oinkoink.domain.notification.settings.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notification.settings.application.NotificationPreferencesService;
import com.oinkoink.domain.notification.settings.application.dto.response.NotificationPreferencesResponse;
import com.oinkoink.domain.notification.settings.presentation.api.NotificationPreferencesApi;
import com.oinkoink.domain.notification.settings.presentation.dto.NotificationPreferencesRequest;
import com.oinkoink.global.response.ApiResponse;

@RestController
public class NotificationPreferencesController implements NotificationPreferencesApi {
    private final NotificationPreferencesService service;

    public NotificationPreferencesController(NotificationPreferencesService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<NotificationPreferencesResponse> getPreferences(Long memberId) {
        return ApiResponse.success(service.getPreferences(memberId));
    }

    @Override
    public ApiResponse<NotificationPreferencesResponse> savePreferences(Long memberId,
        NotificationPreferencesRequest request) {
        return ApiResponse.success(service.savePreferences(memberId, request.applicationSchedule(),
            request.documentDeadline(), request.noticeChange()));
    }
}
