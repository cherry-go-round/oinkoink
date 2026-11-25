package com.oinkoink.domain.notice.search.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.schedule.domain.ReceiptPeriod;
import com.oinkoink.domain.notice.search.application.NoticeCandidate;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Analysis;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Applicant;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Publication;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.Recruitment;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.RegionCoverage;
import com.oinkoink.domain.notice.search.application.NoticeCandidate.SupplyClassification;
import com.oinkoink.domain.notice.search.application.NoticeListQueryRepository;
import com.oinkoink.domain.notice.search.application.NoticeRegionOption;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.AmountNote;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.Amounts;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.Region;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** 원본은 읽기만 한다. 각 다중 관계를 먼저 집계해 카드·금액·개수가 곱해지지 않게 한다. */
@Repository
public class JdbcNoticeListQueryRepository implements NoticeListQueryRepository {

    private static final String CURRENT_NOTICE_FROM = """
        from housing.notice n
        left join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
        """;

    private static final String REGION_AND_RECEIPT_JOINS = """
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
                'applyTrackId', coalesce(a.source_apply_track_id, ''),
                'sourceLabel', coalesce(s.payload_json->>'source_label', ''),
                'dateStatus', s.date_status,
                'hasStartTime', s.time_value is not null,
                'hasEndTime', s.end_time_value is not null,
                'continuous', coalesce(s.payload_json->>'source_label', '') ~ '(수시|상시)'
                    or coalesce(v.payload_json->>'title', n.title) ~ '(수시|상시)[[:space:]]*모집')
                order by s.schedule_item_id) periods
            from housing.notice_schedule s
            left join housing.housing_application_category a on a.apply_track_id = s.apply_track_id
            where s.notice_version_id = v.notice_version_id and s.rule_revision = v.rule_revision
                and s.event = 'APPLY'
        ) dates on true
        """;

    private static final String VISIBLE_NOTICE_WHERE = "where n.hidden_at is null\n";

    private static final String HOME_COUNT_SELECT = """
        select v.notice_date, coalesce(v.post_status = 'CANCELLED', false) canceled,
               coalesce(loc.regions, '[]') regions, coalesce(loc.nationwide, false) nationwide,
               coalesce(dates.periods, '[]') periods
        """ + CURRENT_NOTICE_FROM + REGION_AND_RECEIPT_JOINS + VISIBLE_NOTICE_WHERE;

