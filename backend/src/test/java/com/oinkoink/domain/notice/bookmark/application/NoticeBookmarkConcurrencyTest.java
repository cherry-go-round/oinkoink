package com.oinkoink.domain.notice.bookmark.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class NoticeBookmarkConcurrencyTest {
    @Autowired private NoticeBookmarkService service;
    @Autowired private JdbcClient jdbc;

    @Test
    void concurrentSavesLeaveOneBookmark() throws Exception {
        String key = "bookmark-" + UUID.randomUUID();
        long memberId = jdbc.sql("""
            insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
            values (:key, 'v1', clock_timestamp()) returning member_id
            """).param("key", key).query(Long.class).single();
        jdbc.sql("""
            insert into housing.notice (agency, original_source_notice_id, title, source_url, service_notice_id)
            values ('LH', :key, '북마크 동시성', 'https://example.test', :key)
            """).param("key", key).update();
        try (var executor = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            var first = executor.submit(() -> {
                start.await();
                service.saveBookmark(memberId, key);
                return null;
            });
            var second = executor.submit(() -> {
                start.await();
                service.saveBookmark(memberId, key);
                return null;
            });
            start.countDown();
            first.get(20, TimeUnit.SECONDS);
            second.get(20, TimeUnit.SECONDS);
            assertThat(jdbc.sql("select count(*) from housing.notice_bookmark where member_id = :member")
                .param("member", memberId).query(Long.class).single()).isEqualTo(1);
        } finally {
            jdbc.sql("delete from housing.notice_bookmark where member_id = :member").param("member", memberId)
                .update();
            jdbc.sql("delete from housing.notice where service_notice_id = :key").param("key", key).update();
            jdbc.sql("delete from housing.member where member_id = :member").param("member", memberId).update();
        }
    }
}
