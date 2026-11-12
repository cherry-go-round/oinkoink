package com.oinkoink.domain.notice.batch.application;

import java.time.Clock;
import java.time.LocalDate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;

import com.oinkoink.domain.notice.batch.infrastructure.client.NoticeBatchClient;
import com.oinkoink.global.util.TimeZones;

/**
 * 정한 시각에 공고 수집 배치를 요청한다. 실제 수집은 ai-worker가 한다.
 *
 * <p>놓친 시각이나 실패한 호출은 다시 부르지 않는다. 다음 날 배치가 최근 목록을 다시 본다.
 */
public class NoticeBatchScheduler {

    private static final Logger log = LoggerFactory.getLogger(NoticeBatchScheduler.class);

    private final NoticeBatchClient client;
    private final Clock clock;

    public NoticeBatchScheduler(NoticeBatchClient client, Clock clock) {
        this.client = client;
        this.clock = clock;
    }

    @Scheduled(cron = "${oinkoink.notice-batch.cron}", zone = TimeZones.KST_ID)
    public void triggerDailyBatch() {
        String slotKey = "DAILY:" + LocalDate.now(clock);
        switch (client.triggerDailyBatch(slotKey)) {
            case ACCEPTED -> log.info("공고 수집 배치 접수, slot_key={}", slotKey);
            case ALREADY_REQUESTED -> log.info("같은 공고 수집 배치가 이미 있음, slot_key={}", slotKey);
            case BUSY -> log.warn("다른 배치가 진행 중이라 이번 차례를 건너뜀, slot_key={}", slotKey);
            case FAILED -> log.error("공고 수집 배치 요청 실패, slot_key={}", slotKey);
        }
    }

}
