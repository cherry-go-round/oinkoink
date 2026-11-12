package com.oinkoink.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

import com.oinkoink.domain.member.session.application.AuthService;
import com.oinkoink.domain.notification.delivery.application.PushDeliveryService;
import com.oinkoink.domain.notification.delivery.application.PushDeliveryWorker;
import com.oinkoink.domain.notification.delivery.application.PushGateway;
import com.oinkoink.domain.notification.delivery.application.PushNotification;
import com.oinkoink.domain.notification.delivery.infrastructure.PushDeliveryDao;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest(properties = "management.server.port=0")
@Import(TestcontainersConfiguration.class)
class PushDeliveryIntegrationTest {
    @Autowired private AuthService auth;
    @Autowired private JwtProvider jwt;
    @Autowired private JdbcClient jdbc;
    @Autowired private PushDeliveryService service;
    @Autowired private PushDeliveryWorker worker;
    @Autowired private PushDeliveryDao repository;
    @Autowired private Clock clock;
    @Autowired private TransactionTemplate transaction;
    @MockitoBean private PushGateway gateway;

    @BeforeEach
    void clearDeliveries() {
        jdbc.sql("delete from housing.push_delivery").update();
    }

    @Test
    void sharedKeyProducesOneDeviceDeliveryForEitherEnabledSetting() {
        long member = member();
        UUID installation = device(member, "shared");
        jdbc.sql("insert into housing.notification_preference values (:member, false, true, false)")
            .param("member", member).update();
        String key = "deadline:shared:test";
        service.enqueue(new PushNotification(member, key, PushNotification.Type.APPLICATION_DEADLINE,
            "title", "body", "123", null));
        service.enqueue(new PushNotification(member, key, PushNotification.Type.DOCUMENT_DEADLINE,
            "title", "body", "123", null));
        assertThat(count(member)).isEqualTo(1);
        var claim = repository.claim(clock.instant()).orElseThrow();
        assertThat(claim.installationId()).isEqualTo(installation);
        assertThat(claim.notification().type()).isEqualTo(PushNotification.Type.DOCUMENT_DEADLINE);
        jdbc.sql("update housing.notification_preference set application_schedule = true, document_deadline = false "
            + "where member_id = :member").param("member", member).update();
        assertThat(repository.findEligibleToken(claim)).isPresent();
    }

    @Test
    void deletedApplicationCancelsQueuedDeadlineBeforeGatewayCall() {
        long member = member();
        preferences(member, true);
        device(member, "deadline");
        service.enqueue(new PushNotification(member, "deadline:v1:999999:APPLICATION_DEADLINE:APPLY:2026-11-13:none:D3",
            PushNotification.Type.APPLICATION_DEADLINE, "title", "body", "999999", null));

        worker.processDueDeliveries();

        assertThat(statusCount(member, "CANCELLED")).isEqualTo(1);
        verify(gateway, times(0)).send(anyString(), any());
    }

    @Test
    void settingsDeduplicationAndReceiptsAreTrackedPerDevice() {
        long member = member();
        device(member, "first");
        device(member, "second");
        PushNotification notification = notification(member);
        service.enqueue(notification);
        assertThat(count(member)).isZero();
        preferences(member, true);
        service.enqueue(notification);
        service.enqueue(notification);
        assertThat(count(member)).isEqualTo(2);
        when(gateway.send(anyString(), any()))
            .thenReturn(new PushGateway.Result(PushGateway.Status.ACCEPTED, "ticket"));
        worker.processDueDeliveries();
        verify(gateway, times(2)).send(anyString(), any());
        assertThat(statusCount(member, "RECEIPT")).isEqualTo(2);
        jdbc.sql("update housing.push_delivery set next_attempt_at = clock_timestamp() - interval '1 second' "
            + "where member_id = :member").param("member", member).update();
        when(gateway.receipt("ticket")).thenReturn(new PushGateway.Result(PushGateway.Status.DELIVERED, "OK"));
        worker.processDueDeliveries();
        assertThat(statusCount(member, "DELIVERED")).isEqualTo(2);
        assertThat(jdbc.sql("select count(*) from housing.push_delivery_event e join housing.push_delivery d "
            + "on d.id = e.delivery_id where d.member_id = :member").param("member", member)
            .query(Integer.class).single()).isEqualTo(4);
        jdbc.sql("delete from housing.member where member_id = :member").param("member", member).update();
        assertThat(count(member)).isZero();
    }

