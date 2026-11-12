package com.oinkoink.domain.notification.settings.infrastructure;

import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.notification.settings.application.dto.response.NotificationPreferencesResponse;

@Repository
public class NotificationPreferencesDao {
    private final JdbcClient jdbc;

    public NotificationPreferencesDao(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<NotificationPreferencesResponse> findByMemberId(long memberId) {
        return jdbc.sql("""
                select true as selection_completed, application_schedule, document_deadline, notice_change
                from housing.notification_preference where member_id = :memberId
                """)
            .param("memberId", memberId).query(NotificationPreferencesResponse.class).optional();
    }

    public NotificationPreferencesResponse save(long memberId, boolean applicationSchedule,
        boolean documentDeadline, boolean noticeChange) {
        return jdbc.sql("""
                insert into housing.notification_preference
                    (member_id, application_schedule, document_deadline, notice_change)
                values (:memberId, :applicationSchedule, :documentDeadline, :noticeChange)
                on conflict (member_id) do update set application_schedule = excluded.application_schedule,
                    document_deadline = excluded.document_deadline, notice_change = excluded.notice_change
                returning true as selection_completed, application_schedule, document_deadline, notice_change
                """)
            .param("memberId", memberId).param("applicationSchedule", applicationSchedule)
            .param("documentDeadline", documentDeadline).param("noticeChange", noticeChange)
            .query(NotificationPreferencesResponse.class).single();
    }
}
