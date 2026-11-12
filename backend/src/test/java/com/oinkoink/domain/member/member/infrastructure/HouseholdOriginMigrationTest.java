package com.oinkoink.domain.member.member.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Types;
import java.util.List;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;

import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 세대원 행 출처 마이그레이션(V202611051542, -455)이 이미 온보딩 인원을 답한 회원의 행을 채우는지 본다. 테스트 DB 서버에
 * 빈 DB를 하나 더 만들어 바로 앞 버전까지 적용하고, 회원을 넣은 뒤 최신까지 적용한다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class HouseholdOriginMigrationTest {

    private static final String VERSION_BEFORE = "202611051353";

    @Autowired
    private PostgreSQLContainer postgres;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void backfillsOnboardingRowsFromAnsweredCounts() {
        String database = "backfill_" + UUID.randomUUID().toString().replace("-", "");
        jdbcClient.sql("create database " + database).update();
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
            postgres.getJdbcUrl().replace("/" + postgres.getDatabaseName(), "/" + database),
            postgres.getUsername(), postgres.getPassword());
        JdbcClient db = JdbcClient.create(dataSource);

        migrate(dataSource, VERSION_BEFORE);
        long answered = insertMember(db, "ANSWERED", 2, 0, 0, 1);
        long unknown = insertMember(db, "UNKNOWN", null, null, null, null);
        db.sql("insert into housing.member_household_person (member_id, person_type, relation) "
            + "values (:id, 'MEMBER', 'GRANDPARENT')").param("id", unknown).update();
        migrate(dataSource, "latest");

        assertThat(rows(db, answered)).containsExactly(
            "GRANDCHILD ONBOARDING 1 ANSWERED true",
            "PARENT ONBOARDING 1 ANSWERED true",
            "PARENT ONBOARDING 2 ANSWERED true");
        assertThat(rows(db, unknown)).as("모르는 인원은 채우지 않고, 전에 있던 세대원 행은 MANUAL")
            .containsExactly("GRANDPARENT MANUAL - NOT_ANSWERED -");
    }

    private static void migrate(DriverManagerDataSource dataSource, String target) {
        Flyway.configure()
            .dataSource(dataSource)
            .locations("classpath:db/migration")
            .target(target)
            .load()
            .migrate();
    }

    private static long insertMember(JdbcClient db, String countsState, Integer parents, Integer grandparents,
        Integer spouseParents, Integer grandchildren) {
        long memberId = db.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "backfill-" + UUID.randomUUID())
            .query(Long.class).single();
        db.sql("""
                insert into housing.member_profile_basic (member_id, parent_count, grandparent_count,
                    spouse_parent_or_grandparent_count, grandchild_count, co_registered_counts_state)
                values (:id, :parents, :grandparents, :spouseParents, :grandchildren, :state)
                """)
            .param("id", memberId)
            .param("parents", parents, Types.INTEGER)
            .param("grandparents", grandparents, Types.INTEGER)
            .param("spouseParents", spouseParents, Types.INTEGER)
            .param("grandchildren", grandchildren, Types.INTEGER)
            .param("state", countsState)
            .update();
        return memberId;
    }

    private static List<String> rows(JdbcClient db, long memberId) {
        return db.sql("""
                select relation || ' ' || origin || ' ' || coalesce(ordinal::text, '-') || ' '
                    || is_resident_together_state || ' ' || coalesce(is_resident_together::text, '-')
                from housing.member_household_person where member_id = :id order by relation, ordinal
                """).param("id", memberId).query(String.class).list();
    }
}
