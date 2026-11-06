package com.oinkoink.domain.housingapplication.infrastructure;

import java.util.LinkedHashMap;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordWriter;

import tools.jackson.databind.json.JsonMapper;

/**
 * 신청 기록 행 INSERT(B10·B11). 칸별 답은 {@code answers_json}, 직접 입력의 공급기관·링크는 {@code manual_metadata_json}에
 * 둔다. 등록 시각을 {@code created_at}·{@code updated_at}에 같이 넣는다.
 */
@Repository
public class JdbcApplicationRecordWriter implements ApplicationRecordWriter {

    private static final String INSERT = """
        insert into housing.housing_application_record
            (member_id, registration_kind, notice_id, notice_version_id, rule_revision, apply_track_id,
             answers_json, manual_notice_name, manual_metadata_json, current_status, is_completed,
             termination_reason, created_at, updated_at)
        values (:memberId, :kind, :noticeId, :noticeVersionId, :ruleRevision, :applyTrackId,
                cast(:answers as jsonb), :manualName, cast(:manualMetadata as jsonb), :status, :completed,
                :terminationReason, :createdAt, :createdAt)
        returning housing_application_record_id
        """;

    private final JdbcClient jdbc;
    private final JsonMapper mapper;

    public JdbcApplicationRecordWriter(JdbcClient jdbc, JsonMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Override
    public long createLinked(LinkedRecord record) {
        return jdbc.sql(INSERT)
            .param("memberId", record.memberId())
            .param("kind", "LINKED")
            .param("noticeId", record.noticeId())
            .param("noticeVersionId", record.noticeVersionId())
            .param("ruleRevision", record.ruleRevision())
            .param("applyTrackId", record.applyTrackId())
            .param("answers", mapper.writeValueAsString(record.answers()))
            .param("manualName", null)
            .param("manualMetadata", null)
            .param("status", record.status())
            .param("completed", record.completed())
            .param("terminationReason", record.terminationReason())
            .param("createdAt", record.createdAt())
            .query(Long.class)
            .single();
    }

    @Override
    public long createManual(ManualRecord record) {
        Map<String, @Nullable String> metadata = new LinkedHashMap<>();
        metadata.put("agency", record.agency());
        metadata.put("url", record.url());
        return jdbc.sql(INSERT)
            .param("memberId", record.memberId())
            .param("kind", "MANUAL")
            .param("noticeId", null)
            .param("noticeVersionId", null)
            .param("ruleRevision", null)
            .param("applyTrackId", null)
            .param("answers", null)
            .param("manualName", record.name())
            .param("manualMetadata", mapper.writeValueAsString(metadata))
            .param("status", record.status())
            .param("completed", record.completed())
            .param("terminationReason", record.terminationReason())
            .param("createdAt", record.createdAt())
            .query(Long.class)
            .single();
    }
}
