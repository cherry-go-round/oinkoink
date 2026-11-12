package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.ConfirmationPreferenceQueryRepository;

/** {@link ConfirmationPreferenceQueryRepository}의 SQL 구현(-313). */
@Repository
@Transactional(readOnly = true)
public class JdbcConfirmationPreferenceQueryRepository implements ConfirmationPreferenceQueryRepository {
    private final JdbcClient jdbc;

    public JdbcConfirmationPreferenceQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Set<HiddenConfirmation> findHiddenConfirmations(long memberId, LocalDate today) {
        return new HashSet<>(jdbc.sql("""
                select p.housing_application_record_id, p.confirmation_key
                from housing.confirmation_preference p
                join housing.housing_application_record a
                  on a.housing_application_record_id = p.housing_application_record_id
                where a.member_id = :memberId
                  and (p.hidden_permanently or p.hidden_until_kst_date >= :today)
                """)
            .param("memberId", memberId)
            .param("today", today)
            .query((rs, rowNum) -> new HiddenConfirmation(
                rs.getLong("housing_application_record_id"),
                rs.getString("confirmation_key")))
            .list());
    }
}