    @Test
    void concurrentRequestsAndClaimsCannotDuplicateWork() throws Exception {
        long member = member();
        preferences(member, true);
        device(member, "concurrent");
        PushNotification notification = notification(member);
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var firstRequest = executor.submit(() -> {
                start.await();
                service.enqueue(notification);
                return null;
            });
            var secondRequest = executor.submit(() -> {
                start.await();
                service.enqueue(notification);
                return null;
            });
            start.countDown();
            firstRequest.get();
            secondRequest.get();
        }
        assertThat(count(member)).isEqualTo(1);
        var first = repository.claim(clock.instant());
        assertThat(first).isPresent();
        assertThat(repository.claim(clock.instant())).isEmpty();
        jdbc.sql("update housing.push_delivery set claim_until = clock_timestamp() - interval '1 second' "
            + "where member_id = :member").param("member", member).update();
        var recovered = repository.claim(clock.instant()).orElseThrow();
        repository.finish(first.orElseThrow(), "DELIVERED", 1, clock.instant(), null, null, null, clock.instant());
        assertThat(statusCount(member, "SENDING")).isEqualTo(1);
        repository.finish(recovered, "FAILED", recovered.attempts(), clock.instant(), null, null, "TEST",
            clock.instant());
    }

    @Test
    void invalidOldTokenDoesNotDeleteReplacementAndRetryDoesNotEscape() {
        long member = member();
        preferences(member, true);
        UUID installation = device(member, "old");
        service.enqueue(notification(member));
        when(gateway.send(anyString(), any())).thenAnswer(call -> {
            jdbc.sql("update housing.push_device set push_token = :token where installation_id = :id")
                .param("token", "ExponentPushToken[new-" + UUID.randomUUID() + "]")
                .param("id", installation).update();
            return new PushGateway.Result(PushGateway.Status.INVALID_DEVICE, "DeviceNotRegistered");
        });
        worker.processDueDeliveries();
        assertThat(statusCount(member, "FAILED")).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from housing.push_device where installation_id = :id")
            .param("id", installation).query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    void retryableFailureIsRecordedAndReceiptFailureDoesNotResend() {
        long member = member();
        preferences(member, true);
        device(member, "retry");
        service.enqueue(notification(member));
        when(gateway.send(anyString(), any()))
            .thenReturn(new PushGateway.Result(PushGateway.Status.RETRY, "NETWORK_OR_RESPONSE_ERROR"))
            .thenReturn(new PushGateway.Result(PushGateway.Status.ACCEPTED, "retry-ticket"));
        worker.processDueDeliveries();
        assertThat(statusCount(member, "PENDING")).isEqualTo(1);
        makeDue(member);
        worker.processDueDeliveries();
        assertThat(statusCount(member, "RECEIPT")).isEqualTo(1);
        makeDue(member);
        when(gateway.receipt("retry-ticket"))
            .thenReturn(new PushGateway.Result(PushGateway.Status.RETRY, "NETWORK_OR_RESPONSE_ERROR"));
        worker.processDueDeliveries();
        assertThat(statusCount(member, "RECEIPT")).isEqualTo(1);
        verify(gateway, times(2)).send(anyString(), any());
    }

    @Test
    void lateInvalidReceiptDoesNotDeleteReregisteredSameToken() {
        long member = member();
        preferences(member, true);
        UUID installation = device(member, "reregistered");
        service.enqueue(notification(member));
        when(gateway.send(anyString(), any()))
            .thenReturn(new PushGateway.Result(PushGateway.Status.ACCEPTED, "old-ticket"));
        worker.processDueDeliveries();
        jdbc.sql("update housing.push_device set updated_at = updated_at + interval '1 second' "
            + "where installation_id = :id").param("id", installation).update();
        makeDue(member);
        when(gateway.receipt("old-ticket"))
            .thenReturn(new PushGateway.Result(PushGateway.Status.INVALID_DEVICE, "DeviceNotRegistered"));
        worker.processDueDeliveries();
        assertThat(statusCount(member, "FAILED")).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from housing.push_device where installation_id = :id")
            .param("id", installation).query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    void callerRollbackDoesNotQueueNotification() {
        long member = member();
        preferences(member, true);
        device(member, "rollback");
        PushNotification notification = notification(member);
        transaction.executeWithoutResult(status -> {
            service.enqueue(notification);
            status.setRollbackOnly();
        });
        assertThat(count(member)).isZero();
        transaction.executeWithoutResult(status -> service.enqueue(notification));
        assertThat(count(member)).isEqualTo(1);
    }

    @Test
    void disabledSettingCancelsPendingAndInvalidTokenIsRemoved() {
        long member = member();
        preferences(member, true);
        UUID installation = device(member, "invalid");
        service.enqueue(notification(member));
        jdbc.sql("update housing.notification_preference set application_schedule = false where member_id = :id")
            .param("id", member).update();
        worker.processDueDeliveries();
        assertThat(statusCount(member, "CANCELLED")).isEqualTo(1);
        jdbc.sql("update housing.notification_preference set application_schedule = true where member_id = :id")
            .param("id", member).update();
        service.enqueue(notification(member));
        when(gateway.send(anyString(), any()))
            .thenReturn(new PushGateway.Result(PushGateway.Status.INVALID_DEVICE, "DeviceNotRegistered"));
        worker.processDueDeliveries();
        assertThat(statusCount(member, "FAILED")).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from housing.push_device where installation_id = :id")
            .param("id", installation).query(Integer.class).single()).isZero();
    }

    private long member() {
        var tokens = auth.signup(jwt.issueSignupToken("push-test-" + UUID.randomUUID()),
            List.of("service", "privacy", "sensitive"), null);
        return jwt.parseMemberId(tokens.accessToken());
    }

    private void preferences(long member, boolean enabled) {
        jdbc.sql("insert into housing.notification_preference values (:member, :enabled, false, false)")
            .param("member", member).param("enabled", enabled).update();
    }

    private UUID device(long member, String name) {
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into housing.push_device (installation_id, member_id, session_id, push_token, platform) "
            + "values (:id, :member, :session, :token, 'ANDROID')")
            .param("id", id).param("member", member).param("session", UUID.randomUUID())
            .param("token", "ExponentPushToken[" + name + UUID.randomUUID() + "]").update();
        return id;
    }

    private PushNotification notification(long member) {
        return new PushNotification(member, "key-" + UUID.randomUUID(), PushNotification.Type.APPLICATION_DEADLINE,
            "title", "body", "123", null);
    }

    private int count(long member) {
        return jdbc.sql("select count(*) from housing.push_delivery where member_id = :member")
            .param("member", member).query(Integer.class).single();
    }

    private int statusCount(long member, String status) {
        return jdbc.sql("select count(*) from housing.push_delivery where member_id = :member and status = :status")
            .param("member", member).param("status", status).query(Integer.class).single();
    }

    private void makeDue(long member) {
        jdbc.sql("update housing.push_delivery set next_attempt_at = clock_timestamp() - interval '1 second' "
            + "where member_id = :member").param("member", member).update();
    }
}