    private static final String SELECT = """
        select n.service_notice_id, v.source_notice_version_id,
               coalesce(v.payload_json->>'title', n.title) title, n.agency,
               case when m.legal_type <> 'UNMAPPED' then m.display_type end display_type,
               m.supply_type_key, m.supply_type_name,
               coalesce(m.supply_frame, v.payload_json->>'supply_frame') supply_frame,
               history.first_date, v.notice_date,
               coalesce(v.version_no > 1 or (v.payload_json->>'is_revision')::boolean, false) corrected,
               coalesce(v.post_status = 'CANCELLED', false) canceled,
               coalesce(v.payload_json->>'title', n.title) like '%선착순%' first_come,
               coalesce(loc.regions, '[]') regions, coalesce(loc.nationwide, false) nationwide,
               coalesce(loc.unknown_region, true) unknown_region,
               coalesce(dates.periods, '[]') periods, coalesce(tracks.applicants, '[]') applicants,
               coalesce(groups.labels, '[]') recruitment_groups,
               coalesce(groups.total_units, allocations.total_units)::bigint total_units,
               money.minimum_deposit, money.maximum_deposit, money.minimum_rent, money.maximum_rent,
               coalesce(money.notes, '[]') amount_notes, support.maximum_support,
               coalesce(m.judgment_enabled, false) judgment_enabled, rev.processing_status
        """ + CURRENT_NOTICE_FROM + """
        left join housing.notice_revision rev on rev.notice_version_id = v.notice_version_id
             and rev.rule_revision = coalesce(v.rule_revision,
                 (select max(latest.rule_revision) from housing.notice_revision latest
                  where latest.notice_version_id = v.notice_version_id))
        left join housing.supply_type_mapping m on m.supply_type_mapping_id = n.supply_type_mapping_id
        left join lateral (
            select (array_agg(nv.notice_date order by nv.version_no))[1] first_date,
                   string_agg(coalesce(nv.payload_json->>'title', ''), ' ') titles
            from housing.notice_version nv where nv.notice_id = n.notice_id
        ) history on true
        """ + REGION_AND_RECEIPT_JOINS + """
        left join lateral (
            select jsonb_agg(distinct jsonb_build_object('applyTrackId', a.source_apply_track_id,
                       'code', a.applicant_type, 'label', a.source_label)) applicants
            from housing.housing_application_category a
            where a.notice_version_id = v.notice_version_id and a.rule_revision = v.rule_revision
        ) tracks on true
        left join lateral (
            select jsonb_agg(coalesce(g->>'name', g->>'source_label', g->>'recruit_group_id')) labels,
                   sum(case when jsonb_typeof(g->'total_units') = 'number'
                       then (g->>'total_units')::bigint end) total_units
            from jsonb_array_elements(coalesce(rev.supporting_objects_json->'recruit_group', '[]')) g
        ) groups on true
        left join lateral (
            select sum(shared.units) total_units from (
                select max(a.units) units from housing.supply_allocation a
                where a.notice_version_id = v.notice_version_id and a.rule_revision = v.rule_revision
                group by case when a.payload_json->>'allocation_group_id' is null
                    then 'ROW:' || a.source_supply_allocation_id
                    else 'GROUP:' || (a.payload_json->>'allocation_group_id') end
            ) shared
        ) allocations on true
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
        """ + VISIBLE_NOTICE_WHERE + """
            and (:keyword = '%%' or n.title ilike :keyword or history.titles ilike :keyword
            or loc.region_names ilike :keyword or exists (
                select 1 from housing.recruitment_unit u
                where u.notice_version_id = v.notice_version_id and u.rule_revision = v.rule_revision
                and (u.name ilike :keyword or exists (
                    select 1 from jsonb_array_elements(u.houses_json) h
                    where h->>'address' ilike :keyword or h->>'building_name' ilike :keyword))))
        """;

    private final JdbcClient jdbcClient;
    private final JsonMapper mapper = JsonMapper.builder().build();

    public JdbcNoticeListQueryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    @Override
    public List<NoticeCandidate> findNotices(NoticeSearchServiceRequest query) {
        return findCandidates(query, List.of());
    }

    private List<NoticeCandidate> findCandidates(NoticeSearchServiceRequest query, List<String> noticeIds) {
        String sql = SELECT;
        Map<String, Object> parameters = new java.util.HashMap<>();
        if (!noticeIds.isEmpty()) {
            sql += " and n.service_notice_id in (:noticeIds)";
            parameters.put("noticeIds", noticeIds);
        }
        parameters.put("keyword", "%" + query.keyword().replace("\\", "\\\\")
            .replace("%", "\\%").replace("_", "\\_") + "%");
        if (!query.agencies().isEmpty()) {
            sql += " and n.agency in (:agencies)";
            parameters.put("agencies", query.agencies());
        }
        if (!query.displayTypes().isEmpty()) {
            sql += " and m.display_type in (:displayTypes)";
            parameters.put("displayTypes", query.displayTypes());
        }
        if (!query.productKeys().isEmpty()) {
            sql += " and m.supply_type_key in (:productKeys)";
            parameters.put("productKeys", query.productKeys());
        }
        if (!query.displayTypes().isEmpty() || !query.productKeys().isEmpty()) {
            sql += " and m.legal_type <> 'UNMAPPED'";
        }
        if (!query.applicantTypes().isEmpty()) {
            sql += """
                 and exists (select 1 from housing.housing_application_category a
                     where a.notice_version_id = v.notice_version_id and a.rule_revision = v.rule_revision
                     and a.applicant_type in (:applicantTypes))
                """;
            parameters.put("applicantTypes", query.applicantTypes());
        }
        return jdbcClient.sql(sql).params(parameters).query(this::toCandidate).list();
    }

