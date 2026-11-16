package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository;

@Repository
public class JdbcDocumentSubmissionQueryRepository implements DocumentSubmissionQueryRepository {
    private final JdbcClient jdbc;

    public JdbcDocumentSubmissionQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Submission> findSubmissions(long applicationId) {
        return jdbc.sql("""
            select stage, submitted_on, recorded_at from housing.document_submission_fact
            where housing_application_record_id = :id
            order by array_position(array['APPLY', 'REVIEW', 'CONTRACT', 'AFTER_HOUSING']::text[], stage::text)
            """).param("id", applicationId).query((rs, _) -> new Submission(rs.getString("stage"),
                rs.getObject("submitted_on", LocalDate.class), rs.getObject("recorded_at", OffsetDateTime.class)))
            .list();
    }

    @Override
    public Set<Long> findSubmittedIds(Collection<Long> applicationIds, String stage) {
        if (applicationIds.isEmpty()) {
            return Set.of();
        }
        return new HashSet<>(jdbc.sql("""
            select distinct housing_application_record_id from housing.document_submission_fact
            where housing_application_record_id in (:ids) and stage::text = :stage
            """).param("ids", applicationIds).param("stage", stage).query(Long.class).list());
    }
}
