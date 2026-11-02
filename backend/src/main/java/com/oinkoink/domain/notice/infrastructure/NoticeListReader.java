package com.oinkoink.domain.notice.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.notice.application.NoticeFilterOptions.RegionOption;
import com.oinkoink.domain.notice.application.NoticeListResponse.AmountNote;
import com.oinkoink.domain.notice.application.NoticeListResponse.Amounts;
import com.oinkoink.domain.notice.application.NoticeListResponse.Region;
import com.oinkoink.domain.notice.application.NoticeSearchQuery;
import com.oinkoink.domain.notice.domain.ReceiptPeriod;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Analysis;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Applicant;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Publication;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.Recruitment;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.RegionCoverage;
import com.oinkoink.domain.notice.infrastructure.NoticeCandidate.SupplyClassification;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** 원본은 읽기만 한다. 각 다중 관계를 먼저 집계해 카드·금액·개수가 곱해지지 않게 한다. */
@Repository
public class NoticeListReader {

    private static final String SELECT = """
        select n.service_notice_id, v.source_notice_version_id,
               coalesce(v.payload_json->>'title', n.title) title, n.agency,
               case when m.legal_type <> 'UNMAPPED' then m.display_type end display_type,
               m.supply_type_key, m.supply_type_name,
               coalesce(m.supply_frame, v.payload_json->>'supply_frame') supply_frame,
               history.first_date, v.notice_date, coalesce(v.version_no > 1, false) corrected,
               coalesce(v.post_status = 'CANCELLED', false) canceled,
               coalesce(v.payload_json->>'title', n.title) like '%선착순%' first_come,
               coalesce(loc.regions, '[]') regions, coalesce(loc.nationwide, false) nationwide,
               coalesce(loc.unknown_region, true) unknown_region,
               coalesce(dates.periods, '[]') periods, coalesce(tracks.applicants, '[]') applicants,
               coalesce(groups.labels, '[]') recruitment_groups,
               money.minimum_deposit, money.maximum_deposit, money.minimum_rent, money.maximum_rent,
               coalesce(money.notes, '[]') amount_notes, support.maximum_support,
               coalesce(m.judgment_enabled, false) judgment_enabled, rev.processing_status
        from housing.notice n
        left join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
        left join housing.notice_revision rev on rev.notice_version_id = v.notice_version_id
             and rev.rule_revision = v.rule_revision
        left join housing.supply_type_mapping m on m.supply_type_mapping_id = n.supply_type_mapping_id
        left join lateral (
            select (array_agg(nv.notice_date order by nv.version_no))[1] first_date,
                   string_agg(coalesce(nv.payload_json->>'title', ''), ' ') titles
            from housing.notice_version nv where nv.notice_id = n.notice_id
        ) history on true
        left join lateral (
            select jsonb_agg(distinct jsonb_build_object('code', r.region_code,
                       'province', r.province_name, 'district', r.district_name))
                       filter (where r.region_code is not null) regions,
                   bool_or(l.region_scope = 'NATIONWIDE') nationwide,
                   bool_or(l.region_scope = 'UNKNOWN' or l.recruit_unit_id is null) unknown_region,
                   string_agg(distinct array_to_string(r.aliases, ' '), ' ') region_names
            from housing.recruitment_unit u
            left join housing.recruitment_unit_region l on l.recruit_unit_id = u.recruit_unit_id
            left join housing.region r on r.region_code = l.region_code
            where u.notice_version_id = v.notice_version_id and u.rule_revision = v.rule_revision
        ) loc on true
        left join lateral (
            select jsonb_agg(jsonb_build_object(
                'startsAt', case when s.date_status = 'FIXED' then
                    to_char(s.date_value + coalesce(s.time_value, time '00:00'), 'YYYY-MM-DD"T"HH24:MI:SS') end,
                'endsAt', case when s.date_status = 'FIXED' and s.end_date_value is not null then
                    to_char(s.end_date_value
                        + coalesce(s.end_time_value, time '23:59:59'), 'YYYY-MM-DD"T"HH24:MI:SS') end,
                'label', coalesce(substring(s.payload_json->>'source_label' from '[1-9]순위'), ''),
                'continuous', coalesce(s.payload_json->>'source_label', '') ~ '(수시|상시)'
                    or coalesce(v.payload_json->>'title', n.title) ~ '(수시|상시)[[:space:]]*모집')) periods
            from housing.notice_schedule s
            where s.notice_version_id = v.notice_version_id and s.rule_revision = v.rule_revision
                and s.event = 'APPLY'
        ) dates on true
        left join lateral (
            select jsonb_agg(distinct jsonb_build_object('applyTrackId', a.source_apply_track_id,
                       'code', a.applicant_type, 'label', a.source_label)) applicants
            from housing.housing_application_category a
            where a.notice_version_id = v.notice_version_id and a.rule_revision = v.rule_revision
        ) tracks on true
        left join lateral (
            select jsonb_agg(coalesce(g->>'name', g->>'source_label', g->>'recruit_group_id')) labels
            from jsonb_array_elements(coalesce(rev.supporting_objects_json->'recruit_group', '[]')) g
        ) groups on true
        left join lateral (
            select min(case when jsonb_typeof(t.payload_json->'deposit') = 'number'
                       then (t.payload_json->>'deposit')::bigint end) minimum_deposit,
                   max(case when jsonb_typeof(t.payload_json->'deposit') = 'number'
                       then (t.payload_json->>'deposit')::bigint end) maximum_deposit,
                   min(case when jsonb_typeof(t.payload_json->'monthly_rent') = 'number'
                       then (t.payload_json->>'monthly_rent')::bigint end) minimum_rent,
                   max(case when jsonb_typeof(t.payload_json->'monthly_rent') = 'number'
                       then (t.payload_json->>'monthly_rent')::bigint end) maximum_rent,
                   jsonb_agg(distinct jsonb_build_object('rentStructure', t.payload_json->>'rent_structure',
                       'valueStatus', t.payload_json->>'value_status',
                       'marketRateLabel', t.payload_json->'market_rate_ratio'->>'source_text',
                       'basisNote', t.payload_json->>'amount_basis_note')) notes
            from housing.rental_terms t
            where t.notice_version_id = v.notice_version_id and t.rule_revision = v.rule_revision
        ) money on true
        left join lateral (
            select max((cell.value #>> '{}')::numeric)::bigint maximum_support
            from jsonb_array_elements(coalesce(rev.supporting_objects_json->'lookup_table', '[]')) t
            cross join lateral jsonb_each(coalesce(t->'cells', '{}')) cell
            where t->>'table_kind' = 'SUPPORT_LIMIT' and t->>'unit' = 'KRW'
                and jsonb_typeof(cell.value) = 'number'
        ) support on true
        where (:keyword = '%%' or n.title ilike :keyword or history.titles ilike :keyword
            or loc.region_names ilike :keyword or exists (
                select 1 from housing.recruitment_unit u
                where u.notice_version_id = v.notice_version_id and u.rule_revision = v.rule_revision
                and (u.name ilike :keyword or exists (
                    select 1 from jsonb_array_elements(u.houses_json) h
                    where h->>'address' ilike :keyword or h->>'building_name' ilike :keyword))))
        """;

