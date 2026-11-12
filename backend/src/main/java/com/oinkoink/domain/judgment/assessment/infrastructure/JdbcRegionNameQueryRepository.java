package com.oinkoink.domain.judgment.assessment.infrastructure;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.judgment.assessment.application.RegionNameQueryRepository;

/** {@link RegionNameQueryRepository}의 SQL. 원본은 읽기만 한다. */
@Repository
public class JdbcRegionNameQueryRepository implements RegionNameQueryRepository {

    private final JdbcClient jdbcClient;

    public JdbcRegionNameQueryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    @Override
    public Map<String, String> findFullNames(List<String> codes) {
        if (codes.isEmpty()) {
            return Map.of();
        }
        Map<String, String> names = new LinkedHashMap<>();
        jdbcClient.sql("select region_code, full_name from housing.region where region_code in (:codes)")
            .param("codes", codes)
            .query((rs, rowNum) -> Map.entry(rs.getString("region_code"), rs.getString("full_name")))
            .list()
            .forEach(entry -> names.put(entry.getKey(), entry.getValue()));
        return names;
    }
}
