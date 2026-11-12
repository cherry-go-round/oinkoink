package com.oinkoink.domain.notice.batch.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.lang.reflect.Method;
import java.time.Clock;
import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.scheduling.annotation.Scheduled;

import com.oinkoink.domain.notice.batch.infrastructure.client.NoticeBatchClient;
import com.oinkoink.domain.notice.batch.infrastructure.client.NoticeBatchClient.TriggerResult;
import com.oinkoink.global.util.TimeZones;
import com.oinkoink.support.TestClocks;

/**
 * slot_key의 서울 날짜와 실행 시각 설정을 본다.
 */
class NoticeBatchSchedulerTest {

    private final NoticeBatchClient client = mock(NoticeBatchClient.class);

    @Test
    void slotKeyUsesSeoulDate() {
        // UTC로는 11/3 20:00, 서울로는 11/4 05:00
        Clock clock = TestClocks.fixedAt(Instant.parse("2026-11-03T20:00:00Z"));
        when(client.triggerDailyBatch("DAILY:2026-11-04")).thenReturn(TriggerResult.ACCEPTED);

        new NoticeBatchScheduler(client, clock).triggerDailyBatch();

        verify(client).triggerDailyBatch("DAILY:2026-11-04");
    }

    @ParameterizedTest
    @EnumSource(TriggerResult.class)
    void handlesEveryResultWithoutException(TriggerResult result) {
        Clock clock = TestClocks.fixedAt(Instant.parse("2026-11-03T20:00:00Z"));
        when(client.triggerDailyBatch("DAILY:2026-11-04")).thenReturn(result);

        new NoticeBatchScheduler(client, clock).triggerDailyBatch();

        verify(client).triggerDailyBatch("DAILY:2026-11-04");
    }

    @Test
    void runsOnSeoulTimeFromConfiguredCron() throws NoSuchMethodException {
        Method method = NoticeBatchScheduler.class.getMethod("triggerDailyBatch");

        Scheduled scheduled = method.getAnnotation(Scheduled.class);

        assertThat(scheduled.cron()).isEqualTo("${oinkoink.notice-batch.cron}");
        assertThat(scheduled.zone()).isEqualTo(TimeZones.KST_ID);
    }

}
