package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.judgment.assessment.application.ClosedApplicationQueryRepository;

/**
 * 판정 요청 history.records에 싣는 종료 목록 기록(-242). 상품 키는 중복 대조와 같이 공고 버전의 {@code product_key}를
 * 먼저 쓴다. 지역은 기록한 신청 구분에 배정된 모집단위만 본다. 신청 구분이 없거나 공급 배정이 없는 공고(매입임대 등)는
 * 공고 버전의 모집단위 전체를 본다.
 */
@Repository
public class JdbcClosedApplicationQueryRepository implements ClosedApplicationQueryRepository {

    private final JdbcClient jdbc;

    public JdbcClosedApplicationQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<ClosedApplication> findClosedApplications(long memberId) {
        return jdbc.sql("""
                select a.housing_application_record_id, a.registration_kind, n.service_notice_id,
                       coalesce(v.payload_json->>'product_key', m.supply_type_key) as product_key,
                       array(select distinct region.full_name
                             from housing.recruitment_unit unit
                             join housing.recruitment_unit_region link on link.recruit_unit_id = unit.recruit_unit_id
                             join housing.region region on region.region_code = link.region_code
                             where unit.notice_version_id = a.notice_version_id
                               and unit.rule_revision = a.rule_revision
                               and (not exists(
                                       select 1 from housing.supply_allocation s
                                       where s.apply_track_id = a.apply_track_id)
                                   or exists(
                                       select 1 from housing.supply_allocation s
                                       where s.recruit_unit_id = unit.recruit_unit_id
                                         and s.apply_track_id = a.apply_track_id))
                             order by 1) as regions,
                       a.current_status, a.termination_reason, a.updated_at
                from housing.housing_application_record a
                left join housing.notice n on n.notice_id = a.notice_id
                left join housing.notice_version v on v.notice_version_id = a.notice_version_id
                left join housing.supply_type_mapping m on m.supply_type_mapping_id = n.supply_type_mapping_id
                where a.member_id = :memberId and a.is_completed and n.hidden_at is null
                order by a.housing_application_record_id
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> toClosedApplication(rs))
            .list();
    }

    private static ClosedApplication toClosedApplication(ResultSet rs) throws SQLException {
        String[] regions = (String[])rs.getArray("regions").getArray();
        return new ClosedApplication(
            Long.toString(rs.getLong("housing_application_record_id")),
            rs.getString("registration_kind"),
            rs.getString("service_notice_id"),
            rs.getString("product_key"),
            List.of(regions),
            rs.getString("current_status"),
            rs.getString("termination_reason"),
            rs.getObject("updated_at", OffsetDateTime.class));
    }
}
