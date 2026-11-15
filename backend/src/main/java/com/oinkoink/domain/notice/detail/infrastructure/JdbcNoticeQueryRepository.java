package com.oinkoink.domain.notice.detail.infrastructure;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.domain.ConversionDirection;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.Limit;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.LimitKind;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.Rounding;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.RoundingPolicy;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.Target;
import com.oinkoink.domain.notice.detail.domain.DepositConversionRule.TargetKind;
import com.oinkoink.domain.notice.detail.domain.JeonseTable;
import com.oinkoink.domain.notice.schedule.domain.ScheduleAppliesIf;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * {@link NoticeQueryRepository}의 SQL 구현(-299). 일반 컬럼에 없는 계약 칸은 각 행 {@code payload_json}과
 * 차수의 {@code supporting_objects_json}에서 읽어 계약 record로 옮긴다. 쓰지 않는다(backend 계정은 SELECT만).
 */
@Repository
@Transactional(readOnly = true)
public class JdbcNoticeQueryRepository implements NoticeQueryRepository {

    /** 화면에 보이는 기준표(명세 A17). 판정용 소득·자산 기준표는 Java가 읽지 않는다 */
    private static final Set<String> DISPLAY_TABLE_KINDS = Set.of("SUPPORT_LIMIT", "SELF_PAYMENT",
        "LEASE_INTEREST_RATE");

    /** 순위 규칙 선택지에 지역 이름을 붙일 때 읽는 거주지 사실(-672) */
    private static final Set<String> RESIDENCE_FACTS = Set.of("residence_sido", "residence_sigungu");

    private static final String VERSION_SELECT = """
        select n.notice_id, n.service_notice_id, n.source_url,
               nv.notice_version_id, nv.source_notice_version_id, nv.version_no,
               nv.notice_date, nv.rule_revision, nv.collect_status, nv.post_status, m.supply_frame,
               coalesce((nv.payload_json->>'is_revision')::boolean, false) as is_revision,
               (select r.processing_status from housing.notice_revision r
                where r.notice_version_id = nv.notice_version_id
                order by (r.rule_revision = nv.rule_revision) desc nulls last, r.rule_revision desc
                limit 1) as processing_status
        from housing.notice_version nv
        join housing.notice n on n.notice_id = nv.notice_id
        left join housing.supply_type_mapping m on m.supply_type_mapping_id = n.supply_type_mapping_id
        """;

    @Override
    public List<JeonseTable> findJeonseTables(long versionId, int revision) {
        List<JeonseTable> tables = new ArrayList<>();
        for (JsonNode table : readSupportingObjects(versionId, revision).path("lookup_table")) {
            if (!DISPLAY_TABLE_KINDS.contains(text(table, "table_kind", ""))) {
                continue;
            }
            List<JeonseTable.Axis> axes = new ArrayList<>();
            for (JsonNode axis : table.path("axes")) {
                axes.add(new JeonseTable.Axis(text(axis, "name", ""),
                    mapper.convertValue(axis.path("values"), new TypeReference<>() { })));
            }
            tables.add(new JeonseTable(text(table, "table_kind", ""),
                text(table, "natural_key", ""), axes,
                mapper.convertValue(table.path("cells"), new TypeReference<>() { }),
                text(table, "unit", ""),
                mapper.convertValue(table.path("evidence_clause_ids"), new TypeReference<>() { })));
        }
        return List.copyOf(tables);
    }

    @Override
    public List<RentCondition> findJeonseRentConditions(long versionId, int revision, String region) {
        return jdbcClient.sql("""
                select t.source_rent_condition_id, u.source_recruit_unit_id, c.source_apply_track_id,
                       t.source_house_id, t.payload_json
                from housing.rental_terms t
                left join housing.recruitment_unit u on u.recruit_unit_id = t.recruit_unit_id
                left join housing.housing_application_category c on c.apply_track_id = t.apply_track_id
                where t.notice_version_id = :versionId and t.rule_revision = :revision
                  and (t.payload_json->>'attach_kind' = 'NOTICE' or split_part(u.natural_key, '|', 1) = :region)
                order by t.rent_condition_id
                """)
            .param("versionId", versionId).param("revision", revision).param("region", region)
            .query((rs, _) -> toRentCondition(rs)).list();
    }

