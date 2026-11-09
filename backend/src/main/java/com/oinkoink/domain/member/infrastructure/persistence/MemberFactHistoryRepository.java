package com.oinkoink.domain.member.infrastructure.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.member.domain.profile.AnswerState;
import com.oinkoink.domain.member.domain.profile.FactRecord;

import tools.jackson.databind.json.JsonMapper;

/**
 * 프로필 시점별 값 표({@code member_profile_fact_history}, ADR 0020)의 DB 접근. 값은 판정 요청에 싣는 JSON으로 둔다.
 */
@Repository
public class MemberFactHistoryRepository {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private final JdbcClient jdbcClient;

    public MemberFactHistoryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 칸별 가장 늦은 행. 행이 없는 칸은 키가 없다 */
    public Map<String, FactRecord> findLatest(long memberId) {
        Map<String, FactRecord> latest = new LinkedHashMap<>();
        jdbcClient.sql("""
                select distinct on (field_key) field_key, effective_from, state, value::text as value
                from housing.member_profile_fact_history
                where member_id = :memberId
                order by field_key, effective_from desc
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> Map.entry(rs.getString("field_key"), readRecord(rs)))
            .list()
            .forEach(entry -> latest.put(entry.getKey(), entry.getValue()));
        return latest;
    }

    /** 행이 2개 이상인 칸의 행, 적용 시작일 순. 행이 하나뿐인 칸은 지금 값과 같아 넣지 않는다 */
    public Map<String, List<FactRecord>> findChangedHistory(long memberId) {
        Map<String, List<FactRecord>> history = new LinkedHashMap<>();
        jdbcClient.sql("""
                select field_key, effective_from, state, value::text as value
                from housing.member_profile_fact_history h
                where member_id = :memberId
                  and (select count(*) from housing.member_profile_fact_history o
                       where o.member_id = h.member_id and o.field_key = h.field_key) > 1
                order by field_key, effective_from
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> Map.entry(rs.getString("field_key"), readRecord(rs)))
            .list()
            .forEach(entry -> history.computeIfAbsent(entry.getKey(), ignored -> new ArrayList<>())
                .add(entry.getValue()));
        return history;
    }

    /** 칸별 행을 (칸, 적용 시작일)로 덮어쓰거나 더한다 */
    public void saveAll(long memberId, Map<String, FactRecord> records) {
        records.forEach((key, record) -> jdbcClient.sql("""
                insert into housing.member_profile_fact_history (member_id, field_key, effective_from, state, value)
                values (:memberId, :fieldKey, :from, :state, cast(:value as jsonb))
                on conflict (member_id, field_key, effective_from) do update
                set state = excluded.state, value = excluded.value, updated_at = clock_timestamp()
                """)
            .param("memberId", memberId)
            .param("fieldKey", key)
            .param("from", record.from())
            .param("state", record.state().name())
            .param("value", writeValue(record.value()), Types.VARCHAR)
            .update());
    }

    private static FactRecord readRecord(ResultSet rs) throws SQLException {
        String value = rs.getString("value");
        return new FactRecord(
            rs.getObject("effective_from", LocalDate.class),
            AnswerState.valueOf(rs.getString("state")),
            value == null ? null : MAPPER.readValue(value, Object.class));
    }

    // 날짜는 판정 요청처럼 "yyyy-MM-dd" 문자열로 둔다
    private static @Nullable String writeValue(@Nullable Object value) {
        if (value == null) {
            return null;
        }
        return MAPPER.writeValueAsString(value instanceof LocalDate date ? date.toString() : value);
    }
}
