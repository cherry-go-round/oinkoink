package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssueCriteria;

@Repository
public class JdbcDocumentCheckQueryRepository implements DocumentCheckQueryRepository {
    private final JdbcClient jdbc;

    public JdbcDocumentCheckQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<Requirement> findRequirement(long applicationId, String requirementId, DocumentStage stage) {
        return jdbc.sql("""
            select r.doc_requirement_id,
                   coalesce(r.payload_json->'acquire_types', '[]'::jsonb) @> '["MYMY"]'::jsonb as mymy_available,
                   r.payload_json->>'issue_anchor' as issue_anchor,
                   r.payload_json#>>'{issue_window,kind}' as window_kind,
                   (r.payload_json#>>'{issue_window,days}')::int as window_days,
                   coalesce((r.payload_json#>>'{issue_window,base_date}')::date,
                       case when v.notice_date_certainty = 'CONFIRMED' then v.notice_date end) as reference_date
            from housing.housing_application_record a
            join housing.notice n on n.notice_id = a.notice_id
            join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
            join housing.document_requirement r on r.notice_version_id = v.notice_version_id
                and r.rule_revision = v.rule_revision
            where a.housing_application_record_id = :application
              and r.source_doc_requirement_id = :requirement and r.stage = :stage
            """).param("application", applicationId).param("requirement", requirementId)
            .param("stage", stage.name()).query(JdbcDocumentCheckQueryRepository::mapRequirement).optional();
    }

    @Override
    public boolean existsHouseholdPerson(long memberId, long personId) {
        return jdbc.sql("""
            select exists(select 1 from housing.member_household_person
                where member_id = :member and person_id = :person)
            """).param("member", memberId).param("person", personId).query(Boolean.class).single();
    }

    @Override
    public List<Check> findChecks(long applicationId) {
        return jdbc.sql("""
            select p.requirement_source_key, p.stage, p.target_key, p.preparation_state, p.issued_on,
                   p.needs_reconfirmation, p.rule_revision,
                   case when (select count(*) from housing.document_requirement same
                              where same.notice_version_id = r.notice_version_id
                                and same.rule_revision = r.rule_revision and same.natural_key = r.natural_key) = 1
                        then r.natural_key end as natural_key
            from housing.preparation_item p
            join housing.notice n on n.notice_id = p.notice_id
                and n.current_notice_version_id = p.notice_version_id
            join housing.document_requirement r on r.doc_requirement_id = p.doc_requirement_id
            where p.housing_application_record_id = :application and p.item_kind = 'DOCUMENT'
            order by p.preparation_item_id
            """).param("application", applicationId).query(JdbcDocumentCheckQueryRepository::mapCheck).list();
    }

    private static Requirement mapRequirement(ResultSet row, int index) throws SQLException {
        IssueCriteria criteria = new IssueCriteria(row.getString("issue_anchor"), row.getString("window_kind"),
            row.getObject("window_days", Integer.class), row.getObject("reference_date", LocalDate.class));
        return new Requirement(row.getLong("doc_requirement_id"), row.getBoolean("mymy_available"), criteria);
    }

    private static Check mapCheck(ResultSet row, int index) throws SQLException {
        return new Check(
            row.getString("requirement_source_key"),
            DocumentStage.valueOf(row.getString("stage")),
            new DocumentTargetKey(row.getString("target_key")),
            DocumentCheckState.valueOf(row.getString("preparation_state")),
            row.getObject("issued_on", LocalDate.class),
            row.getBoolean("needs_reconfirmation"),
            row.getInt("rule_revision"),
            row.getString("natural_key"));
    }
}
