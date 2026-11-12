package com.oinkoink.domain.member.member.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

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
 * 프로필 시점별 값 마이그레이션(V202611091420, -578)이 기존 회원의 대상 칸 지금 값을 가입일부터의 첫 행으로 채우는지 본다.
 * 테스트 DB 서버에 빈 DB를 하나 더 만들어 바로 앞 버전까지 적용하고, 회원을 넣은 뒤 최신까지 적용한다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class FactHistoryMigrationTest {

    private static final String VERSION_BEFORE = "202611071330";

    @Autowired
    private PostgreSQLContainer postgres;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void backfillsCurrentValuesAsFirstRows() {
        String database = "fact_history_" + UUID.randomUUID().toString().replace("-", "");
        jdbcClient.sql("create database " + database).update();
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
            postgres.getJdbcUrl().replace("/" + postgres.getDatabaseName(), "/" + database),
            postgres.getUsername(), postgres.getPassword());
        JdbcClient db = JdbcClient.create(dataSource);

        migrate(dataSource, VERSION_BEFORE);
        long memberId = db.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at,
                    created_at)
                values (:subject, '2026-11-01', clock_timestamp(), timestamptz '2026-09-02 23:30:00+09')
                returning member_id
                """)
            .param("subject", "fact-history-" + UUID.randomUUID())
            .query(Long.class).single();
        db.sql("""
                insert into housing.member_profile_basic (member_id, applicant_monthly_income,
                    applicant_monthly_income_state, applicant_monthly_income_as_of, owns_car_state,
                    applicant_car_value_state, welfare_qualifications, welfare_qualifications_state,
                    birth_date, birth_date_state)
                values (:id, 2500000, 'ANSWERED', date '2026-09-03', 'UNKNOWN', 'UNKNOWN', '{}', 'NOT_APPLICABLE',
                    date '1999-05-14', 'ANSWERED')
                """)
            .param("id", memberId).update();
        db.sql("""
                insert into housing.member_profile_extra (member_id, spouse_total_assets, spouse_total_assets_state,
                    spouse_total_assets_as_of)
                values (:id, 40000000, 'ANSWERED', date '2026-09-03')
                """)
            .param("id", memberId).update();
        migrate(dataSource, "latest");

        List<String> rows = db.sql("""
                select field_key || ' ' || effective_from || ' ' || state || ' ' || coalesce(value::text, '-')
                from housing.member_profile_fact_history where member_id = :id order by field_key
                """)
            .param("id", memberId)
            .query(String.class).list();
        assertThat(rows).as("가입일(한국 시간) 첫 행. 해당 없음은 값 없이, 미입력·대상 아닌 칸은 넣지 않는다").containsExactly(
            "applicant_car_value 2026-09-02 UNKNOWN -",
            "applicant_monthly_income 2026-09-02 ANSWERED 2500000",
            "owns_car 2026-09-02 UNKNOWN -",
            "spouse_total_assets 2026-09-02 ANSWERED 40000000",
            "welfare_qualifications 2026-09-02 NOT_APPLICABLE -");
    }

    private static void migrate(DriverManagerDataSource dataSource, String target) {
        Flyway.configure()
            .dataSource(dataSource)
            .locations("classpath:db/migration")
            .target(target)
            .load()
            .migrate();
    }
}
