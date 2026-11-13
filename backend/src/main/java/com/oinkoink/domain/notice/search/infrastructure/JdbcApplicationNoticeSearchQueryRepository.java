package com.oinkoink.domain.notice.search.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.notice.search.application.ApplicationNoticeSearchQueryRepository;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.Region;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** {@link ApplicationNoticeSearchQueryRepository}의 SQL. 원본은 읽기만 한다. */
@Repository
public class JdbcApplicationNoticeSearchQueryRepository implements ApplicationNoticeSearchQueryRepository {

    private static final String FROM_WHERE = """
        from housing.notice n
        left join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
        left join lateral (
            select string_agg(coalesce(nv.payload_json->>'title', ''), ' ') titles
            from housing.notice_version nv where nv.notice_id = n.notice_id
        ) history on true
        left join lateral (
            select jsonb_agg(distinct jsonb_build_object('code', r.region_code,
                       'province', r.province_name, 'district', r.district_name))
                       filter (where r.region_code is not null) regions,
                   bool_or(l.region_scope = 'NATIONWIDE') nationwide,
                   string_agg(distinct array_to_string(r.aliases, ' '), ' ') region_names
            from housing.recruitment_unit u
            left join housing.recruitment_unit_region l on l.recruit_unit_id = u.recruit_unit_id
            left join housing.region r on r.region_code = l.region_code
            where u.notice_version_id = v.notice_version_id and u.rule_revision = v.rule_revision
        ) loc on true
        where n.hidden_at is null
            and (n.title ilike :keyword or history.titles ilike :keyword or n.agency ilike :keyword
            or case n.agency when 'LH' then '한국토지주택공사' when 'SH' then '서울주택도시공사'
                when 'GH' then '경기주택도시공사' end ilike :keyword
            or loc.region_names ilike :keyword)
        """;

    private final JdbcClient jdbc;
    private final JsonMapper mapper = JsonMapper.builder().build();

    public JdbcApplicationNoticeSearchQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public SearchResult findNotices(String keyword, int page, int size) {
        String pattern = "%" + keyword.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        long totalCount = jdbc.sql("select count(*) " + FROM_WHERE)
            .param("keyword", pattern)
            .query(Long.class)
            .single();
        List<Row> rows = jdbc.sql("""
                select n.notice_id, n.service_notice_id, coalesce(v.payload_json->>'title', n.title) title,
                       n.agency, v.notice_date, coalesce(v.post_status = 'CANCELLED', false) canceled,
                       coalesce(loc.regions, '[]') regions, coalesce(loc.nationwide, false) nationwide
                """ + FROM_WHERE + """
                order by v.notice_date desc nulls last, n.notice_id desc
                limit :size offset :offset
                """)
            .param("keyword", pattern)
            .param("size", size)
            .param("offset", (long) page * size)
            .query(this::toRow)
            .list();
        return new SearchResult(rows, totalCount);
    }

    private Row toRow(ResultSet rs, int rowNum) throws SQLException {
        List<Region> regions = mapper.readValue(rs.getString("regions"), new TypeReference<>() {
        });
        return new Row(
            rs.getLong("notice_id"),
            rs.getString("service_notice_id"),
            rs.getString("title"),
            rs.getString("agency"),
            rs.getObject("notice_date", LocalDate.class),
            rs.getBoolean("canceled"),
            regions,
            rs.getBoolean("nationwide"));
    }
}
