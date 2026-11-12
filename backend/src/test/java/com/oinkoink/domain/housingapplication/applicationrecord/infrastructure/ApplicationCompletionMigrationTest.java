package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class ApplicationCompletionMigrationTest {
    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void migratesExistingStatesWithoutLosingTerminationOrLegacyStatus() {
        jdbc.execute("""
            alter table housing.housing_application_record
                drop constraint ck_housing_application_record__completion_reason,
                drop constraint ck_housing_application_record__current_status_values,
                drop column is_completed, drop column legacy_status
            """);
        jdbc.execute("""
            alter table housing.housing_application_record
                add constraint ck_housing_application_record__current_status_values
                    check (current_status in ('CLOSED', 'AWAITING_OCCUPANCY', 'CONTRACTED')),
                add constraint ck_housing_application_record__closed_reason
                    check ((current_status = 'CLOSED' and termination_reason is not null)
                        or (current_status <> 'CLOSED' and termination_reason is null))
            """);
        Long member = jdbc.queryForObject("""
            insert into housing.member(kakao_subject,sensitive_consent_version,sensitive_consented_at)
            values ('completion-migration-test','v1',now()) returning member_id
            """, Long.class);
        jdbc.update("""
            insert into housing.housing_application_record
                (member_id, registration_kind, manual_notice_name, current_status, termination_reason)
            values (?, 'MANUAL', 'closed', 'CLOSED', 'WITHDRAWN'),
                   (?, 'MANUAL', 'waiting', 'AWAITING_OCCUPANCY', null),
                   (?, 'MANUAL', 'contracted', 'CONTRACTED', null)
            """, member, member, member);
        jdbc.execute((org.springframework.jdbc.core.ConnectionCallback<Void>) connection -> {
            ScriptUtils.executeSqlScript(connection, new ClassPathResource(
                "db/migration/V202611041049__separate_application_completion.sql"));
            return null;
        });
        var rows = jdbc.queryForList("""
            select manual_notice_name, current_status, is_completed, termination_reason, legacy_status
            from housing.housing_application_record where member_id = ? order by manual_notice_name
            """, member);
        assertThat(rows.get(0)).containsEntry("current_status", "UNKNOWN")
            .containsEntry("is_completed", true).containsEntry("termination_reason", "WITHDRAWN");
        assertThat(rows.get(1)).containsEntry("current_status", "CONTRACTED").containsEntry("is_completed", false);
        assertThat(rows.get(2)).containsEntry("current_status", "UNKNOWN").containsEntry("is_completed", false)
            .containsEntry("legacy_status", "AWAITING_OCCUPANCY");
    }
}