    @Override
    public Optional<String> findJeonseTrackKey(long versionId, int revision, String trackId) {
        return jdbcClient.sql("""
                select natural_key from housing.housing_application_category
                where notice_version_id = :versionId and rule_revision = :revision
                  and source_apply_track_id = :trackId
                """).param("versionId", versionId).param("revision", revision).param("trackId", trackId)
            .query(String.class).optional();
    }

    @Override
    public int countJeonseEvidence(long versionId, int revision, String rentId, List<String> tableIds) {
        Set<String> ids = new java.util.HashSet<>(tableIds);
        ids.addAll(jdbcClient.sql("""
                select s.source_clause_id from housing.evidence_link e
                join housing.source_evidence s on s.clause_id = e.clause_id
                where e.notice_version_id = :versionId and e.rule_revision = :revision
                  and e.owner_kind = 'rent_condition' and e.source_owner_id = :rentId
                """).param("versionId", versionId).param("revision", revision).param("rentId", rentId)
            .query((rs, _) -> Objects.requireNonNull(rs.getString("source_clause_id"))).list());
        return ids.size();
    }

    private final JdbcClient jdbcClient;

    private final JsonMapper mapper = JsonMapper.builder().build();

    public JdbcNoticeQueryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 현재 버전 고르기는 {@link JdbcNoticeTrackQueryRepository#findCurrentVersion}과 같다.
     */
    @Override
    public Optional<NoticeVersion> findCurrentVersion(String noticeId) {
        return jdbcClient.sql(VERSION_SELECT + """
                where n.service_notice_id = :noticeId and n.hidden_at is null
                order by (nv.notice_version_id = n.current_notice_version_id) desc, nv.version_no desc
                limit 1
                """)
            .param("noticeId", noticeId)
            .query((rs, _) -> toVersion(rs))
            .optional();
    }

    @Override
    public Optional<NoticeVersion> findVersion(long noticeVersionId) {
        return jdbcClient.sql(VERSION_SELECT + "where nv.notice_version_id = :noticeVersionId")
            .param("noticeVersionId", noticeVersionId)
            .query((rs, _) -> toVersion(rs))
            .optional();
    }

    @Override
    public Optional<String> findNoticeFileId(long noticeVersionId) {
        return jdbcClient.sql("""
                select source_document_id
                from housing.notice_document
                where notice_version_id = :noticeVersionId
                    and document_kind = 'NOTICE' and s3_key is not null
                    and (file_format = 'PDF'
                        or (file_format in ('HWP', 'HWPX')
                            and coalesce(payload_json ->> 'converted_s3_key', '') <> ''))
                order by case when file_format = 'PDF' then 0 else 1 end, document_id
                limit 1
                """)
            .param("noticeVersionId", noticeVersionId)
            .query(String.class)
            .optional();
    }

    @Override
    public List<RecruitUnit> findRecruitUnits(long noticeVersionId, int ruleRevision) {
        return jdbcClient.sql("""
                select u.source_recruit_unit_id, u.name, u.unit_kind, u.houses_json, u.payload_json,
                       c.complex_order
                from housing.recruitment_unit u
                left join housing.recruitment_unit_complex_link l on l.recruit_unit_id = u.recruit_unit_id
                left join housing.notice_complex c
                    on c.notice_complex_id = l.notice_complex_id and c.notice_version_id = u.notice_version_id
                where u.notice_version_id = :noticeVersionId and u.rule_revision = :ruleRevision
                order by u.recruit_unit_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, _) -> {
                JsonNode payload = readJson(rs.getString("payload_json"));
                List<House> houses = new ArrayList<>();
                for (JsonNode house : readJson(rs.getString("houses_json"))) {
                    houses.add(new House(
                        text(house, "house_id", ""),
                        text(house, "address", ""),
                        text(house, "building_name"),
                        text(house, "dong"),
                        text(house, "ho"),
                        decimal(house, "exclusive_area_m2")));
                }
                return new RecruitUnit(
                    rs.getString("source_recruit_unit_id"),
                    rs.getString("name"),
                    rs.getString("unit_kind"),
                    text(payload, "recruit_group_id"),
                    new Address(text(payload, "sido"), text(payload, "sigungu"), text(payload, "gu")),
                    houses,
                    rs.getObject("complex_order", Integer.class));
            })
            .list();
    }

    @Override
    public Map<String, String> findRecruitUnitKeys(long noticeVersionId, int ruleRevision) {
        Map<String, String> keys = new LinkedHashMap<>();
        jdbcClient.sql("""
                select source_recruit_unit_id, natural_key
                from housing.recruitment_unit
                where notice_version_id = :noticeVersionId and rule_revision = :ruleRevision
                order by recruit_unit_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, _) -> Map.entry(rs.getString("source_recruit_unit_id"), rs.getString("natural_key")))
            .list()
            .forEach(entry -> keys.put(entry.getKey(), entry.getValue()));
        return keys;
    }

