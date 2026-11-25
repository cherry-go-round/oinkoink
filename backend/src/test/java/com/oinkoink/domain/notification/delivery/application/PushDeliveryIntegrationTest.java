package com.oinkoink.domain.notification.delivery.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.sql.Timestamp;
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
import com.oinkoink.domain.notification.delivery.application.PushGateway.Message;
import com.oinkoink.domain.notification.delivery.application.PushGateway.Result;
import com.oinkoink.domain.notification.delivery.application.PushGateway.Status;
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
        // 테스트마다 임시 DB의 발송 작업을 비워 서로 영향을 주지 않게 한다.
        //noinspection SqlWithoutWhere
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
        var claim = repository.claim(clock.instant(), true).orElseThrow();
        assertThat(claim.installationId()).isEqualTo(installation);
        assertThat(claim.notification().type()).isEqualTo(PushNotification.Type.DOCUMENT_DEADLINE);
        jdbc.sql("update housing.notification_preference set application_schedule = true, document_deadline = false "
            + "where member_id = :member").param("member", member).update();
        assertThat(repository.findEligibleToken(claim)).isPresent();
    }

    @Test
    void deletedApplicationCancelsQueuedDeadlineBeforeGatewayCall() {
        long member = member();
        enableApplicationSchedule(member);
        device(member, "deadline");
        service.enqueue(new PushNotification(member, "deadline:v1:999999:APPLICATION_DEADLINE:APPLY:2026-11-13:none:D3",
            PushNotification.Type.APPLICATION_DEADLINE, "title", "body", "999999", null));

        worker.processDueDeliveries();

        assertThat(statusCount(member, "CANCELLED")).isEqualTo(1);
        verify(gateway, times(0)).sendBatch(anyList());
    }

    @Test
    void settingsDeduplicationAndReceiptsAreTrackedPerDevice() {
        long member = member();
        device(member, "first");
        device(member, "second");
        PushNotification notification = notification(member);
        service.enqueue(notification);
        assertThat(count(member)).isZero();
        enableApplicationSchedule(member);
        service.enqueue(notification);
        service.enqueue(notification);
        assertThat(count(member)).isEqualTo(2);
        Result accepted = new Result(Status.ACCEPTED, "ticket");
        when(gateway.sendBatch(anyList())).thenReturn(List.of(accepted, accepted));
        worker.processDueDeliveries();
        verify(gateway).sendBatch(argThat(messages -> messages.size() == 2));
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
        enableApplicationSchedule(member);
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
        var first = repository.claim(clock.instant(), true);
        assertThat(first).isPresent();
        assertThat(repository.claim(clock.instant(), true)).isEmpty();
        jdbc.sql("update housing.push_delivery set claim_until = clock_timestamp() - interval '1 second' "
            + "where member_id = :member").param("member", member).update();
        var recovered = repository.claim(clock.instant(), true).orElseThrow();
        repository.finish(first.orElseThrow(), "DELIVERED", 1, clock.instant(), null, null, null, clock.instant());
        assertThat(statusCount(member, "SENDING")).isEqualTo(1);
        repository.finish(recovered, "FAILED", recovered.attempts(), clock.instant(), null, null, "TEST",
            clock.instant());
    }

    @Test
    void invalidOldTokenDoesNotDeleteReplacementAndRetryDoesNotEscape() {
        long member = member();
        enableApplicationSchedule(member);
        UUID installation = device(member, "old");
        service.enqueue(notification(member));
        when(gateway.sendBatch(anyList())).thenAnswer(_ -> {
            jdbc.sql("update housing.push_device set push_token = :token where installation_id = :id")
                .param("token", "ExponentPushToken[new-" + UUID.randomUUID() + "]")
                .param("id", installation).update();
            return List.of(new Result(Status.INVALID_DEVICE, "DeviceNotRegistered"));
        });
        worker.processDueDeliveries();
        assertThat(statusCount(member, "FAILED")).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from housing.push_device where installation_id = :id")
            .param("id", installation).query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    void retryableFailureIsRecordedAndReceiptFailureDoesNotResend() {
        long member = member();
        enableApplicationSchedule(member);
        device(member, "retry");
        service.enqueue(notification(member));
        when(gateway.sendBatch(anyList())).thenReturn(List.of(new Result(Status.RETRY, "NETWORK_OR_RESPONSE_ERROR")))
            .thenReturn(List.of(new Result(Status.ACCEPTED, "retry-ticket")));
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
        verify(gateway, times(2)).sendBatch(anyList());
    }

    @Test
    void lateInvalidReceiptDoesNotDeleteReregisteredSameToken() {
        long member = member();
        enableApplicationSchedule(member);
        UUID installation = device(member, "reregistered");
        service.enqueue(notification(member));
        when(gateway.sendBatch(anyList())).thenReturn(List.of(new Result(Status.ACCEPTED, "old-ticket")));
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
        enableApplicationSchedule(member);
        device(member, "rollback");
        PushNotification notification = notification(member);
        transaction.executeWithoutResult(status -> {
            service.enqueue(notification);
            status.setRollbackOnly();
        });
        assertThat(count(member)).isZero();
        transaction.executeWithoutResult(_ -> service.enqueue(notification));
        assertThat(count(member)).isEqualTo(1);
    }

    @Test
    void disabledSettingCancelsPendingAndInvalidTokenIsRemoved() {
        long member = member();
        enableApplicationSchedule(member);
        UUID installation = device(member, "invalid");
        service.enqueue(notification(member));
        jdbc.sql("update housing.notification_preference set application_schedule = false where member_id = :id")
            .param("id", member).update();
        worker.processDueDeliveries();
        assertThat(statusCount(member, "CANCELLED")).isEqualTo(1);
        jdbc.sql("update housing.notification_preference set application_schedule = true where member_id = :id")
            .param("id", member).update();
        service.enqueue(notification(member));
        when(gateway.sendBatch(anyList()))
            .thenReturn(List.of(new Result(Status.INVALID_DEVICE, "DeviceNotRegistered")));
        worker.processDueDeliveries();
        assertThat(statusCount(member, "FAILED")).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from housing.push_device where installation_id = :id")
            .param("id", installation).query(Integer.class).single()).isZero();
    }

    @Test
    void limitsOnePollToOneHundredMessages() {
        long member = member();
        enableApplicationSchedule(member);
        device(member, "bulk");
        for (int i = 0; i < 101; i++) {
            service.enqueue(notification(member));
        }
        when(gateway.sendBatch(anyList())).thenAnswer(invocation -> {
            List<Message> messages = invocation.getArgument(0);
            return messages.stream().map(message -> new Result(Status.ACCEPTED, message.notification()
                .deduplicationKey())).toList();
        });

        worker.processDueDeliveries();

        verify(gateway).sendBatch(argThat(messages -> messages.size() == 100));
        assertThat(statusCount(member, "RECEIPT")).isEqualTo(100);
        assertThat(statusCount(member, "PENDING")).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from housing.push_delivery where ticket_id = deduplication_key")
            .query(Integer.class).single()).isEqualTo(100);
    }

    @Test
    void recordsMixedTicketsAndResendsOnlyTheRetryableMessage() {
        long member = member();
        enableApplicationSchedule(member);
        UUID accepted = device(member, "accepted");
        UUID invalid = device(member, "invalid");
        UUID retry = device(member, "retry");
        service.enqueue(notification(member));
        when(gateway.sendBatch(anyList())).thenAnswer(invocation -> {
            List<Message> messages = invocation.getArgument(0);
            return messages.stream().map(PushDeliveryIntegrationTest::mixedTicket).toList();
        }).thenReturn(List.of(new Result(Status.ACCEPTED, "retry-ticket")));

        worker.processDueDeliveries();

        assertThat(findDelivery(accepted)).isEqualTo(new DeliveryState("RECEIPT", "accepted-ticket"));
        assertThat(findDelivery(invalid)).isEqualTo(new DeliveryState("FAILED", null));
        assertThat(findDelivery(retry)).isEqualTo(new DeliveryState("PENDING", null));
        assertThat(jdbc.sql("select count(*) from housing.push_device where installation_id = :id")
            .param("id", invalid).query(Integer.class).single()).isZero();
        jdbc.sql("update housing.push_delivery set next_attempt_at = :due where installation_id = :id")
            .param("due", Timestamp.from(clock.instant().minusSeconds(1))).param("id", retry).update();

        worker.processDueDeliveries();

        verify(gateway).sendBatch(argThat(messages -> messages.size() == 3));
        verify(gateway).sendBatch(argThat(messages -> messages.size() == 1
            && messages.getFirst().token().startsWith("ExponentPushToken[retry")));
        assertThat(findDelivery(accepted)).isEqualTo(new DeliveryState("RECEIPT", "accepted-ticket"));
        assertThat(findDelivery(retry)).isEqualTo(new DeliveryState("RECEIPT", "retry-ticket"));
    }

    @Test
    void sendsNewMessagesAfterReceiptBudgetIsExhausted() {
        long member = member();
        enableApplicationSchedule(member);
        device(member, "receipt-budget");
        for (int i = 0; i < 21; i++) {
            service.enqueue(notification(member));
        }
        jdbc.sql("""
            update housing.push_delivery set status = 'RECEIPT', ticket_id = 'old-ticket', sent_token = 'old-token',
                sent_registration_at = updated_at, next_attempt_at = clock_timestamp() - interval '1 minute'
            where member_id = :member
            """).param("member", member).update();
        service.enqueue(notification(member));
        when(gateway.receipt("old-ticket")).thenReturn(new Result(Status.DELIVERED, "OK"));
        when(gateway.sendBatch(anyList())).thenReturn(List.of(new Result(Status.ACCEPTED, "new-ticket")));

        worker.processDueDeliveries();

        verify(gateway, times(20)).receipt("old-ticket");
        verify(gateway).sendBatch(anyList());
        assertThat(statusCount(member, "DELIVERED")).isEqualTo(20);
        assertThat(statusCount(member, "RECEIPT")).isEqualTo(2);
    }

    @Test
    void expiresOldMessagesBeforeSendingTheBatch() {
        long member = member();
        enableApplicationSchedule(member);
        UUID installation = device(member, "old-message");
        service.enqueue(notification(member));
        jdbc.sql("update housing.push_delivery set scheduled_at = clock_timestamp() - interval '25 hours' "
            + "where member_id = :member").param("member", member).update();

        worker.processDueDeliveries();

        verify(gateway, times(0)).sendBatch(anyList());
        assertThat(findDelivery(installation)).isEqualTo(new DeliveryState("FAILED", null));
        assertThat(jdbc.sql("select last_error from housing.push_delivery where installation_id = :id")
            .param("id", installation).query(String.class).single()).isEqualTo("RETRY_EXPIRED");
    }

    private static Result mixedTicket(Message message) {
        if (message.token().startsWith("ExponentPushToken[invalid")) {
            return new Result(Status.INVALID_DEVICE, "DeviceNotRegistered");
        }
        if (message.token().startsWith("ExponentPushToken[retry")) {
            return new Result(Status.RETRY, "MessageRateExceeded");
        }
        return new Result(Status.ACCEPTED, "accepted-ticket");
    }

    private DeliveryState findDelivery(UUID installation) {
        return jdbc.sql("select status, ticket_id from housing.push_delivery where installation_id = :id")
            .param("id", installation)
            .query((rs, _) -> new DeliveryState(rs.getString("status"), rs.getString("ticket_id"))).single();
    }

    private record DeliveryState(String status, String ticketId) { }

    private long member() {
        var tokens = auth.signup(jwt.issueSignupToken("push-test-" + UUID.randomUUID()),
            List.of("service", "privacy", "sensitive"), null);
        return jwt.parseMemberId(tokens.accessToken());
    }

    private void enableApplicationSchedule(long member) {
        jdbc.sql("insert into housing.notification_preference values (:member, true, false, false)")
            .param("member", member).update();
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
