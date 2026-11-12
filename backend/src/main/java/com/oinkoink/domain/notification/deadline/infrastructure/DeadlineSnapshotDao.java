package com.oinkoink.domain.notification.deadline.infrastructure;

import java.time.LocalDate;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.notification.delivery.application.PushNotification;

@Repository
public class DeadlineSnapshotDao {
    private final JdbcClient jdbc;

    public DeadlineSnapshotDao(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public boolean start(LocalDate date) {
        return jdbc.sql("insert into housing.deadline_notification_run (run_date) values (:date) "
            + "on conflict do nothing").param("date", date).update() == 1;
    }

    public void save(LocalDate date, PushNotification notification) {
        jdbc.sql("""
            insert into housing.deadline_notification_target
                (run_date, member_id, application_id, notification_type, deduplication_key)
            values (:date, :member, :application, :type, :key) on conflict do nothing
            """).param("date", date).param("member", notification.memberId())
            .param("application", Long.parseLong(notification.applicationId()))
            .param("type", notification.type().name()).param("key", notification.deduplicationKey()).update();
    }

    public List<PushNotification> find(LocalDate date) {
        return jdbc.sql("""
            select member_id, application_id, notification_type, deduplication_key
            from housing.deadline_notification_target where run_date = :date
            order by member_id, application_id, deduplication_key
            """).param("date", date).query((rs, row) -> new PushNotification(rs.getLong("member_id"),
                rs.getString("deduplication_key"), PushNotification.Type.valueOf(rs.getString("notification_type")),
                title(rs.getString("deduplication_key"), rs.getString("notification_type")),
                "신청 기록에서 일정을 확인해 주세요.",
                Long.toString(rs.getLong("application_id")), null)).list();
    }

    private static String title(String key, String type) {
        if (key.startsWith("deadline:shared:")) {
            return "신청 일정과 서류 기한 알림";
        }
        return "DOCUMENT_DEADLINE".equals(type) ? "서류 제출 기한 알림" : "신청 일정 시작 알림";
    }
}
