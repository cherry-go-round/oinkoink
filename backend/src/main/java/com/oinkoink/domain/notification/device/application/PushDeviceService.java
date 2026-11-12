package com.oinkoink.domain.notification.device.application;

import java.util.UUID;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.session.application.AuthService;
import com.oinkoink.domain.notification.device.infrastructure.PushDeviceDao;

@Service
public class PushDeviceService {
    private final AuthService authService;
    private final PushDeviceDao repository;

    public PushDeviceService(AuthService authService, PushDeviceDao repository) {
        this.authService = authService;
        this.repository = repository;
    }

    @Transactional
    public void registerDevice(long memberId, UUID installationId, String pushToken, String platform,
        String refreshToken) {
        UUID sessionId = authService.getActiveSessionId(memberId, refreshToken);
        repository.lockRegistrations();
        if (repository.hasDifferentOwnerAndToken(installationId, memberId, pushToken)) {
            throw new AccessDeniedException("기기 등록 요청을 처리할 수 없습니다.");
        }
        repository.save(installationId, memberId, sessionId, pushToken, platform);
    }

    @Transactional
    public void deleteDevice(long memberId, UUID installationId) {
        repository.deleteByMemberAndInstallation(memberId, installationId);
    }
}
