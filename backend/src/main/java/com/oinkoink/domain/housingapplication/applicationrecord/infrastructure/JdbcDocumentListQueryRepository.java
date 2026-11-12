package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentListQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentListQueryRepository.FormRef;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssueCriteria;

/**
 * 서류 요건은 {@code document_requirement}의 칸과 {@code payload_json}을 직접 읽는다. 근거 조항은 추출이
 * {@code payload_json}이 아니라 {@code evidence_link}({@code owner_kind = doc_requirement})에 저장하므로 거기서
 * 읽는다(-638). A8 서류 근거와 같은 연결이다.
 */
@Repository
public class JdbcDocumentListQueryRepository implements DocumentListQueryRepository {
    private static final String REQUIREMENT_SELECT = """
        select r.source_doc_requirement_id, r.stage,
               case when (select count(*) from housing.document_requirement same
                          where same.notice_version_id = r.notice_version_id
                            and same.rule_revision = r.rule_revision and same.natural_key = r.natural_key) = 1
                    then r.natural_key end as natural_key,
               coalesce(r.payload_json->>'source_label', r.name) as source_label,
               r.payload_json->>'requirement_group' as requirement_group,
               array(select jsonb_array_elements_text(coalesce(r.payload_json->'acquire_types', '[]'::jsonb)))
                   as acquire_types,
               r.payload_json->>'household_scope_id' is not null and r.payload_json->>'per_member' is not null
                   as per_member,
               (r.payload_json->>'copies')::int as copies,
               (r.payload_json->>'lead_time_days')::int as lead_time_days,
               r.payload_json->>'reason_text' as reason_text,
               r.payload_json->>'self_check_question' as self_check_question,
               r.payload_json->>'issuer' as issuer,
               r.payload_json->>'online_issue' as online_issue,
               r.payload_json->>'fill_rules' as fill_rules,
               r.payload_json->>'submit_methods' as submit_methods,
               r.payload_json->>'issue_notes' as issue_notes,
               r.payload_json->>'lead_time_note' as lead_time_note,
               r.payload_json->>'disqualify_notes' as disqualify_notes,
               r.payload_json->>'issue_anchor' as issue_anchor,
               r.payload_json#>>'{issue_window,kind}' as window_kind,
               (r.payload_json#>>'{issue_window,days}')::int as window_days,
               coalesce((r.payload_json#>>'{issue_window,base_date}')::date,
                   case when v.notice_date_certainty = 'CONFIRMED' then v.notice_date end) as reference_date,
               array(select s.source_clause_id from housing.evidence_link l
                     join housing.source_evidence s on s.clause_id = l.clause_id
                     where l.notice_version_id = r.notice_version_id and l.rule_revision = r.rule_revision
                       and l.owner_kind = 'doc_requirement' and l.source_owner_id = r.source_doc_requirement_id
                     order by l.evidence_link_id) as evidence_clause_ids,
               r.payload_json#>>'{form_ref,document_id}' as form_document_id,
               (r.payload_json#>>'{form_ref,page_from}')::int as form_page_from
        from housing.document_requirement r
        join housing.notice_version v on v.notice_version_id = r.notice_version_id
        left join housing.housing_application_category c on c.apply_track_id = r.apply_track_id
        where r.notice_version_id = :version and r.rule_revision = :revision
        """;

    private final JdbcClient jdbc;

    public JdbcDocumentListQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Requirement> findRequirements(long noticeVersionId, int ruleRevision, @Nullable String trackId) {
        return jdbc.sql(REQUIREMENT_SELECT + """
              and (r.apply_track_id is null or c.source_apply_track_id = cast(:track as text))
            order by r.doc_requirement_id
            """).param("version", noticeVersionId).param("revision", ruleRevision).param("track", trackId)
            .query(JdbcDocumentListQueryRepository::mapRequirement).list();
    }

    @Override
    public boolean existsTrackRequirement(long noticeVersionId, int ruleRevision) {
        return jdbc.sql("""
            select exists(select 1 from housing.document_requirement
                where notice_version_id = :version and rule_revision = :revision and apply_track_id is not null)
            """).param("version", noticeVersionId).param("revision", ruleRevision).query(Boolean.class).single();
    }

    @Override
    public Optional<Requirement> findRequirement(long noticeVersionId, int ruleRevision, String requirementId) {
        return jdbc.sql(REQUIREMENT_SELECT + " and r.source_doc_requirement_id = :requirement")
            .param("version", noticeVersionId).param("revision", ruleRevision).param("requirement", requirementId)
            .query(JdbcDocumentListQueryRepository::mapRequirement).optional();
    }

    private static Requirement mapRequirement(ResultSet row, int index) throws SQLException {
        Guidance guidance = new Guidance(
            row.getString("reason_text"),
            row.getString("self_check_question"),
            row.getString("issuer"),
            row.getString("online_issue"),
            row.getString("fill_rules"),
            row.getString("submit_methods"),
            row.getString("issue_notes"),
            row.getString("lead_time_note"),
            row.getString("disqualify_notes"));
        IssueCriteria criteria = new IssueCriteria(
            row.getString("issue_anchor"),
            row.getString("window_kind"),
            row.getObject("window_days", Integer.class),
            row.getObject("reference_date", LocalDate.class));
        return new Requirement(
            row.getString("source_doc_requirement_id"),
            row.getString("natural_key"),
            DocumentStage.valueOf(row.getString("stage")),
            row.getString("source_label"),
            row.getString("requirement_group"),
            readTexts(row, "acquire_types"),
            row.getBoolean("per_member"),
            row.getObject("copies", Integer.class),
            row.getObject("lead_time_days", Integer.class),
            guidance,
            criteria,
            readTexts(row, "evidence_clause_ids"),
            mapFormRef(row));
    }

    private static @Nullable FormRef mapFormRef(ResultSet row) throws SQLException {
        String documentId = row.getString("form_document_id");
        if (documentId == null) {
            return null;
        }
        return new FormRef(documentId, row.getObject("form_page_from", Integer.class));
    }

    private static List<String> readTexts(ResultSet row, String column) throws SQLException {
        return List.of((String[]) row.getArray(column).getArray());
    }
}
