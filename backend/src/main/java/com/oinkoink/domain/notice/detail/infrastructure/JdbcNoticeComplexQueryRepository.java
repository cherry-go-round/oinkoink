package com.oinkoink.domain.notice.detail.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.NoticeComplexQueryRepository;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * {@link NoticeComplexQueryRepository}의 SQL 구현(-505·-608). 주변 시설은 {@code nearby_json}(AI 배치가 쓴 snake_case
 * JSON)을 계약 record로 옮긴다. 이미지 문서는 {@code notice_document}에서 받은 이미지 파일만 읽고, 고르기는 domain 규칙에 맡긴다.
 * 쓰지 않는다(backend 계정은 SELECT만).
 */
@Repository
@Transactional(readOnly = true)
public class JdbcNoticeComplexQueryRepository implements NoticeComplexQueryRepository {

    private final JdbcClient jdbcClient;
    private final JsonMapper mapper = JsonMapper.builder().build();

    public JdbcNoticeComplexQueryRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    @Override
    public List<NoticeComplex> findComplexes(long noticeVersionId) {
        return jdbcClient.sql("""
                select c.complex_order, c.name,
                       coalesce(c.road_address,
                                nullif(btrim(concat_ws(' ', c.source_address, c.source_detail_address)), ''))
                           as address,
                       c.latitude, c.longitude, c.household_count, c.move_in_month,
                       c.nearby_json::text as nearby_json
                from housing.notice_complex c
                where c.notice_version_id = :noticeVersionId
                order by c.complex_order
                """)
            .param("noticeVersionId", noticeVersionId)
            .query((rs, _) -> toComplex(rs))
            .list();
    }

    @Override
    public List<ComplexImage> findComplexImages(long noticeVersionId) {
        return jdbcClient.sql("""
                select d.source_document_id, d.payload_json ->> 'source_category_label' as label, d.s3_key,
                       d.payload_json ->> 'complex_name' as complex_name
                from housing.notice_document d
                where d.notice_version_id = :noticeVersionId
                  and d.document_kind = 'OTHER' and d.file_format = 'OTHER'
                  and nullif(btrim(d.payload_json ->> 'source_category_label'), '') is not null
                  and nullif(btrim(d.s3_key), '') is not null
                order by d.document_id
                """)
            .param("noticeVersionId", noticeVersionId)
            .query((rs, _) -> new ComplexImage(
                rs.getString("source_document_id"), rs.getString("label"), rs.getString("s3_key"),
                rs.getString("complex_name")))
            .list();
    }

    private NoticeComplex toComplex(ResultSet rs) throws SQLException {
        double latitude = rs.getDouble("latitude");
        boolean latitudeMissing = rs.wasNull();
        double longitude = rs.getDouble("longitude");
        boolean longitudeMissing = rs.wasNull();
        Coordinates coordinates = latitudeMissing || longitudeMissing ? null : new Coordinates(latitude, longitude);
        return new NoticeComplex(
            rs.getInt("complex_order"),
            rs.getString("name"),
            rs.getString("address"),
            coordinates,
            rs.getObject("household_count", Integer.class),
            rs.getString("move_in_month"),
            readNearby(rs.getString("nearby_json")));
    }

    /** 빈 객체(구하지 않았거나 실패)면 null. */
    private @Nullable Nearby readNearby(@Nullable String json) {
        if (json == null) {
            return null;
        }
        JsonNode root = mapper.readTree(json);
        JsonNode categories = root.path("categories");
        if (!categories.isArray() || categories.isEmpty()) {
            return null;
        }
        List<NearbyCategory> result = new ArrayList<>();
        for (JsonNode category : categories) {
            List<NearbyPlace> places = new ArrayList<>();
            for (JsonNode place : category.path("places")) {
                places.add(new NearbyPlace(
                    place.path("name").asString(""),
                    place.path("distance_m").asInt(0),
                    place.path("latitude").asDouble(),
                    place.path("longitude").asDouble()));
            }
            result.add(new NearbyCategory(
                category.path("code").asString(""),
                category.path("label").asString(""),
                category.path("radius_m").isNumber() ? category.path("radius_m").asInt() : null,
                category.path("count").asInt(places.size()),
                List.copyOf(places)));
        }
        return new Nearby(root.path("radius_m").asInt(0), List.copyOf(result));
    }
}