    @Override
    public List<NoticeCountCandidate> findHomeCountCandidates() {
        return jdbcClient.sql(HOME_COUNT_SELECT).query((rs, rowNum) -> new NoticeCountCandidate(
            rs.getObject("notice_date", LocalDate.class), rs.getBoolean("canceled"),
            readRegions(rs).stream().map(Region::code).toList(), rs.getBoolean("nationwide"),
            readPeriods(rs))).list();
    }

    @Override
    public Optional<NoticeCandidate> findNotice(String noticeId) {
        return jdbcClient.sql(SELECT + " and n.service_notice_id = :noticeId")
            .param("keyword", "%%")
            .param("noticeId", noticeId)
            .query(this::toCandidate)
            .optional();
    }

    @Override
    public List<NoticeCandidate> findNoticesByIds(List<String> noticeIds, NoticeSearchServiceRequest query) {
        if (noticeIds.isEmpty()) {
            return List.of();
        }
        return findCandidates(query, noticeIds);
    }

    @Override
    public List<NoticeRegionOption> findRegions() {
        return jdbcClient.sql("""
                select region_code, province_code, parent_code, province_name, district_name
                from housing.region order by region_code
                """)
            .query((rs, _) -> new NoticeRegionOption(rs.getString("region_code"), rs.getString("province_code"),
                rs.getString("parent_code"), rs.getString("province_name"), rs.getString("district_name"))).list();
    }

    @Override
    public List<String> findRegionCodes(List<String> names) {
        if (names.isEmpty() || names.stream().allMatch(name -> name.matches("[0-9]{5}|ALL"))) {
            return names;
        }
        List<RegionAlias> aliases = jdbcClient.sql("""
                select r.region_code, a.name from housing.region r
                cross join lateral unnest(r.aliases) a(name)
                """)
            .query((rs, _) -> new RegionAlias(rs.getString("region_code"), rs.getString("name"))).list();
        Set<String> codes = new LinkedHashSet<>();
        for (String name : names) {
            String normalized = name.strip().replaceAll("\\s+", " ");
            List<String> exact = aliases.stream().filter(alias -> alias.name().equals(normalized))
                .map(RegionAlias::code).distinct().toList();
            List<String> matches = exact.isEmpty() ? aliases.stream()
                .filter(alias -> alias.name().startsWith(normalized + " "))
                .map(RegionAlias::code).distinct().toList() : exact;
            if (normalized.isBlank() || matches.isEmpty()) {
                throw new InvalidNoticeFilterException();
            }
            codes.addAll(matches);
        }
        return List.copyOf(codes);
    }

    private record RegionAlias(String code, String name) {
    }

    private List<Region> readRegions(ResultSet rs) throws SQLException {
        return mapper.readValue(rs.getString("regions"), new TypeReference<>() { });
    }

    private List<ReceiptPeriod> readPeriods(ResultSet rs) throws SQLException {
        List<PeriodRow> periods = mapper.readValue(rs.getString("periods"), new TypeReference<>() { });
        return periods.stream().map(PeriodRow::toPeriod).toList();
    }

    private NoticeCandidate toCandidate(ResultSet rs, int rowNum) throws SQLException {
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
            readRegions(rs),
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
            readPeriods(rs),
            applicants,
            groups,
            amounts,
            rs.getObject("total_units", Long.class));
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

    private record PeriodRow(
        @Nullable String startsAt,
        @Nullable String endsAt,
        String label,
        boolean continuous,
        String applyTrackId,
        String sourceLabel,
        @Nullable String dateStatus,
        boolean hasStartTime,
        boolean hasEndTime) {

        ReceiptPeriod toPeriod() {
            LocalDateTime end = endsAt == null ? null : LocalDateTime.parse(endsAt);
            if (end != null && !hasEndTime) {
                end = end.plusSeconds(1);
            }
            return new ReceiptPeriod(startsAt == null ? null : LocalDateTime.parse(startsAt),
                end, label, continuous,
                new ReceiptPeriod.Source(applyTrackId, sourceLabel, dateStatus, hasStartTime, hasEndTime));
        }
    }
}
