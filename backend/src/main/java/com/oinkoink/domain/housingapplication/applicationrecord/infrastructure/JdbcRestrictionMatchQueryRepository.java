package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Procedure;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.ReserveReplacementRule;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** 현재 공개된 공고 버전·차수의 조항을 읽는다. 신청에 저장된 과거 차수를 최신 안내에 재사용하지 않는다. */
@Repository
@Transactional(readOnly = true)
public class JdbcRestrictionMatchQueryRepository implements RestrictionMatchQueryRepository {
    private final JdbcClient jdbc;
    private final JsonMapper mapper;

    public JdbcRestrictionMatchQueryRepository(JdbcClient jdbc, JsonMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    /** 기록 조회가 공유하는 선택·조인. 어떤 기록을 읽을지는 where 절이 정한다. */
    private static final String SELECT_RECORDS = """
            select a.housing_application_record_id, a.current_status, a.is_completed, a.termination_reason,
                   n.service_notice_id,
                   coalesce(v.payload_json->>'title', n.title) as title, m.supply_type_name,
                   loc.province_name,
                   coalesce(v.payload_json->>'product_key', m.supply_type_key) as product,
                   m.legal_type, v.notice_date, v.notice_date_certainty,
                   v.notice_version_id, v.source_notice_version_id, r.rule_revision,
                   v.payload_json->>'schedule_pattern' as procedure,
                   c.source_apply_track_id as track, r.supporting_objects_json,
                   exists(select 1 from housing.document_submission_fact f
                     where f.housing_application_record_id=a.housing_application_record_id
                       and f.stage='REVIEW') as submitted
            from housing.housing_application_record a
            join housing.notice n on n.notice_id=a.notice_id
            join housing.notice_version v on v.notice_version_id=n.current_notice_version_id
             %s housing.notice_revision r on r.notice_version_id=v.notice_version_id
                and r.rule_revision=v.rule_revision and r.published_at is not null
            left join housing.supply_type_mapping m on m.supply_type_mapping_id=n.supply_type_mapping_id
            left join housing.housing_application_category c on c.apply_track_id=a.apply_track_id
            left join lateral (
                select case when count(distinct region.province_name)=1
                    and bool_and(coalesce(link.region_scope='REGIONAL', false))
                    then min(region.province_name) end as province_name
                from housing.recruitment_unit unit
                left join housing.recruitment_unit_region link on link.recruit_unit_id=unit.recruit_unit_id
                left join housing.region region on region.region_code=link.region_code
                 where unit.notice_version_id=v.notice_version_id and unit.rule_revision=r.rule_revision
            ) loc on true
            where a.member_id=:member and a.registration_kind='LINKED' and n.hidden_at is null
                and coalesce(v.payload_json->>'product_key', m.supply_type_key) is not null
            """;

    @Override
    public List<MatchRecord> findRecords(long memberId, Set<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return jdbc.sql(SELECT_RECORDS.formatted("join") + """
                and a.housing_application_record_id in (:ids)
                and not a.is_completed and a.termination_reason is null
            order by a.housing_application_record_id
            """).param("member", memberId).param("ids", ids)
            .query((rs, _) -> toMatchRecord(rs, false)).list();
    }

    @Override
    public List<MatchRecord> findReserveRecordsForNotice(long memberId, Set<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return jdbc.sql(SELECT_RECORDS.formatted("left join") + """
                and a.housing_application_record_id in (:ids)
                and not a.is_completed and a.termination_reason is null
                and a.current_status='RESERVE'
            order by a.housing_application_record_id
            """).param("member", memberId).param("ids", ids)
            .query((rs, _) -> toMatchRecord(rs, true)).list();
    }

    /**
     * 입주 영향 신호(380). 요청한 기록 ID와 무관하게 본인 기록 전체에서 읽는다. 당첨은 진행 중일 때만, 계약 완료는
     * 종료 목록으로 옮겼어도 읽는다(ADR 0008: 계약 완료로 옮긴 기록은 종료 사유가 없다). 사유가 있는 종료는 읽지 않는다.
     */
    @Override
    public List<MatchRecord> findMoveInSignals(long memberId) {
        return jdbc.sql(SELECT_RECORDS.formatted("join") + """
                and a.termination_reason is null
                and (a.current_status='CONTRACTED' or a.current_status='SELECTED' and not a.is_completed)
            order by a.housing_application_record_id
            """).param("member", memberId)
            .query((rs, _) -> toMatchRecord(rs, false)).list();
    }

    @Override
    public Optional<String> findProductKey(String noticeId) {
        return jdbc.sql("""
            select coalesce(v.payload_json->>'product_key', m.supply_type_key)
            from housing.notice n
            join housing.notice_version v on v.notice_version_id=n.current_notice_version_id
            left join housing.supply_type_mapping m on m.supply_type_mapping_id=n.supply_type_mapping_id
            where n.service_notice_id=:id
                and coalesce(v.payload_json->>'product_key', m.supply_type_key) is not null
            """).param("id", noticeId).query(String.class).optional();
    }

    @Override
    public Optional<MatchRecord> findNotice(String noticeId) {
        return jdbc.sql("""
            select n.service_notice_id, coalesce(v.payload_json->>'title', n.title) as title,
                   coalesce(v.payload_json->>'product_key', m.supply_type_key) as product,
                   v.notice_date, v.notice_date_certainty, v.notice_version_id, v.source_notice_version_id,
                   v.rule_revision, v.payload_json->>'schedule_pattern' as procedure,
                   r.supporting_objects_json, m.supply_type_name, null::varchar as province_name,
                   m.legal_type,
                   null::varchar as track,
                   null::varchar as current_status, false as is_completed, null::varchar as termination_reason,
                   false as submitted, null::bigint as housing_application_record_id
            from housing.notice n
            join housing.notice_version v on v.notice_version_id=n.current_notice_version_id
            join housing.notice_revision r on r.notice_version_id=v.notice_version_id
                and r.rule_revision=v.rule_revision and r.published_at is not null
            left join housing.supply_type_mapping m on m.supply_type_mapping_id=n.supply_type_mapping_id
            where n.service_notice_id=:id
              and coalesce(v.payload_json->>'product_key', m.supply_type_key) is not null
            """).param("id", noticeId).query((rs, _) -> toMatchRecord(rs, false)).optional();
    }

    @Override
    public Optional<MatchRecord> findReserveNotice(String noticeId) {
        return jdbc.sql("""
            select n.service_notice_id, coalesce(v.payload_json->>'title', n.title) as title,
                   coalesce(v.payload_json->>'product_key', m.supply_type_key) as product,
                   v.notice_date, v.notice_date_certainty, v.notice_version_id, v.source_notice_version_id,
                   r.rule_revision, v.payload_json->>'schedule_pattern' as procedure,
                   r.supporting_objects_json, m.supply_type_name, loc.province_name, m.legal_type,
                   null::varchar as track, null::varchar as current_status, false as is_completed,
                   null::varchar as termination_reason, false as submitted,
                   null::bigint as housing_application_record_id
            from housing.notice n
            join housing.notice_version v on v.notice_version_id=n.current_notice_version_id
            left join housing.notice_revision r on r.notice_version_id=v.notice_version_id
                and r.rule_revision=v.rule_revision and r.published_at is not null
            left join housing.supply_type_mapping m on m.supply_type_mapping_id=n.supply_type_mapping_id
            left join lateral (
                select case when count(distinct region.province_name)=1
                    and bool_and(coalesce(link.region_scope='REGIONAL', false))
                    then min(region.province_name) end as province_name
                from housing.recruitment_unit unit
                left join housing.recruitment_unit_region link on link.recruit_unit_id=unit.recruit_unit_id
                left join housing.region region on region.region_code=link.region_code
                where unit.notice_version_id=v.notice_version_id and unit.rule_revision=r.rule_revision
            ) loc on true
            where n.service_notice_id=:id
              and coalesce(v.payload_json->>'product_key', m.supply_type_key) is not null
            """).param("id", noticeId).query((rs, _) -> toMatchRecord(rs, true)).optional();
    }

    @Override
    public Map<String, String> findProductNames(Set<String> productKeys) {
        if (productKeys.isEmpty()) {
            return Map.of();
        }
        return jdbc.sql("""
            select supply_type_key, supply_type_name from housing.supply_type_mapping
            where supply_type_key in (:keys)
            """).param("keys", productKeys)
            .query((rs, _) -> Map.entry(rs.getString("supply_type_key"), rs.getString("supply_type_name")))
            .list().stream().collect(Collectors.toUnmodifiableMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    private MatchRecord toMatchRecord(ResultSet rs, boolean reserveForNotice) throws SQLException {
        long version = rs.getLong("notice_version_id");
        int revision = rs.getInt("rule_revision");
        boolean revisionMissing = rs.wasNull();
        String currentStatus = rs.getString("current_status");
        var record = new MultipleApplicationRule.Record(rs.getString("service_notice_id"),
            shortName(rs.getString("title"), rs.getString("province_name"), rs.getString("supply_type_name")),
            rs.getString("product"), currentStatus == null ? ApplicationStatus.UNKNOWN
                : ApplicationStatus.valueOf(currentStatus),
            rs.getBoolean("is_completed"), rs.getString("termination_reason"), rs.getBoolean("submitted"));
        if (revisionMissing) {
            return new MatchRecord(rs.getLong("housing_application_record_id"),
                rs.getString("source_notice_version_id"), 0, record, Procedure.UNKNOWN, List.of(),
                toFacts(rs, List.of()));
        }
        String track = rs.getString("track");
        List<DatedEvent> schedule = findSchedule(version, revision, track, reserveForNotice && track == null);
        JsonNode supporting = mapper.readTree(rs.getString("supporting_objects_json"));
        return new MatchRecord(rs.getLong("housing_application_record_id"), rs.getString("source_notice_version_id"),
            revision, record, procedure(rs.getString("procedure")),
            findRestrictions(version, revision, schedule, supporting), toFacts(rs, schedule));
    }

    /** 공고일은 확정(CONFIRMED)일 때만 비교에 쓴다. 접수 시작일·발표일은 일정이 FIXED 단일 날짜일 때만 값이 있다. */
    private static ReserveReplacementRule.Facts toFacts(ResultSet rs, List<DatedEvent> schedule)
        throws SQLException {
        return new ReserveReplacementRule.Facts(rs.getString("legal_type"),
            rs.getObject("notice_date", LocalDate.class), "CONFIRMED".equals(rs.getString("notice_date_certainty")),
            uniqueDate(schedule, "APPLY"), uniqueDate(schedule, "WINNER_ANNOUNCE"));
    }

    private List<SourceRestriction> findRestrictions(long version, int revision, List<DatedEvent> schedule,
        JsonNode supporting) {
        return jdbc.sql("""
            select source_duplicate_restriction_id, restriction_codes_json, same_type_supply_keys_json, payload_json
            from housing.multiple_housing_applications_restriction
            where notice_version_id=:version and rule_revision=:revision
            order by duplicate_restriction_id
            """).param("version", version).param("revision", revision).query((rs, _) -> {
                JsonNode payload = mapper.readTree(rs.getString("payload_json"));
                String restrictionId = rs.getString("source_duplicate_restriction_id");
                boolean documentEnd = hasDocumentEndRelease(payload);
                var rule = new MultipleApplicationRule.Restriction(
                    Set.copyOf(strings(mapper.readTree(rs.getString("restriction_codes_json")))),
                    strings(mapper.readTree(rs.getString("same_type_supply_keys_json"))),
                    "PASSED".equals(payload.path("validation_status").asString("")),
                    payload.path("source_conflict").asBoolean(false),
                    uniqueDate(schedule, documentEnd ? "DOC_SUBMIT" : "WINNER_ANNOUNCE", documentEnd),
                    waitlistEnd(payload, supporting, schedule),
                    findEvidence(version, revision, restrictionId), documentEnd,
                    !payload.path("region_scope").asString("").isBlank());
                return new SourceRestriction(restrictionId, rule);
            }).list();
    }

    private List<String> findEvidence(long version, int revision, String restrictionId) {
        return jdbc.sql("""
            select c.source_clause_id
            from housing.evidence_link l
            join housing.source_evidence c on c.notice_version_id=l.notice_version_id and c.clause_id=l.clause_id
            where l.notice_version_id=:version and l.rule_revision=:revision
                and l.owner_kind='duplicate_restriction' and l.source_owner_id=:restrictionId
            order by l.evidence_link_id
            """).param("version", version).param("revision", revision).param("restrictionId", restrictionId)
            .query(String.class).list().stream().filter(Objects::nonNull).distinct().toList();
    }

    private List<DatedEvent> findSchedule(long version, int revision, @Nullable String track, boolean allTracks) {
        // 공통 일정이 없으면 각 공개 신청 구분에 일정이 있는지 확인한다. 빠진 구분은 미정으로 취급한다.
        return jdbc.sql("""
            select s.event, s.date_status, s.date_value, s.end_date_value
            from housing.notice_schedule s
            left join housing.housing_application_category c on c.apply_track_id=s.apply_track_id
            where s.notice_version_id=:version and s.rule_revision=:revision
              and (:allTracks or s.apply_track_id is null or c.source_apply_track_id=:track)
            union all
            select e.event, 'TBD', null::date, null::date
            from housing.housing_application_category c
            cross join (values ('APPLY'), ('WINNER_ANNOUNCE')) e(event)
            where :allTracks and c.notice_version_id=:version and c.rule_revision=:revision
              and not exists (
                  select 1 from housing.notice_schedule s
                  where s.notice_version_id=c.notice_version_id and s.rule_revision=c.rule_revision
                    and s.event=e.event and (s.apply_track_id is null or s.apply_track_id=c.apply_track_id)
              )
            """).param("version", version).param("revision", revision).param("track", track)
            .param("allTracks", allTracks)
            .query((rs, _) -> new DatedEvent(rs.getString("event"), rs.getString("date_status"),
                rs.getObject("date_value", LocalDate.class), rs.getObject("end_date_value", LocalDate.class))).list();
    }

    /** 서로 다른 날짜나 미정 일정이 섞이면 임의의 날짜를 선택하지 않는다. */
    private static @Nullable LocalDate uniqueDate(List<DatedEvent> schedule, String event) {
        return uniqueDate(schedule, event, false);
    }

    private static @Nullable LocalDate uniqueDate(List<DatedEvent> schedule, String event, boolean useEnd) {
        Set<LocalDate> dates = new HashSet<>();
        for (var item : schedule) {
            if (!event.equals(item.event())) {
                continue;
            }
            LocalDate date = useEnd && item.endDate() != null ? item.endDate() : item.date();
            if (!"FIXED".equals(item.dateStatus()) || date == null) {
                return null;
            }
            dates.add(date);
        }
        return dates.size() == 1 ? dates.iterator().next() : null;
    }

    private static boolean hasDocumentEndRelease(JsonNode payload) {
        for (JsonNode release : payload.path("release_events")) {
            if ("DOC_SUBMITTED".equals(release.path("restriction_code").asString(""))
                && "DOC_SUBMIT_END".equals(release.path("event").asString(""))) {
                return true;
            }
        }
        return false;
    }

    private static String shortName(String title, @Nullable String province, @Nullable String supplyTypeName) {
        if (province == null || province.isBlank() || supplyTypeName == null || supplyTypeName.isBlank()) {
            return title;
        }
        return province + " " + supplyTypeName;
    }

    private static @Nullable LocalDate waitlistEnd(JsonNode restriction, JsonNode supporting,
        List<DatedEvent> schedule) {
        String methodId = restriction.path("waitlist_selection_method_id").asString("");
        if (methodId.isEmpty() || restriction.path("source_conflict").asBoolean(false)) {
            return null;
        }
        for (var method : supporting.path("selection_method")) {
            if (!methodId.equals(method.path("selection_method_id").asString(""))) {
                continue;
            }
            JsonNode validity = method.path("waitlist_validity");
            LocalDate start = uniqueDate(schedule, validity.path("start_event").asString(""));
            int value = validity.path("value").asInt(0);
            if (start == null || value <= 0) {
                return null;
            }
            return switch (validity.path("unit").asString("")) {
                case "DAYS" -> start.plusDays(value);
                case "WEEKS" -> start.plusWeeks(value);
                case "MONTHS" -> start.plusMonths(value);
                case "YEARS" -> start.plusYears(value);
                default -> null;
            };
        }
        return null;
    }

    private static Procedure procedure(@Nullable String source) {
        if (source == null) {
            return Procedure.UNKNOWN;
        }
        return switch (source) {
            case "DOCS_FIRST" -> Procedure.DOCS_FIRST;
            case "DOCS_AT_APPLY" -> Procedure.DOCS_AT_APPLY;
            case "WIN_FIRST" -> Procedure.WIN_FIRST;
            default -> Procedure.UNKNOWN;
        };
    }

    private static List<String> strings(JsonNode node) {
        List<String> values = new ArrayList<>();
        for (var value : node) {
            if (value.isString()) {
                values.add(value.asString());
            }
        }
        return List.copyOf(values);
    }

    private record DatedEvent(String event, String dateStatus, @Nullable LocalDate date,
        @Nullable LocalDate endDate) { }
}
