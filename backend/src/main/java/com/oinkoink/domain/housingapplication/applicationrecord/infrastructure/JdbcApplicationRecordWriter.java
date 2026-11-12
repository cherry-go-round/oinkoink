package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationAnswers;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordWriter;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.HousingApplicationRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ManualNotice;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.AppliedHouse;

import tools.jackson.databind.json.JsonMapper;

/**
 * 신청 기록 행 INSERT(B10·B11)·UPDATE(B12·B13)·DELETE(B7). 칸별 답은 {@code answers_json}, 등록 때 저장한 주택은
 * {@code actual_target_json}(-535), 직접 입력의 공급기관·링크는 {@code manual_metadata_json}에 둔다. 등록 시각을
 * {@code created_at}·{@code updated_at}에 같이 넣는다. 수정 때 {@code updated_at}은 DB 트리거가 바꾼다.
 */
@Repository
public class JdbcApplicationRecordWriter implements ApplicationRecordWriter {

    private static final String INSERT = """
        insert into housing.housing_application_record
            (member_id, registration_kind, notice_id, notice_version_id, rule_revision, apply_track_id,
             answers_json, actual_target_json, manual_notice_name, manual_metadata_json, current_status,
             is_completed, termination_reason, created_at, updated_at)
        values (:memberId, :kind, :noticeId, :noticeVersionId, :ruleRevision, :applyTrackId,
                cast(:answers as jsonb), cast(:actualTarget as jsonb), :manualName, cast(:manualMetadata as jsonb),
                :status, :completed, :terminationReason, :createdAt, :createdAt)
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
            .param("actualTarget", toActualTarget(record.actualTarget()))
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
    public Optional<StoredRecord> findRecord(long memberId, long applicationId) {
        return jdbc.sql("""
                select a.housing_application_record_id, n.service_notice_id, a.notice_version_id, a.rule_revision,
                       a.apply_track_id, a.answers_json::text as answers, a.manual_notice_name,
                       a.manual_metadata_json->>'agency' as agency, a.manual_metadata_json->>'url' as url,
                       a.current_status, a.is_completed, a.termination_reason,
                       (select string_agg(s.stage, ',') from housing.document_submission_fact s
                        where s.housing_application_record_id = a.housing_application_record_id) as submitted_stages
                from housing.housing_application_record a
                left join housing.notice n on n.notice_id = a.notice_id
                where a.member_id = :memberId and a.housing_application_record_id = :id
                """)
            .param("memberId", memberId)
            .param("id", applicationId)
            .query((rs, rowNum) -> toStoredRecord(rs))
            .optional();
    }

    @Override
    public void updateLinked(long applicationId, LinkedUpdate update) {
        jdbc.sql("""
                update housing.housing_application_record
                set notice_version_id = :noticeVersionId, rule_revision = :ruleRevision,
                    apply_track_id = :applyTrackId, answers_json = cast(:answers as jsonb)
                where housing_application_record_id = :id
                """)
            .param("id", applicationId)
            .param("noticeVersionId", update.noticeVersionId())
            .param("ruleRevision", update.ruleRevision())
            .param("applyTrackId", update.applyTrackId())
            .param("answers", mapper.writeValueAsString(update.answers()))
            .update();
    }

    @Override
    public void updateManual(long applicationId, ManualNotice notice) {
        jdbc.sql("""
                update housing.housing_application_record
                set manual_notice_name = :name, manual_metadata_json = cast(:metadata as jsonb)
                where housing_application_record_id = :id
                """)
            .param("id", applicationId)
            .param("name", notice.name())
            .param("metadata", toManualMetadata(notice.agency(), notice.url()))
            .update();
    }

    @Override
    public void delete(long applicationId) {
        jdbc.sql("delete from housing.housing_application_record where housing_application_record_id = :id")
            .param("id", applicationId)
            .update();
    }

    private StoredRecord toStoredRecord(ResultSet rs) throws SQLException {
        String answers = rs.getString("answers");
        String manualName = rs.getString("manual_notice_name");
        String reason = rs.getString("termination_reason");
        HousingApplicationRecord record = new HousingApplicationRecord(
            rs.getLong("housing_application_record_id"),
            rs.getString("service_notice_id"),
            manualName == null ? null : new ManualNotice(manualName, rs.getString("agency"), rs.getString("url")),
            ApplicationStatus.valueOf(rs.getString("current_status")),
            rs.getBoolean("is_completed"),
            reason == null ? null : TerminationReason.valueOf(reason),
            toStages(rs.getString("submitted_stages")));
        return new StoredRecord(
            record,
            rs.getObject("notice_version_id", Long.class),
            rs.getObject("rule_revision", Integer.class),
            rs.getObject("apply_track_id", Long.class),
            answers == null ? null : mapper.readValue(answers, ApplicationAnswers.class));
    }

    /** {@code string_agg}로 이은 제출 단계. 제출 기록이 없으면 null이다. */
    private static Set<SubmissionStage> toStages(@Nullable String joined) {
        if (joined == null) {
            return Set.of();
        }
        return Arrays.stream(joined.split(",")).map(SubmissionStage::valueOf).collect(Collectors.toSet());
    }

    /** 실제 신청 대상의 주택 키(모집단위 이름표 × 주택형). 읽는 쪽은 {@link JdbcApplicationTargetQueryRepository} */
    private @Nullable String toActualTarget(@Nullable AppliedHouse house) {
        if (house == null) {
            return null;
        }
        Map<String, String> target = new LinkedHashMap<>();
        target.put("recruit_unit_natural_key", house.naturalKey());
        target.put("house_type", house.houseType());
        return mapper.writeValueAsString(target);
    }

    private String toManualMetadata(@Nullable String agency, @Nullable String url) {
        Map<String, @Nullable String> metadata = new LinkedHashMap<>();
        metadata.put("agency", agency);
        metadata.put("url", url);
        return mapper.writeValueAsString(metadata);
    }

    @Override
    public long createManual(ManualRecord record) {
        return jdbc.sql(INSERT)
            .param("memberId", record.memberId())
            .param("kind", "MANUAL")
            .param("noticeId", null)
            .param("noticeVersionId", null)
            .param("ruleRevision", null)
            .param("applyTrackId", null)
            .param("answers", null)
            .param("actualTarget", null)
            .param("manualName", record.name())
            .param("manualMetadata", toManualMetadata(record.agency(), record.url()))
            .param("status", record.status())
            .param("completed", record.completed())
            .param("terminationReason", record.terminationReason())
            .param("createdAt", record.createdAt())
            .query(Long.class)
            .single();
    }
}
