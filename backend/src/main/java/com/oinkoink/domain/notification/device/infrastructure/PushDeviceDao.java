package com.oinkoink.domain.notification.device.infrastructure;

import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.member.session.application.PushDeviceLogoutPort;

/** 설치와 푸시 주소의 등록 및 연결 해제. 호출자는 트랜잭션을 유지해야 한다. */
@Repository
public class PushDeviceDao implements PushDeviceLogoutPort {

    private final JdbcClient jdbc;

    public PushDeviceDao(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void lockRegistrations() {
        jdbc.sql("select pg_advisory_xact_lock(598)").query().singleRow();
    }

    public boolean hasDifferentOwnerAndToken(UUID installationId, long memberId, String pushToken) {
        return jdbc.sql("""
                select exists(select 1 from housing.push_device
                    where installation_id = :installationId and member_id <> :memberId and push_token <> :pushToken)
                """)
            .param("installationId", installationId).param("memberId", memberId).param("pushToken", pushToken)
            .query(Boolean.class).single();
    }

    public void save(UUID installationId, long memberId, UUID sessionId, String pushToken, String platform) {
        jdbc.sql("delete from housing.push_device where push_token = :token and installation_id <> :installationId")
            .param("token", pushToken).param("installationId", installationId).update();
        jdbc.sql("""
                insert into housing.push_device (installation_id, member_id, session_id, push_token, platform)
                values (:installationId, :memberId, :sessionId, :token, :platform)
                on conflict (installation_id) do update set member_id = excluded.member_id,
                    session_id = excluded.session_id, push_token = excluded.push_token,
                    platform = excluded.platform, updated_at = clock_timestamp()
                """)
            .param("installationId", installationId).param("memberId", memberId).param("sessionId", sessionId)
            .param("token", pushToken).param("platform", platform).update();
    }

    public void deleteByMemberAndInstallation(long memberId, UUID installationId) {
        jdbc.sql("delete from housing.push_device where member_id = :memberId and installation_id = :installationId")
            .param("memberId", memberId).param("installationId", installationId).update();
    }

    @Override
    public void deleteBySessionId(UUID sessionId) {
        jdbc.sql("delete from housing.push_device where session_id = :sessionId")
            .param("sessionId", sessionId).update();
    }
}
