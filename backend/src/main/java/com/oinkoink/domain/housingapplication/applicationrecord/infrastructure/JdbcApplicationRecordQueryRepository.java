package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationAnswers;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationScope;

import tools.jackson.databind.json.JsonMapper;

@Repository
public class JdbcApplicationRecordQueryRepository implements ApplicationRecordQueryRepository {
    private static final String CARD_SELECT = """
        select a.housing_application_record_id, n.service_notice_id,
               coalesce(n.agency, a.manual_metadata_json ->> 'agency') as agency,
               coalesce(v.payload_json ->> 'title', n.title, a.manual_notice_name) as title, a.current_status,
               c.applicant_type, c.supply_class, c.source_apply_track_id,
               a.is_completed, a.termination_reason, a.updated_at,
               a.manual_metadata_json ->> 'url' as manual_url, a.answers_json::text as answers_json
        from housing.housing_application_record a
        left join housing.notice n on n.notice_id = a.notice_id
        left join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
        left join housing.housing_application_category c on c.apply_track_id = a.apply_track_id
        """;
    /** 숨긴 공고(-762)의 기록은 뺀다. 공고 없는 직접 입력 기록은 n이 비어 있어 그대로 남는다. */
    private static final String VISIBLE = " and n.hidden_at is null";
    private static final String RECENT_FIRST =
        " order by a.created_at desc, a.housing_application_record_id desc";

    private final JdbcClient jdbc;
    private final JsonMapper mapper;

    public JdbcApplicationRecordQueryRepository(JdbcClient jdbc, JsonMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Override
    public List<RecordSummary> findActiveSummaries(long memberId) {
        return jdbc.sql(CARD_SELECT + "where a.member_id = :memberId and not a.is_completed" + VISIBLE + RECENT_FIRST)
            .param("memberId", memberId).query((rs, row) -> toSummary(rs)).list();
    }

    @Override
    public List<RecordDetail> findRecords(long memberId, @Nullable ApplicationScope scope, @Nullable String noticeId) {
        return jdbc.sql(CARD_SELECT + """
            where a.member_id = :memberId
              and (cast(:completed as boolean) is null or a.is_completed = cast(:completed as boolean))
              and (cast(:noticeId as text) is null or n.service_notice_id = cast(:noticeId as text))
            """ + VISIBLE + RECENT_FIRST)
            .param("memberId", memberId).param("completed", completed(scope)).param("noticeId", noticeId)
            .query((rs, row) -> toDetail(rs)).list();
    }

    @Override
    public Optional<RecordDetail> findRecord(long memberId, long applicationId) {
        return jdbc.sql(CARD_SELECT + "where a.member_id = :memberId and a.housing_application_record_id = :id"
                + VISIBLE)
            .param("memberId", memberId).param("id", applicationId)
            .query((rs, row) -> toDetail(rs)).optional();
    }

    private static @Nullable Boolean completed(@Nullable ApplicationScope scope) {
        if (scope == null) {
            return null;
        }
        return scope == ApplicationScope.CLOSED;
    }

    private static RecordSummary toSummary(ResultSet rs) throws SQLException {
        return new RecordSummary(
            rs.getLong("housing_application_record_id"), rs.getString("service_notice_id"),
            rs.getString("agency"), rs.getString("title"), rs.getString("current_status"),
            rs.getString("applicant_type"), rs.getString("supply_class"),
            rs.getString("source_apply_track_id"));
    }

    private RecordDetail toDetail(ResultSet rs) throws SQLException {
        String answers = rs.getString("answers_json");
        return new RecordDetail(toSummary(rs), rs.getBoolean("is_completed"), rs.getString("termination_reason"),
            rs.getObject("updated_at", OffsetDateTime.class), rs.getString("manual_url"),
            answers == null ? null : mapper.readValue(answers, ApplicationAnswers.class));
    }
}
