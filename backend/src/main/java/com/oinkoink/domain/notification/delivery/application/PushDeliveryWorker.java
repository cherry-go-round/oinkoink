package com.oinkoink.domain.notification.delivery.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.oinkoink.domain.notification.deadline.application.DeadlineCandidateService;
import com.oinkoink.domain.notification.delivery.infrastructure.PushDeliveryDao;
import com.oinkoink.domain.notification.delivery.infrastructure.PushDeliveryDao.Claim;
import com.oinkoink.domain.notification.delivery.infrastructure.PushDeliveryDao.Device;

@Component
public class PushDeliveryWorker {
    private static final Logger log = LoggerFactory.getLogger(PushDeliveryWorker.class);
    private static final long[] RETRY_SECONDS = {60, 300, 900};
    private static final int MAX_RECEIPTS_PER_POLL = 20;
    private static final Duration MAX_SEND_AGE = Duration.ofHours(24);
    private static final long BATCH_COLLECTION_NANOS = Duration.ofSeconds(2).toNanos();
    private final PushDeliveryDao repository;
    private final PushGateway gateway;
    private final DeadlineCandidateService deadlineCandidates;
    private final Clock clock;
    private final boolean enabled;

    public PushDeliveryWorker(PushDeliveryDao repository, PushGateway gateway,
        DeadlineCandidateService deadlineCandidates, Clock clock,
        @Value("${oinkoink.push.enabled:true}") boolean enabled) {
        this.repository = repository;
        this.gateway = gateway;
        this.deadlineCandidates = deadlineCandidates;
        this.clock = clock;
        this.enabled = enabled;
    }

    @Scheduled(fixedDelayString = "${oinkoink.push.poll-delay:PT10S}")
    public void pollDeliveries() {
        if (enabled) {
            processDueDeliveries();
        }
    }

    public void processDueDeliveries() {
        List<ReadyDelivery> batch = new ArrayList<>(PushGateway.MAX_BATCH_SIZE);
        long batchStartedAt = 0;
        int receiptCount = 0;
        try {
            for (int i = 0; i < PushGateway.MAX_BATCH_SIZE; i++) {
                if (!batch.isEmpty() && System.nanoTime() - batchStartedAt >= BATCH_COLLECTION_NANOS) {
                    sendBatch(batch);
                }
                Optional<Claim> claim = repository.claim(clock.instant(), receiptCount < MAX_RECEIPTS_PER_POLL);
                if (claim.isEmpty()) {
                    break;
                }
                Claim delivery = claim.orElseThrow();
                if ("CHECKING".equals(delivery.status())) {
                    sendBatch(batch);
                    checkReceipt(delivery, clock.instant());
                    receiptCount++;
                    continue;
                }
                if (batch.isEmpty()) {
                    batchStartedAt = System.nanoTime();
                }
                prepareDelivery(delivery).ifPresent(batch::add);
            }
            sendBatch(batch);
        } catch (RuntimeException exception) {
            log.error("Push delivery worker failed: {}", exception.getClass().getSimpleName());
        }
    }

    private Optional<ReadyDelivery> prepareDelivery(Claim claim) {
        Instant now = clock.instant();
        if (claim.attempts() > 4 || now.isAfter(claim.scheduledAt().plus(MAX_SEND_AGE))) {
            finish(claim, "FAILED", now, null, null, "RETRY_EXPIRED");
            return Optional.empty();
        }
        if (!deadlineCandidates.isEligible(claim.notification())) {
            finish(claim, "CANCELLED", now, null, null, "DEADLINE_CHANGED");
            return Optional.empty();
        }
        Optional<Device> token = repository.findEligibleToken(claim);
        if (token.isEmpty()) {
            finish(claim, "CANCELLED", now, null, null, "NO_ELIGIBLE_DEVICE");
        }
        return token.map(device -> new ReadyDelivery(claim, device));
    }

