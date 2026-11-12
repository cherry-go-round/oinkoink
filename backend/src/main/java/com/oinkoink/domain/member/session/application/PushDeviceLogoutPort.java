package com.oinkoink.domain.member.session.application;

import java.util.UUID;

/** 로그아웃한 세션에 연결된 푸시 등록을 제거한다. */
public interface PushDeviceLogoutPort {
    void deleteBySessionId(UUID sessionId);
}
