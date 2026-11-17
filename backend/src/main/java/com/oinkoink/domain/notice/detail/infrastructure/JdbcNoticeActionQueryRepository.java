package com.oinkoink.domain.notice.detail.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.NoticeActionQueryRepository;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * {@link NoticeActionQueryRepository}의 SQL 구현(-243). 신청 구분·기한 일정은 내부 키를 외부 계약 id로 바꿔 내리고,
 * 일반 컬럼에 없는 검증 결과는 AI 적재가 남긴 {@code payload_json}에서 읽는다. 쓰지 않는다(backend 계정은 SELECT만).
 */
@Repository
@Transactional(readOnly = true)
public class JdbcNoticeActionQueryRepository implements NoticeActionQueryRepository {

    private final JdbcClient jdbcClient;
    private final JsonMapper mapper = JsonMapper.builder().build();

    public JdbcNoticeActionQueryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    @Override
    public List<NoticeAction> findActions(long noticeVersionId, int ruleRevision) {
        return jdbcClient.sql("""
                select a.source_notice_action_id, a.action_kind, c.source_apply_track_id,
                       s.source_schedule_item_id, a.method_text, a.source_label,
                       coalesce(a.payload_json->>'validation_status', 'UNRESOLVED') as validation_status,
                       (a.payload_json->'failure_reasons')::text as failure_reasons
                from housing.procedure_guidance a
                left join housing.housing_application_category c on c.apply_track_id = a.apply_track_id
                left join housing.notice_schedule s on s.schedule_item_id = a.deadline_schedule_item_id
                where a.notice_version_id = :noticeVersionId and a.rule_revision = :ruleRevision
                order by (a.payload_json->>'source_order')::int nulls last, a.notice_action_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, _) -> toAction(rs))
            .list();
    }

    @Override
    public Map<Long, List<NoticeAction>> findActions(Map<Long, Integer> ruleRevisions) {
        if (ruleRevisions.isEmpty()) {
            return Map.of();
        }
        // 버전마다 차수가 달라 버전으로 읽은 뒤 그 버전의 차수 행만 남긴다
        Map<Long, List<NoticeAction>> actions = new LinkedHashMap<>();
        jdbcClient.sql("""
                select a.notice_version_id, a.rule_revision,
                       a.source_notice_action_id, a.action_kind, c.source_apply_track_id,
                       s.source_schedule_item_id, a.method_text, a.source_label,
                       coalesce(a.payload_json->>'validation_status', 'UNRESOLVED') as validation_status,
                       (a.payload_json->'failure_reasons')::text as failure_reasons
                from housing.procedure_guidance a
                left join housing.housing_application_category c on c.apply_track_id = a.apply_track_id
                left join housing.notice_schedule s on s.schedule_item_id = a.deadline_schedule_item_id
                where a.notice_version_id in (:noticeVersionIds)
                order by a.notice_version_id, (a.payload_json->>'source_order')::int nulls last, a.notice_action_id
                """)
            .param("noticeVersionIds", ruleRevisions.keySet())
            .query(rs -> {
                long versionId = rs.getLong("notice_version_id");
                if (Integer.valueOf(rs.getInt("rule_revision")).equals(ruleRevisions.get(versionId))) {
                    actions.computeIfAbsent(versionId, _ -> new ArrayList<>()).add(toAction(rs));
                }
            });
        return actions;
    }

    private NoticeAction toAction(ResultSet rs) throws SQLException {
        Validation validation = new Validation(
            rs.getString("validation_status"),
            readReasons(rs.getString("failure_reasons")));
        return new NoticeAction(
            rs.getString("source_notice_action_id"),
            rs.getString("action_kind"),
            rs.getString("source_apply_track_id"),
            rs.getString("source_schedule_item_id"),
            rs.getString("method_text"),
            rs.getString("source_label"),
            validation);
    }

    /** 사유가 없으면 적재가 칸을 빼므로({@code null}) 빈 목록이다. */
    private List<String> readReasons(@Nullable String json) {
        if (json == null) {
            return List.of();
        }
        List<String> reasons = new ArrayList<>();
        for (JsonNode reason : mapper.readTree(json)) {
            reasons.add(reason.asString());
        }
        return List.copyOf(reasons);
    }
}
