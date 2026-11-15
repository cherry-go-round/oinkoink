package com.oinkoink.domain.notice.document.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * {@link NoticeEvidenceQueryRepository}의 SQL 구현(-301). 문서 이름·라벨은 {@code notice_document.payload_json}, 조항 위치는
 * {@code source_evidence.locator_json}에서 계약 record로 옮긴다. 쓰지 않는다.
 */
@Repository
@Transactional(readOnly = true)
public class JdbcNoticeEvidenceQueryRepository implements NoticeEvidenceQueryRepository {

    private static final String FILE_COLUMNS = """
        d.source_document_id, d.document_kind, d.file_format, d.s3_key, d.source_url, d.payload_json
        """;

    private final JdbcClient jdbcClient;
    private final JsonMapper mapper = JsonMapper.builder().build();

    public JdbcNoticeEvidenceQueryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    @Override
    public List<NoticeFile> findFiles(long noticeVersionId) {
        return jdbcClient.sql("select " + FILE_COLUMNS + """
                from housing.notice_document d
                where d.notice_version_id = :noticeVersionId
                  and coalesce(d.payload_json->>'source_category_label', '') <> '평면도'
                order by d.document_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .query((rs, _) -> toFile(rs))
            .list();
    }

    @Override
    public List<NoticeFloorPlan> findFloorPlans(long noticeVersionId) {
        return jdbcClient.sql("""
                select d.source_document_id, d.s3_key, d.source_url,
                       d.payload_json->>'source_label' file_name,
                       d.payload_json->>'house_type' house_type,
                       d.payload_json->>'complex_name' complex_name,
                       d.payload_json->>'house_type_key' house_type_key,
                       (select min(c.complex_order) from housing.notice_complex c
                         where c.notice_version_id = d.notice_version_id
                           and c.name = d.payload_json->>'complex_name'
                        having count(*) = 1) complex_order
                from housing.notice_document d
                where d.notice_version_id = :noticeVersionId
                  and d.payload_json->>'source_category_label' = '평면도'
                order by complex_name nulls first, house_type nulls last, d.source_document_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .query((rs, _) -> new NoticeFloorPlan(
                rs.getString("source_document_id"),
                Objects.requireNonNullElse(rs.getString("file_name"), "평면도"),
                rs.getString("s3_key"),
                rs.getString("source_url"),
                rs.getString("house_type"),
                rs.getString("complex_name"),
                rs.getObject("complex_order", Integer.class),
                rs.getString("house_type_key")))
            .list();
    }

    @Override
    public Optional<NoticeFile> findFile(String fileId) {
        return jdbcClient.sql("select " + FILE_COLUMNS + """
                from housing.notice_document d
                where d.source_document_id = :fileId
                order by d.document_id desc
                limit 1
                """)
            .param("fileId", fileId)
            .query((rs, _) -> toFile(rs))
            .optional();
    }

    @Override
    public List<EvidenceClause> findClauses(long noticeVersionId, List<String> clauseIds) {
        if (clauseIds.isEmpty()) {
            return List.of();
        }
        Map<String, EvidenceClause> found = jdbcClient.sql("select " + FILE_COLUMNS + """
                    , c.source_clause_id, c.locator_json, c.source_text, c.payload_json as clause_payload
                from housing.source_evidence c
                join housing.notice_document d on d.document_id = c.document_id
                where c.notice_version_id = :noticeVersionId and c.source_clause_id in (:clauseIds)
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("clauseIds", clauseIds)
            .query((rs, _) -> toClause(rs))
            .list()
            .stream()
            .collect(Collectors.toMap(EvidenceClause::clauseId, Function.identity(), (first, _) -> first));
        return clauseIds.stream().distinct().map(found::get).filter(Objects::nonNull).toList();
    }

    @Override
    public List<String> findOwnerClauseIds(long noticeVersionId, int ruleRevision, String ownerKind,
        String ownerId) {
        return jdbcClient.sql("""
                select c.source_clause_id
                from housing.evidence_link l
                join housing.source_evidence c on c.clause_id = l.clause_id
                where l.notice_version_id = :noticeVersionId and l.rule_revision = :ruleRevision
                    and l.owner_kind = :ownerKind and l.source_owner_id = :ownerId
                order by l.evidence_link_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("ruleRevision", ruleRevision)
            .param("ownerKind", ownerKind)
            .param("ownerId", ownerId)
            .query((rs, _) -> rs.getString("source_clause_id"))
            .list();
    }

    @Override
    public Map<String, Integer> countTableRows(long noticeVersionId, Collection<String> tableClauseIds) {
        if (tableClauseIds.isEmpty()) {
            return Map.of();
        }
        return jdbcClient.sql("""
                select regexp_replace(c.source_clause_id, '-r[0-9]+$', '') as table_id,
                    count(distinct c.source_clause_id) as row_count
                from housing.source_evidence c
                where c.notice_version_id = :noticeVersionId and c.source_clause_id ~ '-r[0-9]+$'
                    and regexp_replace(c.source_clause_id, '-r[0-9]+$', '') in (:tableIds)
                group by 1
                """)
            .param("noticeVersionId", noticeVersionId)
            .param("tableIds", List.copyOf(tableClauseIds))
            .query((rs, _) -> Map.entry(rs.getString("table_id"), rs.getInt("row_count")))
            .list()
            .stream()
            .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    private NoticeFile toFile(ResultSet rs) throws SQLException {
        JsonNode payload = mapper.readTree(rs.getString("payload_json"));
        return new NoticeFile(
            rs.getString("source_document_id"),
            rs.getString("document_kind"),
            rs.getString("file_format"),
            text(payload, "source_category_label"),
            Optional.ofNullable(text(payload, "source_label")).orElse(rs.getString("source_document_id")),
            rs.getString("s3_key"),
            text(payload, "converted_s3_key"),
            rs.getString("source_url"));
    }

    private EvidenceClause toClause(ResultSet rs) throws SQLException {
        JsonNode locator = mapper.readTree(rs.getString("locator_json"));
        JsonNode payload = mapper.readTree(rs.getString("clause_payload"));
        List<String> sectionPath = new ArrayList<>();
        for (JsonNode section : payload.path("section_path")) {
            sectionPath.add(section.asString());
        }
        return new EvidenceClause(
            rs.getString("source_clause_id"),
            toFile(rs),
            new Locator(
                Optional.ofNullable(text(locator, "locator_kind")).orElse(""),
                integer(locator, "page_index"),
                printedPage(locator.path("printed_page")),
                bbox(locator.path("bbox")),
                integer(locator, "table_index"),
                integer(locator, "row_index"),
                text(locator, "row_coord_source"),
                text(locator, "sheet_name")),
            sectionPath,
            rs.getString("source_text"));
    }

    /**
     * 인쇄 쪽 번호는 원문 표기 그대로 문자열이다(숫자로 저장된 경우도 문자열로).
     */
    private static @Nullable String printedPage(JsonNode node) {
        if (node.isString()) {
            return node.asString();
        }
        return node.isNumber() ? node.asString() : null;
    }

    private static @Nullable List<Double> bbox(JsonNode node) {
        if (!node.isArray() || node.size() != 4) {
            return null;
        }
        List<Double> box = new ArrayList<>();
        for (JsonNode value : node) {
            box.add(value.asDouble());
        }
        return box;
    }

    private static @Nullable String text(JsonNode node, String name) {
        JsonNode value = node.path(name);
        return value.isString() ? value.asString() : null;
    }

    private static @Nullable Integer integer(JsonNode node, String name) {
        JsonNode value = node.path(name);
        return value.isNumber() ? value.asInt() : null;
    }
}
