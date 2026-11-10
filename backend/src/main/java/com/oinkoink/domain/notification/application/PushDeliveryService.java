package com.oinkoink.domain.notification.application;

import java.time.Clock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.oinkoink.domain.notification.infrastructure.PushDeliveryRepository;

/** 요청 접수는 호출자의 트랜잭션과 분리하며, 실제 전송은 작업 처리기가 담당한다. */
@Service
public class PushDeliveryService {
    private static final Logger log = LoggerFactory.getLogger(PushDeliveryService.class);
    private final PushDeliveryRepository repository;
    private final TransactionTemplate transaction;
    private final Clock clock;

    public PushDeliveryService(PushDeliveryRepository repository, PlatformTransactionManager manager, Clock clock) {
        this.repository = repository;
        this.transaction = new TransactionTemplate(manager);
        this.transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.clock = clock;
    }

    /** 트랜잭션 안에서 호출되면 커밋 후 접수한다. DB 장애 등 접수 실패는 호출자에게 전파하지 않는다. */
    public void enqueue(PushNotification notification) {
        if (TransactionSynchronizationManager.isActualTransactionActive()
            && TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    enqueueCommitted(notification);
                }
            });
        } else {
            enqueueCommitted(notification);
        }
    }

    private void enqueueCommitted(PushNotification notification) {
        try {
            transaction.executeWithoutResult(status -> repository.enqueue(notification, clock.instant()));
        } catch (RuntimeException exception) {
            // DB 자체가 불가할 때 이력을 저장할 수 없으므로 민감 정보 없이 오류만 기록한다.
            log.error("Push delivery enqueue failed: {}", exception.getClass().getSimpleName());
        }
    }
}
