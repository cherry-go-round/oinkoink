package com.oinkoink.domain.notification.delivery.infrastructure;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notification.delivery.application.PushNotification;

@Repository
public class PushDeliveryDao {
    private final JdbcClient jdbc;

    public PushDeliveryDao(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void enqueue(PushNotification notification, Instant now) {
        jdbc.sql("""
            insert into housing.push_delivery
                (id, member_id, installation_id, deduplication_key, notification_type, title, body,
                 application_id, notice_id, status, scheduled_at, next_attempt_at, updated_at)
            select gen_random_uuid(), d.member_id, d.installation_id, :key, :type, :title, :body,
                   :applicationId, :noticeId, 'PENDING', :now, :now, :now
            from housing.push_device d join housing.notification_preference p on p.member_id = d.member_id
            where d.member_id = :memberId and
                case when :type = 'DOCUMENT_DEADLINE' then p.document_deadline else p.application_schedule end
            on conflict (member_id, deduplication_key, installation_id) do nothing
            """)
            .param("memberId", notification.memberId()).param("key", notification.deduplicationKey())
            .param("type", notification.type().name()).param("title", notification.title())
            .param("body", notification.body()).param("applicationId", notification.applicationId())
            .param("noticeId", notification.noticeId()).param("now", Timestamp.from(now)).update();
    }

    /** 한 번에 한 건을 선점하고 트랜잭션을 마친다. claim_id는 만료 후 늦게 돌아온 처리기를 차단한다. */
    @Transactional
    public Optional<Claim> claim(Instant now, boolean includeReceipts) {
        UUID claimId = UUID.randomUUID();
        List<Claim> claims = jdbc.sql("""
            with candidate as (
                select id from housing.push_delivery
                where ((status = 'PENDING' or (:includeReceipts and status = 'RECEIPT')) and next_attempt_at <= :now)
                   or ((status = 'SENDING' or (:includeReceipts and status = 'CHECKING')) and claim_until <= :now)
                order by next_attempt_at, id for update skip locked limit 1
            )
            update housing.push_delivery p set
                status = case when p.status in ('RECEIPT', 'CHECKING') then 'CHECKING' else 'SENDING' end,
                attempts = p.attempts + case when p.status in ('PENDING', 'SENDING') then 1 else 0 end,
                claim_id = :claimId, claim_until = :claimUntil, updated_at = :now
            from candidate c where p.id = c.id
            returning p.id, p.claim_id, p.claim_until, p.member_id, p.installation_id, p.deduplication_key,
                p.notification_type, p.title, p.body, p.application_id, p.notice_id, p.status,
                p.attempts, p.scheduled_at, p.ticket_id, p.sent_token, p.sent_registration_at
            """)
            .param("now", Timestamp.from(now)).param("claimId", claimId).param("includeReceipts", includeReceipts)
            .param("claimUntil", Timestamp.from(now.plusSeconds(120)))
            .query((rs, _) -> new Claim(rs.getObject("id", UUID.class), rs.getObject("claim_id", UUID.class),
                rs.getLong("member_id"), rs.getObject("installation_id", UUID.class),
                new PushNotification(rs.getLong("member_id"), rs.getString("deduplication_key"),
                    PushNotification.Type.valueOf(rs.getString("notification_type")), rs.getString("title"),
                    rs.getString("body"), rs.getString("application_id"), rs.getString("notice_id")),
                rs.getString("status"), rs.getInt("attempts"), rs.getTimestamp("scheduled_at").toInstant(),
                rs.getTimestamp("claim_until").toInstant(),
                rs.getString("ticket_id"), rs.getString("sent_token"),
                rs.getObject("sent_registration_at", OffsetDateTime.class))).list();
        return claims.stream().findFirst();
    }

    public Optional<Device> findEligibleToken(Claim claim) {
        return jdbc.sql("""
            select d.push_token, d.updated_at from housing.push_device d
            join housing.notification_preference p on p.member_id = d.member_id
            where d.member_id = :memberId and d.installation_id = :installationId
              and case when :key like 'deadline:shared:%' then p.application_schedule or p.document_deadline
                  when :type = 'DOCUMENT_DEADLINE' then p.document_deadline else p.application_schedule end
            """).param("memberId", claim.memberId()).param("installationId", claim.installationId())
            .param("type", claim.notification().type().name())
            .param("key", claim.notification().deduplicationKey())
            .query((rs, _) -> new Device(rs.getString("push_token"), rs.getTimestamp("updated_at").toInstant()))
            .optional();
    }

    @Transactional
    public void finish(Claim claim, String status, int attempts, Instant next, @Nullable String ticket,
        @Nullable Device device, @Nullable String error, Instant now) {
        int updated = jdbc.sql("""
            update housing.push_delivery set status = :status, attempts = :attempts, next_attempt_at = :next,
                ticket_id = :ticket, sent_token = :token, sent_registration_at = :registrationAt, last_error = :error,
                claim_id = null, claim_until = null, updated_at = :now
            where id = :id and claim_id = :claimId
            """).param("status", status).param("attempts", attempts).param("next", Timestamp.from(next))
            .param("ticket", ticket).param("token", device == null ? null : device.token())
            .param("registrationAt", device == null ? null : Timestamp.from(device.registeredAt()))
            .param("error", error).param("now", Timestamp.from(now))
            .param("id", claim.id()).param("claimId", claim.claimId()).update();
        if (updated == 1) {
            saveEvent(claim, status, error, now);
        }
    }

    @Transactional
    public void invalidateDevice(Claim claim, Device device, Instant now) {
        int updated = jdbc.sql("""
            update housing.push_delivery set status = 'FAILED', last_error = 'DeviceNotRegistered', sent_token = null,
                sent_registration_at = null,
                claim_id = null, claim_until = null, updated_at = :now where id = :id and claim_id = :claimId
            """).param("now", Timestamp.from(now)).param("id", claim.id()).param("claimId", claim.claimId()).update();
        if (updated == 1) {
            saveEvent(claim, "FAILED", "DeviceNotRegistered", now);
            jdbc.sql("""
                delete from housing.push_device
                where member_id = :memberId and installation_id = :installationId and push_token = :token
                  and updated_at = :registeredAt
                """).param("memberId", claim.memberId()).param("installationId", claim.installationId())
                .param("token", device.token()).param("registeredAt", Timestamp.from(device.registeredAt())).update();
        }
    }

    private void saveEvent(Claim claim, String result, @Nullable String error, Instant now) {
        jdbc.sql("""
            insert into housing.push_delivery_event (delivery_id, phase, result, error_code, occurred_at)
            values (:id, :phase, :result, :error, :now)
            """).param("id", claim.id()).param("phase", claim.status()).param("result", result)
            .param("error", error).param("now", Timestamp.from(now)).update();
    }

    public record Device(String token, Instant registeredAt) { }

    public record Claim(UUID id, UUID claimId, long memberId, UUID installationId, PushNotification notification,
        String status, int attempts, Instant scheduledAt, Instant claimUntil, @Nullable String ticketId,
        @Nullable String sentToken, @Nullable OffsetDateTime sentRegistrationAt) { }
}