    private final JdbcClient jdbcClient;
    private final JsonMapper mapper = JsonMapper.builder().build();

    public NoticeListReader(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<NoticeCandidate> findNotices(NoticeSearchQuery query) {
        StringBuilder sql = new StringBuilder(SELECT);
        Map<String, Object> parameters = new java.util.HashMap<>();
        parameters.put("keyword", "%" + query.keyword().replace("\\", "\\\\")
            .replace("%", "\\%").replace("_", "\\_") + "%");
        addFilter(sql, parameters, "agencies", "n.agency", query.agencies());
        addFilter(sql, parameters, "displayTypes", "m.display_type", query.displayTypes());
        addFilter(sql, parameters, "productKeys", "m.supply_type_key", query.productKeys());
        if (!query.displayTypes().isEmpty() || !query.productKeys().isEmpty()) {
            sql.append(" and m.legal_type <> 'UNMAPPED'");
        }
        if (!query.applicantTypes().isEmpty()) {
            sql.append("""
                 and exists (select 1 from housing.housing_application_category a
                     where a.notice_version_id = v.notice_version_id and a.rule_revision = v.rule_revision
                     and a.applicant_type in (:applicantTypes))
                """);
            parameters.put("applicantTypes", query.applicantTypes());
        }
        return jdbcClient.sql(sql.toString()).params(parameters).query(this::toCandidate).list();
    }

    public List<RegionOption> findRegions() {
        return jdbcClient.sql("""
                select region_code, province_code, parent_code, province_name, district_name
                from housing.region order by region_code
                """)
            .query((rs, rowNum) -> new RegionOption(rs.getString("region_code"), rs.getString("province_code"),
                rs.getString("parent_code"), rs.getString("province_name"), rs.getString("district_name"))).list();
    }

    private static void addFilter(StringBuilder sql, Map<String, Object> parameters,
        String name, String column, List<String> values) {
        if (!values.isEmpty()) {
            sql.append(" and ").append(column).append(" in (:").append(name).append(")");
            parameters.put(name, values);
        }
    }

    private NoticeCandidate toCandidate(ResultSet rs, int rowNum) throws SQLException {
        List<Region> regions = mapper.readValue(rs.getString("regions"), new TypeReference<>() {
        });
        List<PeriodRow> periods = mapper.readValue(rs.getString("periods"), new TypeReference<>() {
        });
        List<Applicant> applicants = mapper.readValue(rs.getString("applicants"), new TypeReference<>() {
        });
        List<AmountNote> notes = mapper.readValue(rs.getString("amount_notes"), new TypeReference<>() {
        });
        List<@Nullable String> labels = mapper.readValue(rs.getString("recruitment_groups"), new TypeReference<>() {
        });
        List<String> groups = new ArrayList<>();
        labels.forEach(label -> {
            if (label != null) {
                groups.add(label);
            }
        });
        SupplyClassification supply = new SupplyClassification(
            rs.getString("display_type"),
            rs.getString("supply_type_key"),
            rs.getString("supply_type_name"),
            rs.getString("supply_frame"));
        Publication publication = new Publication(
            rs.getObject("first_date", LocalDate.class),
            rs.getObject("notice_date", LocalDate.class),
            rs.getBoolean("corrected"),
            rs.getBoolean("canceled"));
        RegionCoverage regionCoverage = new RegionCoverage(
            regions,
            rs.getBoolean("nationwide"),
            rs.getBoolean("unknown_region"));
        Amounts amounts = new Amounts(
            rs.getObject("minimum_deposit", Long.class),
            rs.getObject("maximum_deposit", Long.class),
            rs.getObject("minimum_rent", Long.class),
            rs.getObject("maximum_rent", Long.class),
            notes,
            rs.getObject("maximum_support", Long.class));
        Recruitment recruitment = new Recruitment(
            rs.getBoolean("first_come"),
            periods.stream().map(PeriodRow::toPeriod).toList(),
            applicants,
            groups,
            amounts);
        Analysis analysis = new Analysis(
            rs.getBoolean("judgment_enabled"),
            rs.getString("processing_status"));

        return new NoticeCandidate(
            rs.getString("service_notice_id"),
            rs.getString("source_notice_version_id"),
            rs.getString("title"),
            rs.getString("agency"),
            supply,
            publication,
            regionCoverage,
            recruitment,
            analysis);
    }

    private record PeriodRow(@Nullable String startsAt, @Nullable String endsAt, String label, boolean continuous) {

        ReceiptPeriod toPeriod() {
            return new ReceiptPeriod(startsAt == null ? null : LocalDateTime.parse(startsAt),
                endsAt == null ? null : LocalDateTime.parse(endsAt), label, continuous);
        }
    }
}