    @Override
    public List<Allocation> findAllocations(long noticeVersionId, int ruleRevision) {
        return jdbcClient.sql("""
                select c.source_apply_track_id, u.source_recruit_unit_id, a.house_type, a.units,
                       a.payload_json->>'allocation_group_id' as allocation_group_id
                from housing.supply_allocation a
                join housing.housing_application_category c on c.apply_track_id = a.apply_track_id
                left join housing.recruitment_unit u on u.recruit_unit_id = a.recruit_unit_id
                where a.notice_version_id = :noticeVersionId and a.rule_revision = :ruleRevision
                order by a.supply_allocation_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, _) -> new Allocation(
                rs.getString("source_apply_track_id"),
                rs.getString("source_recruit_unit_id"),
                rs.getString("house_type"),
                rs.getInt("units"),
                rs.getString("allocation_group_id")))
            .list();
    }

    @Override
    public List<AllocationHouseTypeKey> findAllocationHouseTypeKeys(long noticeVersionId, int ruleRevision) {
        return jdbcClient.sql("""
                select u.source_recruit_unit_id, a.house_type, min(l.house_type_key) as house_type_key
                from housing.supply_allocation a
                join housing.house_type_complex_link l on l.supply_allocation_id = a.supply_allocation_id
                left join housing.recruitment_unit u on u.recruit_unit_id = a.recruit_unit_id
                where a.notice_version_id = :noticeVersionId and a.rule_revision = :ruleRevision
                group by a.supply_allocation_id, u.source_recruit_unit_id, a.house_type
                having count(distinct l.house_type_key) = 1
                order by a.supply_allocation_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, _) -> new AllocationHouseTypeKey(
                rs.getString("source_recruit_unit_id"),
                rs.getString("house_type"),
                rs.getString("house_type_key")))
            .list();
    }

    @Override
    public Map<String, Map<Integer, String>> findRentHouseTypeKeys(long noticeVersionId, int ruleRevision) {
        record RentKey(String rentConditionId, int complexOrder, String houseTypeKey) {
        }

        Map<String, Map<Integer, String>> keys = new LinkedHashMap<>();
        jdbcClient.sql("""
                select t.source_rent_condition_id, c.complex_order, l.house_type_key
                from housing.rental_terms t
                join housing.house_type_complex_link l on l.rent_condition_id = t.rent_condition_id
                join housing.notice_complex c on c.notice_complex_id = l.notice_complex_id
                where t.notice_version_id = :noticeVersionId and t.rule_revision = :ruleRevision
                order by t.rent_condition_id, c.complex_order
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, _) -> new RentKey(
                rs.getString("source_rent_condition_id"),
                rs.getInt("complex_order"),
                rs.getString("house_type_key")))
            .list()
            .forEach(row -> keys.computeIfAbsent(row.rentConditionId(), _ -> new LinkedHashMap<>())
                .put(row.complexOrder(), row.houseTypeKey()));
        return keys;
    }

    @Override
    public List<ScheduleItem> findSchedule(long noticeVersionId, int ruleRevision) {
        return jdbcClient.sql("""
                select s.source_schedule_item_id, s.event, c.source_apply_track_id, s.date_status,
                       s.date_value, s.time_value, s.end_date_value, s.end_time_value, s.payload_json
                from housing.notice_schedule s
                left join housing.housing_application_category c on c.apply_track_id = s.apply_track_id
                where s.notice_version_id = :noticeVersionId and s.rule_revision = :ruleRevision
                order by (s.payload_json->>'source_order')::int nulls last, s.schedule_item_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, _) -> {
                JsonNode payload = readJson(rs.getString("payload_json"));
                // 추출은 날짜를 쓴 일정의 원문을 ""로 둔다
                String sourceText = text(payload, "source_text");
                return new ScheduleItem(
                    rs.getString("source_schedule_item_id"),
                    rs.getString("event"),
                    rs.getString("source_apply_track_id"),
                    text(payload, "recruit_group_id"),
                    rs.getString("date_status"),
                    rs.getObject("date_value", LocalDate.class),
                    rs.getObject("time_value", LocalTime.class),
                    rs.getObject("end_date_value", LocalDate.class),
                    rs.getObject("end_time_value", LocalTime.class),
                    text(payload, "source_label", ""),
                    sourceText == null || sourceText.isBlank() ? null : sourceText,
                    ScheduleAppliesIf.parse(text(payload, "applies_if_key")));
            })
            .list();
    }

    @Override
    public List<RentCondition> findRentConditions(long noticeVersionId, int ruleRevision) {
        return jdbcClient.sql("""
                select t.source_rent_condition_id, u.source_recruit_unit_id, c.source_apply_track_id,
                       t.source_house_id, t.payload_json
                from housing.rental_terms t
                left join housing.recruitment_unit u on u.recruit_unit_id = t.recruit_unit_id
                left join housing.housing_application_category c on c.apply_track_id = t.apply_track_id
                where t.notice_version_id = :noticeVersionId and t.rule_revision = :ruleRevision
                order by t.rent_condition_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, _) -> toRentCondition(rs))
            .list();
    }

    @Override
    public List<DepositConversionRule> findConversionRules(
        long noticeVersionId, int ruleRevision) {
        List<DepositConversionRule> result = new ArrayList<>();
        for (JsonNode rule : readSupportingObjects(noticeVersionId, ruleRevision).path("conversion_rule")) {
            result.add(toConversionRule(rule));
        }
        return result;
    }

    /** JSON의 고정 코드를 조회 경계에서 해석한 뒤 타입이 정해진 도메인 값으로 전달한다. */
    static DepositConversionRule toConversionRule(JsonNode rule) {
        Target target = readConversionTarget(rule.path("applies_to"));
        ConversionDirection direction = readEnum(rule.path("direction"), ConversionDirection.UNSUPPORTED);
        Limit limit = readConversionLimit(rule.path("limit"));
        Rounding rounding = readRounding(rule);
        JsonNode rate = rule.path("annual_rate");
        BigDecimal annualRate = rate.isNumber() ? new BigDecimal(rate.toString()) : null;
        JsonNode restriction = rule.path("target_restriction");
        boolean restricted = !restriction.isMissingNode() && !restriction.isNull();

        return new DepositConversionRule(
            text(rule, "conversion_rule_id", ""),
            target,
            text(rule, "applies_if_key", "ALL"),
            direction,
            annualRate,
            whole(rule, "step_amount"),
            limit,
            whole(rule, "rent_floor"),
            restricted,
            text(rule, "formula_text"),
            rounding,
            strings(rule.path("evidence_clause_ids")));
    }

    private static Target readConversionTarget(JsonNode target) {
        TargetKind kind = readEnum(target.path("kind"), TargetKind.UNSUPPORTED);
        return new Target(kind, text(target, "ref", ""));
    }

    /** 규정 부재와 규정은 있지만 종류·값이 미확인인 경우를 구별한다. */
    private static @Nullable Limit readConversionLimit(JsonNode limit) {
        if (limit.isMissingNode() || limit.isNull()) {
            return null;
        }
        LimitKind kind = readEnum(limit.path("kind"), LimitKind.UNSUPPORTED);
        JsonNode value = limit.path("value");
        String source = value.isNumber() ? value.toString() : text(limit, "value", "");
        return Limit.fromRaw(kind, source);
    }

    private static <E extends Enum<E>> E readEnum(JsonNode value, E fallback) {
        if (value.isString()) {
            for (E candidate : fallback.getDeclaringClass().getEnumConstants()) {
                if (candidate.name().equals(value.asString())) {
                    return candidate;
                }
            }
        }
        return fallback;
    }

    private static Rounding readRounding(JsonNode rule) {
        JsonNode value = rule.path("rounding");
        String source = text(rule, "rounding", "FLOOR_WON");
        if (!value.isString() || source.isBlank() || "NOT_STATED".equals(source)) {
            return new Rounding("FLOOR_WON", RoundingPolicy.FLOOR_WON);
        }
        return new Rounding(source, readEnum(value, RoundingPolicy.UNSUPPORTED));
    }

    @Override
    public SupportingObjects findSupportingObjects(long noticeVersionId, int ruleRevision) {
        JsonNode objects = readSupportingObjects(noticeVersionId, ruleRevision);
        List<RecruitGroup> groups = new ArrayList<>();
        for (JsonNode group : objects.path("recruit_group")) {
            groups.add(new RecruitGroup(text(group, "recruit_group_id", ""), text(group, "name", "")));
        }
        List<LookupTable> tables = new ArrayList<>();
        for (JsonNode table : objects.path("lookup_table")) {
            if (DISPLAY_TABLE_KINDS.contains(text(table, "table_kind", ""))) {
                tables.add(toLookupTable(table));
            }
        }
        List<ConversionTarget> targets = new ArrayList<>();
        for (JsonNode rule : objects.path("conversion_rule")) {
            JsonNode appliesTo = rule.path("applies_to");
            targets.add(new ConversionTarget(text(appliesTo, "kind", ""), text(appliesTo, "ref", "")));
        }
        return new SupportingObjects(groups, tables, targets);
    }

    @Override
    public List<SelectionMethod> findSelectionMethods(long noticeVersionId, int ruleRevision) {
        List<SelectionMethod> methods = new ArrayList<>();
        for (JsonNode method : readSupportingObjects(noticeVersionId, ruleRevision).path("selection_method")) {
            methods.add(new SelectionMethod(
                text(method, "apply_track_id", ""),
                strings(method.path("steps")),
                text(method, "tie_breaker"),
                decimal(method, "priority_ratio"),
                text(method, "shortfall_transfer_track_id"),
                waitlistValidity(method.path("waitlist_validity")),
                strings(method.path("evidence_clause_ids"))));
        }
        return methods;
    }

    @Override
    public List<RankRule> findRankRules(long noticeVersionId, int ruleRevision) {
        return jdbcClient.sql("""
                select c.source_apply_track_id, (r.payload_json->'effect'->>'value')::numeric::int as rank,
                       r.source_rule_id, r.natural_key, r.payload_json->>'topic_code' as topic_code,
                       r.payload_json->>'source_label' as source_label,
                       r.payload_json->>'subject_label' as subject_label,
                       r.condition_json::text as condition_json
                from housing.assessment_rule r
                left join housing.housing_application_category c on c.apply_track_id = r.apply_track_id
                where r.notice_version_id = :noticeVersionId and r.rule_revision = :ruleRevision
                    and r.payload_json->'effect'->>'kind' = 'ASSIGN_RANK'
                    and jsonb_typeof(r.payload_json->'effect'->'value') = 'number'
                order by (r.payload_json->>'source_order')::int nulls last, r.rule_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query((rs, _) -> {
                ResidenceCondition residence = readResidence(rs.getString("condition_json"));
                return new RankRule(
                    rs.getString("source_apply_track_id"),
                    rs.getInt("rank"),
                    rs.getString("source_rule_id"),
                    itemCode(rs.getString("topic_code"), rs.getString("natural_key")),
                    Objects.requireNonNullElse(rs.getString("source_label"), ""),
                    rs.getString("subject_label"),
                    List.copyOf(residence.regions),
                    residence.excluded);
            })
            .list();
    }

    /** 거주지 조건의 지역 이름(원문 순서, 중복 없음)과 {@code not} 안에 거주지 조건이 있는지. 조건식을 읽으며 채운다. */
    private static final class ResidenceCondition {
        private final Set<String> regions = new LinkedHashSet<>();
        private boolean excluded;
    }

    private ResidenceCondition readResidence(@Nullable String conditionJson) {
        ResidenceCondition residence = new ResidenceCondition();
        if (conditionJson != null) {
            collectResidence(readJson(conditionJson), false, residence);
        }
        return residence;
    }

    /**
     * 조건식을 내려가며 {@code residence_sido}·{@code residence_sigungu}의 {@code in}({@code set})·{@code eq}({@code value})
     * 지역 이름을 모은다. {@code all}·{@code any}는 안을 그대로, {@code not} 안은 제외로 본다.
     */
    private static void collectResidence(JsonNode node, boolean negated, ResidenceCondition residence) {
        if (node.isArray()) {
            node.forEach(child -> collectResidence(child, negated, residence));
            return;
        }
        if (!node.isObject()) {
            return;
        }
        collectResidence(node.path("all"), negated, residence);
        collectResidence(node.path("any"), negated, residence);
        collectResidence(node.path("not"), !negated, residence);
        for (String operator : List.of("in", "eq")) {
            if (!RESIDENCE_FACTS.contains(node.path(operator).path("user").asString(""))) {
                continue;
            }
            if (negated) {
                residence.excluded = true;
                continue;
            }
            JsonNode values = operator.equals("in") ? node.path("set") : node.path("value");
            if (values.isString()) {
                residence.regions.add(values.asString());
            }
            values.forEach(value -> {
                if (value.isString()) {
                    residence.regions.add(value.asString());
                }
            });
        }
    }

    /**
     * 판정 엔진 {@code display._find_topic_code}와 같은 규칙. 칸이 생기기 전(-352)에 적재한 규칙은 {@code topic_code}가
     * 없어 {@code natural_key}의 마지막 조각을 쓴다.
     */
    private static String itemCode(@Nullable String topicCode, String naturalKey) {
        if (topicCode != null && !topicCode.isBlank()) {
            return topicCode;
        }
        if (naturalKey.startsWith("UNSUPPORTED|")) {
            return "OTHER_UNSUPPORTED";
        }
        return naturalKey.substring(naturalKey.lastIndexOf('|') + 1);
    }

    @Override
    public Map<String, Integer> countEvidence(long noticeVersionId, int ruleRevision, String ownerKind) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        jdbcClient.sql("""
                select source_owner_id, count(*) as evidence_count
                from housing.evidence_link
                where notice_version_id = :noticeVersionId and rule_revision = :ruleRevision
                    and owner_kind = :ownerKind
                group by source_owner_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .param("ownerKind", ownerKind)
            .query((rs, _) -> counts.put(rs.getString("source_owner_id"), rs.getInt("evidence_count")))
            .list();
        return counts;
    }

    private static NoticeVersion toVersion(ResultSet rs) throws SQLException {
        return new NoticeVersion(
            rs.getLong("notice_id"),
            rs.getString("service_notice_id"),
            rs.getString("source_url"),
            rs.getLong("notice_version_id"),
            rs.getString("source_notice_version_id"),
            rs.getInt("version_no"),
            rs.getObject("notice_date", LocalDate.class),
            rs.getObject("rule_revision", Integer.class),
            rs.getString("collect_status"),
            rs.getString("post_status"),
            rs.getString("processing_status"),
            rs.getString("supply_frame"),
            rs.getBoolean("is_revision"));
    }

    private RentCondition toRentCondition(ResultSet rs) throws SQLException {
        JsonNode payload = readJson(rs.getString("payload_json"));
        RentAttachment attachment = new RentAttachment(
            text(payload, "attach_kind", ""),
            rs.getString("source_recruit_unit_id"),
            text(payload, "house_type"),
            rs.getString("source_house_id"),
            rs.getString("source_apply_track_id"));
        RentAmounts amounts = new RentAmounts(
            text(payload, "rent_structure", ""),
            text(payload, "value_status", ""),
            decimal(payload, "exclusive_area_m2"),
            whole(payload, "deposit"),
            whole(payload, "monthly_rent"),
            depositBreakdown(payload.path("deposit_breakdown")),
            whole(payload, "max_conversion_deposit"),
            whole(payload, "max_conversion_rent"),
            whole(payload, "min_conversion_deposit"),
            whole(payload, "min_conversion_rent"),
            whole(payload, "installment_initial"),
            marketRateRatio(payload.path("market_rate_ratio")),
            leaseTerm(payload.path("lease_term")));
        return new RentCondition(
            rs.getString("source_rent_condition_id"),
            attachment,
            text(payload, "applies_if_key", "ALL"),
            amounts,
            LocalDate.parse(text(payload, "amount_basis_date", "")),
            text(payload, "amount_basis_note"));
    }

    private LookupTable toLookupTable(JsonNode table) {
        List<LookupAxis> axes = new ArrayList<>();
        for (JsonNode axis : table.path("axes")) {
            axes.add(new LookupAxis(text(axis, "name", ""),
                mapper.convertValue(axis.path("values"), new TypeReference<>() {
                })));
        }
        return new LookupTable(
            text(table, "lookup_table_id", ""),
            text(table, "table_kind", ""),
            text(table, "source_label", ""),
            axes,
            mapper.convertValue(table.path("cells"), new TypeReference<>() {
            }),
            text(table, "unit", ""),
            table.path("evidence_clause_ids").size());
    }

    /**
     * 차수의 보조 객체 묶음. 차수 행이 없으면 빈 객체다.
     */
    private JsonNode readSupportingObjects(long noticeVersionId, int ruleRevision) {
        return jdbcClient.sql("""
                select supporting_objects_json
                from housing.notice_revision
                where notice_version_id = :noticeVersionId and rule_revision = :ruleRevision
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .query(String.class)
            .optional()
            .map(this::readJson)
            .orElseGet(() -> readJson("{}"));
    }

    private static List<String> strings(JsonNode array) {
        List<String> values = new ArrayList<>();
        for (JsonNode value : array) {
            values.add(value.asString());
        }
        return values;
    }

    private static @Nullable WaitlistValidity waitlistValidity(JsonNode node) {
        if (node.path("no_limit").asBoolean(false)) {
            return new WaitlistValidity(null, null, null, true);
        }
        Integer value = integer(node, "value");
        String unit = text(node, "unit");
        String startEvent = text(node, "start_event");
        return value == null || unit == null || startEvent == null
            ? null
            : new WaitlistValidity(value, unit, startEvent, false);
    }

    private static @Nullable DepositBreakdown depositBreakdown(JsonNode node) {
        Long downPayment = whole(node, "down_payment");
        Long balance = whole(node, "balance");
        return downPayment == null || balance == null ? null : new DepositBreakdown(downPayment, balance);
    }

    private static @Nullable MarketRateRatio marketRateRatio(JsonNode node) {
        Double min = decimal(node, "min");
        Double max = decimal(node, "max");
        return min == null || max == null ? null : new MarketRateRatio(min, max, text(node, "source_text", ""));
    }

    private static @Nullable LeaseTerm leaseTerm(JsonNode node) {
        if (!node.isObject()) {
            return null;
        }
        return new LeaseTerm(integer(node, "initial_years"), integer(node, "renewals"), integer(node, "max_years"),
            text(node, "note"));
    }

    private JsonNode readJson(String json) {
        return mapper.readTree(json);
    }

    private static @Nullable String text(JsonNode node, String name) {
        JsonNode value = node.path(name);
        return value.isString() ? value.asString() : null;
    }

    private static String text(JsonNode node, String name, String fallback) {
        String value = text(node, name);
        return value == null ? fallback : value;
    }

    private static @Nullable Long whole(JsonNode node, String name) {
        JsonNode value = node.path(name);
        return value.isNumber() ? value.asLong() : null;
    }

    private static @Nullable Integer integer(JsonNode node, String name) {
        JsonNode value = node.path(name);
        return value.isNumber() ? value.asInt() : null;
    }

    private static @Nullable Double decimal(JsonNode node, String name) {
        JsonNode value = node.path(name);
        return value.isNumber() ? value.asDouble() : null;
    }
}
