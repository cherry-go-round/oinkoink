package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationTargetQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.AppliedHouse;

/**
 * {@code housing_application_record.actual_target_json}을 읽는다. 칸 모양은
 * {@code {"recruit_unit_natural_key": …, "house_type": …}}이고 {@link JdbcApplicationRecordWriter}가 등록 때 쓴다. 두 값 중
 * 하나라도 없으면 적어 두지 않은 것으로 본다.
 */
@Repository
public class JdbcApplicationTargetQueryRepository implements ApplicationTargetQueryRepository {
    private final JdbcClient jdbc;

    public JdbcApplicationTargetQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<Long, AppliedHouse> findActualTargets(long memberId, Collection<Long> applicationIds) {
        if (applicationIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, AppliedHouse> targets = new HashMap<>();
        jdbc.sql("""
                select housing_application_record_id,
                       actual_target_json ->> 'recruit_unit_natural_key' as natural_key,
                       actual_target_json ->> 'house_type' as house_type
                from housing.housing_application_record
                where member_id = :memberId and housing_application_record_id in (:ids)
                  and actual_target_json ->> 'recruit_unit_natural_key' is not null
                  and actual_target_json ->> 'house_type' is not null
                """)
            .param("memberId", memberId)
            .param("ids", applicationIds)
            .query((rs, rowNum) -> new ActualTarget(rs.getLong("housing_application_record_id"),
                new AppliedHouse(rs.getString("natural_key"), rs.getString("house_type"))))
            .list()
            .forEach(target -> targets.put(target.applicationId(), target.house()));
        return targets;
    }

    @Override
    public Optional<AppliedHouse> findActualTarget(long memberId, long applicationId) {
        return Optional.ofNullable(findActualTargets(memberId, List.of(applicationId)).get(applicationId));
    }

    private record ActualTarget(long applicationId, AppliedHouse house) {
    }
}
