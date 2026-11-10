package com.oinkoink.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

import com.oinkoink.domain.notification.infrastructure.DeadlineSnapshotRepository;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest(properties = "management.server.port=0")
@Import(TestcontainersConfiguration.class)
class DeadlineSnapshotIntegrationTest {
    @Autowired private DeadlineSnapshotRepository snapshots;
    @Autowired private TransactionTemplate transaction;
    @Autowired private JdbcClient jdbc;

    @Test
    void concurrentCaptureHasOneOwnerAndFailedCaptureRollsBack() throws Exception {
        LocalDate date = LocalDate.of(2098, 1, 1);
        LocalDate failed = date.plusDays(1);
        jdbc.sql("delete from housing.deadline_notification_run where run_date in (:date, :failed)")
            .param("date", date).param("failed", failed).update();
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> {
                start.await();
                return transaction.execute(status -> snapshots.start(date));
            });
            var second = executor.submit(() -> {
                start.await();
                return transaction.execute(status -> snapshots.start(date));
            });
            start.countDown();
            assertThat(List.of(first.get(), second.get())).containsExactlyInAnyOrder(true, false);
        }
        assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
            snapshots.start(failed);
            throw new IllegalStateException("abort");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(snapshots.start(failed)).isTrue();
        jdbc.sql("delete from housing.deadline_notification_run where run_date in (:date, :failed)")
            .param("date", date).param("failed", failed).update();
    }
}