    private void sendBatch(List<ReadyDelivery> batch) {
        if (batch.isEmpty()) {
            return;
        }
        Instant now = clock.instant();
        Instant requestDeadline = now.plus(PushGateway.REQUEST_TIMEOUT);
        // 선점 만료가 임박한 작업은 만료 후의 선점 복구에 맡긴다.
        batch.removeIf(delivery -> !delivery.claim().claimUntil().isAfter(requestDeadline));
        batch.removeIf(delivery -> expirePreparedDelivery(delivery.claim(), now));
        if (batch.isEmpty()) {
            return;
        }
        List<PushGateway.Result> results = gateway.sendBatch(batch.stream().map(ReadyDelivery::message).toList());
        for (int i = 0; i < batch.size(); i++) {
            ReadyDelivery delivery = batch.get(i);
            try {
                finishSend(delivery, results.get(i), now);
            } catch (RuntimeException exception) {
                log.error("Push delivery {} result write failed: {}", delivery.claim().id(),
                    exception.getClass().getSimpleName());
            }
        }
        batch.clear();
    }

    private boolean expirePreparedDelivery(Claim claim, Instant now) {
        if (!now.isAfter(claim.scheduledAt().plus(MAX_SEND_AGE))) {
            return false;
        }
        finish(claim, "FAILED", now, null, null, "RETRY_EXPIRED");
        return true;
    }

    private void finishSend(ReadyDelivery delivery, PushGateway.Result result, Instant now) {
        Claim claim = delivery.claim();
        Device currentToken = delivery.device();
        switch (result.status()) {
            case ACCEPTED -> finish(claim, "RECEIPT", now.plusSeconds(900), result.detail(), currentToken, null);
            case INVALID_DEVICE -> invalidateDevice(claim, currentToken, now);
            case RETRY -> retrySend(claim, now, result.detail());
            default -> finish(claim, "FAILED", now, null, null, result.detail());
        }
    }

    private void retrySend(Claim claim, Instant now, String error) {
        log.warn("Push send failed for delivery {}: {}", claim.id(), error);
        if (claim.attempts() > RETRY_SECONDS.length) {
            finish(claim, "FAILED", now, null, null, error);
        } else {
            Instant next = now.plusSeconds(RETRY_SECONDS[claim.attempts() - 1]);
            finish(claim, "PENDING", next, null, null, error);
        }
    }

    private void checkReceipt(Claim claim, Instant now) {
        String ticket = claim.ticketId();
        String token = claim.sentToken();
        var registeredAt = claim.sentRegistrationAt();
        if (ticket == null || token == null || registeredAt == null) {
            finish(claim, "FAILED", now, null, null, "MISSING_TICKET");
            return;
        }
        Device device = new Device(token, registeredAt.toInstant());
        PushGateway.Result result = gateway.receipt(ticket);
        switch (result.status()) {
            case DELIVERED -> finish(claim, "DELIVERED", now, ticket, null, null);
            case INVALID_DEVICE -> invalidateDevice(claim, device, now);
            case RETRY, PENDING -> {
                if ("MessageRateExceeded".equals(result.detail())) {
                    retrySend(claim, now, result.detail());
                    return;
                }
                if (now.isAfter(claim.scheduledAt().plus(Duration.ofHours(24)))) {
                    finish(claim, "FAILED", now, ticket, null, "RECEIPT_EXPIRED");
                } else {
                    finish(claim, "RECEIPT", now.plusSeconds(300), ticket, device, result.detail());
                }
            }
            default -> finish(claim, "FAILED", now, ticket, null, result.detail());
        }
    }

    private void invalidateDevice(Claim claim, Device device, Instant now) {
        log.warn("Push delivery {} failed: DeviceNotRegistered", claim.id());
        repository.invalidateDevice(claim, device, now);
    }

    private void finish(Claim claim, String status, Instant next, @Nullable String ticket, @Nullable Device device,
        @Nullable String error) {
        if ("FAILED".equals(status)) {
            log.warn("Push delivery {} failed: {}", claim.id(), error);
        }
        repository.finish(claim, status, claim.attempts(), next, ticket, device, error, clock.instant());
    }

    private record ReadyDelivery(Claim claim, Device device) {
        PushGateway.Message message() {
            return new PushGateway.Message(device.token(), claim.notification());
        }
    }
}
