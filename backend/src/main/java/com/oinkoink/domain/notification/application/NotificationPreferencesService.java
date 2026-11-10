package com.oinkoink.domain.notification.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notification.application.dto.response.NotificationPreferencesResponse;
import com.oinkoink.domain.notification.infrastructure.NotificationPreferencesRepository;

@Service
public class NotificationPreferencesService {
    private final NotificationPreferencesRepository repository;

    public NotificationPreferencesService(NotificationPreferencesRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public NotificationPreferencesResponse getPreferences(long memberId) {
        return repository.findByMemberId(memberId).orElseGet(NotificationPreferencesResponse::unselected);
    }

    @Transactional
    public NotificationPreferencesResponse savePreferences(long memberId, boolean applicationSchedule,
        boolean documentDeadline, boolean noticeChange) {
        return repository.save(memberId, applicationSchedule, documentDeadline, noticeChange);
    }
}
